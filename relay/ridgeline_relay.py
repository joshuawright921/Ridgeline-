#!/usr/bin/env python3
"""
Ridgeline relay: streams live emitter positions into the Ridgeline RF coverage planner.

  * Pulls entities from Anduril Lattice (REST Entities API, POST /api/v1/entities/stream, Server-Sent Events)
  * Accepts simple JSON position updates from any other system (POST /update)
  * Pushes everything to every connected Ridgeline browser (GET /stream, Server-Sent Events)
  * Serves Ridgeline.html so other people on the network can open the same live picture

Python 3.8+ standard library only. Nothing to install.

Examples
  Demo without Lattice:
      python ridgeline_relay.py --simulate

  Lattice (token is read from the environment, never from the command line):
      set LATTICE_TOKEN=...                      (Windows)   export LATTICE_TOKEN=...   (Linux/macOS)
      python ridgeline_relay.py --lattice-url https://your-lattice-host --templates TEMPLATE_SIGNAL_OF_INTEREST

  Let other computers view it (requires an access key):
      python ridgeline_relay.py --lattice-url https://... --host 0.0.0.0 --key some-shared-phrase
      Viewers open  http://<this-computer>:8765/?key=some-shared-phrase

  Push a position from any script:
      curl -X POST http://localhost:8765/update -d "{\"uid\":\"r1\",\"name\":\"Retrans 1\",\"lat\":38.7,\"lon\":-104.8,\"freqMHz\":52.5}"
      Add "altAglM" (metres above ground) or "altMslM" (fixed altitude, e.g. a UAS) to set the antenna height.

Get approval from your network/cyber authority before running a listening service on a government network.
"""
import argparse, json, math, os, queue, random, ssl, sys, threading, time, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = '1.0'


# --------------------------------------------------------------------------- hub
class Hub:
    def __init__(self):
        self.lock = threading.Lock()
        self.tracks = {}          # uid -> track dict
        self.clients = set()      # queue.Queue per browser
        self.origins = {}         # origin -> set(uid) for shared plans
        self.status = {'source': 'none', 'detail': ''}

    def _send(self, event, data):
        msg = 'event: %s\ndata: %s\n\n' % (event, json.dumps(data, separators=(',', ':')))
        dead = []
        for q in list(self.clients):
            try:
                q.put_nowait(msg)
            except queue.Full:
                dead.append(q)
        for q in dead:
            self.clients.discard(q)

    def set_status(self, source, detail=''):
        with self.lock:
            self.status = {'source': source, 'detail': detail}
            self._send('status', self.status)
        log('%s: %s' % (source, detail))

    def update(self, t):
        with self.lock:
            t['received'] = time.time()
            self.tracks[t['uid']] = t
            self._send('track', t)

    def remove(self, uid):
        with self.lock:
            if self.tracks.pop(uid, None) is not None:
                self._send('remove', {'uid': uid})

    def publish_set(self, origin, items):
        new = set(i['uid'] for i in items)
        for i in items:
            self.update(i)
        for uid in self.origins.get(origin, set()) - new:
            self.remove(uid)
        self.origins[origin] = new

    def subscribe(self):
        q = queue.Queue(maxsize=5000)
        with self.lock:
            q.put_nowait('event: status\ndata: %s\n\n' % json.dumps(self.status))
            for t in self.tracks.values():
                q.put_nowait('event: track\ndata: %s\n\n' % json.dumps(t, separators=(',', ':')))
            self.clients.add(q)
        return q

    def unsubscribe(self, q):
        with self.lock:
            self.clients.discard(q)


def log(msg):
    sys.stderr.write(time.strftime('%H:%M:%S ') + msg + '\n')
    sys.stderr.flush()


def num(v):
    """Lattice JSON may carry numbers directly or wrapped as {"value": x}."""
    if isinstance(v, dict):
        v = v.get('value')
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def clean_item(i, source):
    """Validate a JSON update from POST /update."""
    lat, lon = num(i.get('lat')), num(i.get('lon'))
    uid = str(i.get('uid') or '').strip()[:128]
    if not uid or lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180:
        return None
    t = {'uid': uid, 'name': str(i.get('name') or uid)[:80], 'lat': lat, 'lon': lon,
         'source': str(i.get('source') or source)[:40], 'time': time.time()}
    f = num(i.get('freqMHz'))
    if f:
        t['freqMHz'] = f
    # Optional antenna altitude: altAglM (above ground) or altMslM (above sea level, e.g. a UAS)
    agl, msl = num(i.get('altAglM')), num(i.get('altMslM'))
    if agl is not None:
        t['altM'], t['altRef'] = agl, 'agl'
    elif msl is not None:
        t['altM'], t['altRef'] = msl, 'msl'
    if isinstance(i.get('params'), dict):
        t['params'] = {k: v for k, v in i['params'].items() if isinstance(v, (int, float, str, bool)) and len(str(v)) < 40}
    if i.get('origin'):
        t['origin'] = str(i['origin'])[:40]
    return t


# --------------------------------------------------------------------------- Lattice
def entity_to_track(ent):
    pos = ((ent.get('location') or {}).get('position')) or {}
    lat, lon = num(pos.get('latitudeDegrees')), num(pos.get('longitudeDegrees'))
    uid = ent.get('entityId')
    if not uid or lat is None or lon is None:
        return None
    sig = ent.get('signal') or {}
    f = num(((sig.get('frequencyCenter') or {}).get('frequencyHz')))
    if f is None:
        fr = sig.get('frequencyRange') or {}
        lo = num(((fr.get('minimumFrequencyHz') or {}).get('frequencyHz')))
        hi = num(((fr.get('maximumFrequencyHz') or {}).get('frequencyHz')))
        if lo and hi:
            f = (lo + hi) / 2
    onto = ent.get('ontology') or {}
    t = {
        'uid': uid,
        'name': ((ent.get('aliases') or {}).get('name')) or onto.get('platformType') or uid[:12],
        'lat': lat, 'lon': lon,
        'source': 'lattice',
        'disposition': (ent.get('milView') or {}).get('disposition'),
        'template': onto.get('template'),
        'platformType': onto.get('platformType'),
        'time': time.time(),
    }
    if f:
        t['freqMHz'] = f / 1e6
    # Altitude. Lattice gives height above ground (AGL) and/or above the WGS84 ellipsoid (HAE), not MSL.
    # Prefer AGL; otherwise use HAE as MSL (they differ by the local geoid height, tens of metres).
    agl, hae = num(pos.get('altitudeAglMeters')), num(pos.get('altitudeHaeMeters'))
    if agl is not None:
        t['altM'], t['altRef'] = agl, 'agl'
    elif hae is not None:
        t['altM'], t['altRef'] = hae, 'msl'
    rssi = num(sig.get('receivedSignalStrengthDbm'))
    if rssi is not None:
        t['rssiDbm'] = rssi
    notes = sig.get('emitterNotations') or []
    if notes:
        t['emitterNotation'] = str(notes[0].get('emitterNotation', ''))[:60]
    return t


def passes(ent, t, a):
    onto = ent.get('ontology') or {}
    if a.templates and onto.get('template') not in a.templates:
        return False
    if a.dispositions and (ent.get('milView') or {}).get('disposition') not in a.dispositions:
        return False
    if a.require_signal and not ent.get('signal'):
        return False
    if a.name_contains and a.name_contains.lower() not in (t.get('name') or '').lower():
        return False
    return True


def handle_lattice_event(obj, hub, a, counts):
    ent = obj.get('entity')
    if not isinstance(ent, dict):
        return
    etype = str(obj.get('eventType') or '')
    uid = ent.get('entityId')
    if 'DELETED' in etype or ent.get('isLive') is False:
        if uid:
            hub.remove(uid)
        return
    t = entity_to_track(ent)
    if not t:
        return
    if not passes(ent, t, a):
        if uid in hub.tracks:      # entity stopped matching
            hub.remove(uid)
        return
    hub.update(t)
    counts['n'] += 1


def lattice_loop(a, hub):
    token = os.environ.get('LATTICE_TOKEN', '').strip()
    if not token:
        hub.set_status('lattice', 'LATTICE_TOKEN is not set; cannot connect')
        return
    sandbox = os.environ.get('LATTICE_SANDBOX_TOKEN', '').strip()
    url = a.lattice_url.rstrip('/') + '/api/v1/entities/stream'
    body = json.dumps({'heartbeatIntervalMS': 15000, 'preExistingOnly': False, 'componentsToInclude': []}).encode()
    headers = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Accept': 'text/event-stream'}
    if sandbox:
        headers['Anduril-Sandbox-Authorization'] = 'Bearer ' + sandbox
    ctx = ssl.create_default_context(cafile=a.ca_file) if a.ca_file else ssl.create_default_context()
    backoff = 2
    while True:
        counts = {'n': 0}
        try:
            hub.set_status('lattice', 'connecting to ' + a.lattice_url)
            req = urllib.request.Request(url, data=body, headers=headers, method='POST')
            with urllib.request.urlopen(req, context=ctx, timeout=a.lattice_timeout) as resp:
                hub.set_status('lattice', 'streaming from ' + a.lattice_url)
                backoff = 2
                ev, data = '', []
                for raw in resp:
                    line = raw.decode('utf-8', 'replace').rstrip('\r\n')
                    if line == '':
                        if data:
                            payload = '\n'.join(data)
                            if ev != 'heartbeat':
                                try:
                                    obj = json.loads(payload)
                                    if isinstance(obj, dict) and obj.get('event') == 'heartbeat':
                                        pass
                                    elif isinstance(obj, dict):
                                        # payload may be the entity event itself, or wrapped {"event":"entity","entity":{...}}
                                        inner = obj.get('data') if isinstance(obj.get('data'), dict) else obj
                                        handle_lattice_event(inner, hub, a, counts)
                                except ValueError:
                                    pass
                        ev, data = '', []
                    elif line.startswith(':'):
                        continue
                    elif line.startswith('event:'):
                        ev = line[6:].strip()
                    elif line.startswith('data:'):
                        data.append(line[5:].lstrip())
        except urllib.error.HTTPError as e:
            msg = 'HTTP %s from Lattice' % e.code
            if e.code in (401, 403):
                msg += ' (check LATTICE_TOKEN / LATTICE_SANDBOX_TOKEN)'
            hub.set_status('lattice', msg + '; retrying in %ds' % backoff)
        except Exception as e:  # network drop, TLS, timeout
            hub.set_status('lattice', '%s; retrying in %ds' % (e.__class__.__name__ + ': ' + str(e)[:120], backoff))
        time.sleep(backoff)
        backoff = min(60, backoff * 2)


# --------------------------------------------------------------------------- simulator
def simulate_loop(a, hub):
    lat0, lon0 = a.sim_center
    rnd = random.Random(7)
    sims = []
    names = [('SIM VHF net A', 51.25), ('SIM VHF net B', 46.6), ('SIM UHF link', 310.0), ('SIM emitter (unknown)', 433.9), ('SIM MANET', 1350.0)]
    for i, (n, f) in enumerate(names):
        sims.append({'uid': 'sim-%d' % i, 'name': n, 'freqMHz': f, 'r': rnd.uniform(0.04, 0.12),
                     'ph': rnd.uniform(0, 6.28), 'w': rnd.uniform(0.004, 0.012) * (1 if i % 2 else -1),
                     'cx': lat0 + rnd.uniform(-0.12, 0.12), 'cy': lon0 + rnd.uniform(-0.15, 0.15)})
    hub.set_status('simulator', '%d simulated emitters around %.4f, %.4f' % (len(sims), lat0, lon0))
    while True:
        for s in sims:
            s['ph'] += s['w']
            lat = s['cx'] + s['r'] * math.sin(s['ph'])
            lon = s['cy'] + s['r'] * math.cos(s['ph']) / math.cos(math.radians(lat0))
            hub.update({'uid': s['uid'], 'name': s['name'], 'lat': lat, 'lon': lon, 'freqMHz': s['freqMHz'],
                        'source': 'simulator', 'disposition': 'DISPOSITION_FRIENDLY' if 'unknown' not in s['name'] else 'DISPOSITION_UNKNOWN',
                        'time': time.time()})
        time.sleep(a.sim_interval)


# --------------------------------------------------------------------------- HTTP
def make_handler(hub, a):
    app_path = a.app

    class H(BaseHTTPRequestHandler):
        server_version = 'RidgelineRelay/' + VERSION
        protocol_version = 'HTTP/1.1'

        def log_message(self, fmt, *args):
            if a.verbose:
                log('%s %s' % (self.address_string(), fmt % args))

        def cors(self):
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Ridgeline-Key')

        def authorized(self, qs):
            if not a.key:
                return True
            k = (qs.get('key') or [''])[0] or self.headers.get('X-Ridgeline-Key', '')
            return k == a.key

        def reply(self, code, body, ctype='application/json'):
            if isinstance(body, str):
                body = body.encode()
            self.send_response(code)
            self.cors()
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self):
            self.send_response(204)
            self.cors()
            self.send_header('Content-Length', '0')
            self.end_headers()

        def do_GET(self):
            u = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(u.query)
            if u.path in ('/', '/index.html', '/Ridgeline.html'):
                if not self.authorized(qs):
                    return self.reply(401, '<h3>Access key required. Open this address with ?key=...</h3>', 'text/html')
                try:
                    with open(app_path, 'rb') as f:
                        return self.reply(200, f.read(), 'text/html; charset=utf-8')
                except OSError:
                    return self.reply(404, 'Ridgeline.html not found next to the relay (use --app PATH)', 'text/plain')
            if not self.authorized(qs):
                return self.reply(401, '{"error":"access key required"}')
            if u.path == '/state':
                with hub.lock:
                    return self.reply(200, json.dumps({'status': hub.status, 'tracks': list(hub.tracks.values())}))
            if u.path == '/stream':
                q = hub.subscribe()
                self.send_response(200)
                self.cors()
                self.send_header('Content-Type', 'text/event-stream')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Connection', 'keep-alive')
                self.end_headers()
                try:
                    self.wfile.write(b'retry: 3000\n\n')
                    self.wfile.flush()
                    while True:
                        try:
                            msg = q.get(timeout=15)
                        except queue.Empty:
                            msg = ': keepalive\n\n'
                        self.wfile.write(msg.encode())
                        self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass
                finally:
                    hub.unsubscribe(q)
                return
            self.reply(404, '{"error":"not found"}')

        def do_POST(self):
            u = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(u.query)
            if not self.authorized(qs):
                return self.reply(401, '{"error":"access key required"}')
            if u.path != '/update':
                return self.reply(404, '{"error":"not found"}')
            n = int(self.headers.get('Content-Length') or 0)
            if n > 2_000_000:
                return self.reply(413, '{"error":"too large"}')
            try:
                body = json.loads(self.rfile.read(n) or b'{}')
            except ValueError:
                return self.reply(400, '{"error":"body must be JSON"}')
            if isinstance(body, dict) and 'items' in body:
                origin, source, items = body.get('origin'), body.get('source') or 'update', body.get('items') or []
            else:
                origin, source, items = None, 'update', body if isinstance(body, list) else [body]
            clean = []
            for i in items:
                if isinstance(i, dict):
                    if origin:
                        i = dict(i, origin=origin)
                    t = clean_item(i, source)
                    if t:
                        clean.append(t)
            if origin:
                hub.publish_set(str(origin)[:40], clean)
            else:
                for t in clean:
                    hub.update(t)
            for i in items:  # explicit removals: {"uid": "...", "remove": true}
                if isinstance(i, dict) and i.get('remove') and i.get('uid'):
                    hub.remove(str(i['uid']))
            self.reply(200, json.dumps({'accepted': len(clean)}))

    return H


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    p = argparse.ArgumentParser(description='Ridgeline live relay (Anduril Lattice / JSON to browser)')
    p.add_argument('--host', default='127.0.0.1', help='address to listen on; 0.0.0.0 lets other computers connect (default 127.0.0.1)')
    p.add_argument('--port', type=int, default=8765)
    p.add_argument('--app', default=os.path.join(here, 'Ridgeline.html'), help='path to Ridgeline.html to serve')
    p.add_argument('--key', default=os.environ.get('RIDGELINE_KEY', ''), help='access key viewers must supply (?key=...)')
    p.add_argument('--lattice-url', help='Lattice base URL, e.g. https://your-env.anduril.com (token in LATTICE_TOKEN)')
    p.add_argument('--templates', default='', help='only these ontology templates, e.g. TEMPLATE_SIGNAL_OF_INTEREST,TEMPLATE_ASSET')
    p.add_argument('--dispositions', default='', help='only these, e.g. DISPOSITION_FRIENDLY,DISPOSITION_HOSTILE')
    p.add_argument('--require-signal', action='store_true', help='only entities that carry a signal component')
    p.add_argument('--name-contains', default='', help='only entities whose name contains this text')
    p.add_argument('--ca-file', help='CA bundle for TLS (e.g. DoD root certificates in PEM)')
    p.add_argument('--lattice-timeout', type=float, default=120, help='seconds without data before reconnecting')
    p.add_argument('--simulate', action='store_true', help='generate moving demo emitters')
    p.add_argument('--sim-center', default='38.74,-104.79', help='lat,lon for simulated emitters')
    p.add_argument('--sim-interval', type=float, default=2.0)
    p.add_argument('--verbose', action='store_true')
    a = p.parse_args()
    a.templates = set(x.strip() for x in a.templates.split(',') if x.strip())
    a.dispositions = set(x.strip() for x in a.dispositions.split(',') if x.strip())
    a.sim_center = tuple(float(x) for x in a.sim_center.split(','))

    if a.host not in ('127.0.0.1', 'localhost', '::1') and not a.key:
        log('Refusing to listen on %s without an access key. Add --key <phrase> (or set RIDGELINE_KEY).' % a.host)
        sys.exit(2)

    hub = Hub()
    if a.lattice_url:
        threading.Thread(target=lattice_loop, args=(a, hub), daemon=True).start()
    if a.simulate:
        threading.Thread(target=simulate_loop, args=(a, hub), daemon=True).start()
    if not a.lattice_url and not a.simulate:
        hub.set_status('json', 'waiting for POST /update')

    srv = ThreadingHTTPServer((a.host, a.port), make_handler(hub, a))
    srv.daemon_threads = True
    shown = 'localhost' if a.host in ('0.0.0.0', '127.0.0.1') else a.host
    log('Ridgeline relay %s listening on http://%s:%d/%s' % (VERSION, shown, a.port, ('?key=' + a.key) if a.key else ''))
    log('In Ridgeline: Live feed > Relay address http://%s:%d' % (shown, a.port))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        log('stopped')


if __name__ == '__main__':
    main()
