// Engine tests. Run from the repository root:
//   python test/make_fixtures.py
//   node test/run_tests.js
// Uses only Node's standard library. Exits non-zero if any test fails.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../src/engine.js');

const here = (f) => path.join(__dirname, f);
const load = (f) => {
  const b = fs.readFileSync(here(f));
  return E.parseDTED(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), f);
};
const near = (got, want, tol, what) =>
  assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want} ± ${tol}`);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

for (const f of ['n38w105.dt1', 'l1_n38w105.dt1', 'l2_n38w105.dt2']) {
  if (!fs.existsSync(here(f))) {
    console.error(`Missing test/${f}. Run: python test/make_fixtures.py`);
    process.exit(2);
  }
}

// ---- DTED parsing and terrain lookup ----
test('DTED1 header, size and void count', () => {
  const t = load('n38w105.dt1');
  assert.strictEqual(t.latS, 38); assert.strictEqual(t.lonW, -105);
  assert.strictEqual(t.nLat, 1201); assert.strictEqual(t.nLon, 1201);
  near(t.dLat * 3600, 3, 1e-9, 'post spacing (arc-sec)');
  assert.strictEqual(t.kind, 'DTED1'); assert.strictEqual(t.voids, 1);
});

test('elevation lookup: flat, ridge, negative, void fill, outside', () => {
  const T = new E.Terrain([load('n38w105.dt1')]);
  assert.strictEqual(T.elev(38.2, -104.8), 1800);
  assert.strictEqual(T.elev(38.5, -104.5), 2100);
  near(T.elev(38 + 10 / 1200, -105 + 10 / 1200), -5, 1e-6, 'signed-magnitude negative');
  assert.strictEqual(T.elev(38 + 20 / 1200, -105 + 20 / 1200), 1800);
  assert.strictEqual(T.elev(40, -104), 0);
});

test('DTED2 wins over DTED1 in either load order; voids filled from DTED1', () => {
  const voidLat = 38 + 1005 / 3600, voidLon = -105 + 1005 / 3600;
  for (const order of [['l2_n38w105.dt2', 'l1_n38w105.dt1'], ['l1_n38w105.dt1', 'l2_n38w105.dt2']]) {
    const T = new E.Terrain(); order.forEach((f) => T.add(load(f)));
    assert.strictEqual(T.list.map((t) => t.kind).join(','), 'DTED2', order.join(' then '));
    assert.strictEqual(T.elev(38.3, -104.3), 2000);
    assert.strictEqual(T.elev(voidLat, voidLon), 1500);
    T.remove(T.list[0]);
    assert.strictEqual(T.elev(38.3, -104.3), 1500, 'falls back to DTED1 after removal');
  }
  const T = new E.Terrain(); T.add(load('l1_n38w105.dt1')); T.add(load('l1_n38w105.dt1'));
  assert.strictEqual(T.all.length, 1, 'same level reloaded replaces');
});

// ---- Propagation ----
test('free-space loss, 10 km at 100 MHz = 92.44 dB', () => near(E.fsplDb(10000, 100), 92.44, 0.01, 'FSPL'));

test('knife-edge over a 300 m ridge matches ITU-R P.526 single edge', () => {
  const T = new E.Terrain([load('n38w105.dt1')]);
  const a = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2, 50,
    { stepM: 30, maxSamples: 2000, kFactor: 4 / 3, model: 'deygout', edges: 2 }, null, true);
  assert.strictEqual(a.los, false);
  const lam = 299.792458 / 50, D = a.d, h = 300 + (D / 2) * (D / 2) / (2 * 4 / 3 * 6371008.8);
  const v = h * Math.sqrt(2 * D / (lam * D / 2 * D / 2));
  near(a.v, v, 0.1, 'Fresnel-Kirchhoff v');
  // Single equivalent edge (Bullington) should match the analytic single knife edge. Deygout adds
  // secondary edges here because the 2 m antennas also graze the earth bulge on the flat ground.
  const b = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2, 50, { stepM: 30, maxSamples: 2000, kFactor: 4 / 3, model: 'bullington' });
  near(b.diff, E.knifeEdge(v), 1, 'single-edge diffraction loss (dB)');
  assert.ok(a.diff > b.diff, 'Deygout adds the secondary edges');
});

test('Bullington is never more pessimistic than Deygout on the ridge', () => {
  const T = new E.Terrain([load('n38w105.dt1')]);
  const d = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2, 50, { stepM: 30, maxSamples: 2000, model: 'deygout' });
  const b = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2, 50, { stepM: 30, maxSamples: 2000, model: 'bullington' });
  assert.ok(b.diff <= d.diff + 1e-9, `bullington ${b.diff} > deygout ${d.diff}`);
});

test('coverage grid: line of sight on the near side, shadow behind the ridge', () => {
  const T = new E.Terrain([load('n38w105.dt1')]);
  const em = { lat: 38.5, lon: -104.6, freqMHz: 50, powerW: 5, txGain: 2, txLoss: 1, txHeight: 3, rxHeight: 2,
    rxGain: 2, rxLoss: 1, rxSens: -110, radiusKm: 20, antType: 'omni' };
  const g = E.makeGrid([em], 100);
  const r = E.computeRows(T, g, em, { stepM: 90, maxSamples: 400, kFactor: 4 / 3, model: 'deygout', edges: 2 }, 0, g.ny);
  const j = Math.floor(g.ny / 2), at = (lon) => j * g.nx + Math.floor((lon - g.west) / g.dLon);
  assert.ok(r.los[at(-104.52)], 'west of ridge is LOS');
  assert.ok(!r.los[at(-104.45)], 'east of ridge is shadowed');
  assert.ok(r.out[at(-104.52)] - r.out[at(-104.45)] > 25, 'ridge costs more than 25 dB');
  assert.ok(E.isoSegments(r.out, g.nx, g.ny, -90).length > 0, 'contours produced');
});

// ---- Altitude reference (AGL / MSL) ----
test('MSL transmitter: same physical height as AGL gives the same loss', () => {
  const T = new E.Terrain([load('n38w105.dt1')]), set = { stepM: 30, maxSamples: 2000, model: 'deygout' };
  const g = T.elev(38.5, -104.6); // 1800 m
  const agl = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 150, 2, 50, set);
  const msl = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, g + 150, 2, 50, set, null, false, { tx: 'msl' });
  near(msl.total, agl.total, 1e-9, 'loss'); near(msl.aglTx, 150, 1e-9, 'AGL at the transmitter');
});

test('MSL aircraft over the ridge clears it; same height AGL on the near side does not', () => {
  const T = new E.Terrain([load('n38w105.dt1')]), set = { stepM: 30, maxSamples: 2000, model: 'deygout' };
  // 2 m antenna each side of a 300 m wall: obstructed. Aircraft at 2600 m MSL (800 m AGL) beyond it: line of sight.
  const low = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2, 50, set);
  const air = E.pathLoss(T, 38.5, -104.6, 38.5, -104.4, 2, 2600, 50, set, null, false, { rx: 'msl' });
  assert.strictEqual(low.los, false); assert.strictEqual(air.los, true);
  assert.ok(air.total < low.total - 20, 'altitude removes the ridge loss');
  near(air.aglRx, 800, 1e-9, 'aircraft height above ground');
});

test('MSL altitude below the terrain is put on the ground and flagged', () => {
  const T = new E.Terrain([load('n38w105.dt1')]), set = { stepM: 30, maxSamples: 2000, model: 'deygout' };
  const p = E.pathLoss(T, 38.5, -104.6, 38.5, -104.5, 1000, 2, 50, set, null, false, { tx: 'msl' });
  assert.ok(p.txBelow); near(p.aglTx, 0, 1e-9, 'clamped to the ground');
});

test('coverage grid with MSL receivers: blank where the ground is above the aircraft', () => {
  const T = new E.Terrain([load('n38w105.dt1')]);
  const em = { lat: 38.5, lon: -104.6, freqMHz: 50, powerW: 5, txGain: 2, txLoss: 1, txHeight: 3, rxHeight: 2000, rxAltRef: 'msl',
    rxGain: 2, rxLoss: 1, rxSens: -110, radiusKm: 15, antType: 'omni' };
  const g = E.makeGrid([em], 200);
  const r = E.computeRows(T, g, em, { stepM: 90, maxSamples: 400, kFactor: 4 / 3, model: 'deygout', edges: 2 }, 0, g.ny);
  const j = Math.floor(g.ny / 2), at = (lon) => j * g.nx + Math.floor((lon - g.west) / g.dLon);
  assert.ok(Number.isNaN(r.out[at(-104.5)]), 'on the 2100 m wall the 2000 m aircraft would be inside the terrain');
  assert.ok(Number.isFinite(r.out[at(-104.45)]), 'beyond the wall the aircraft (200 m AGL) has a value');
  assert.ok(r.los[at(-104.7)], 'near side is line of sight');
});

// ---- MGRS ----
test('MGRS matches reference library on 401 points (zone padding ignored)', () => {
  const pts = require('./mg.json'); let bad = 0, maxErr = 0;
  for (const [la, lo, ref] of pts) {
    const mine = E.toMGRS(la, lo, 5).replace(/ /g, '');
    if (mine.replace(/^0/, '') !== ref.replace(/^0/, '')) bad++;
    const back = E.parseMGRS(ref); maxErr = Math.max(maxErr, E.distM(la, lo, back[0], back[1]));
  }
  assert.strictEqual(bad, 0, `${bad} mismatches`);
  assert.ok(maxErr < 2, `round trip error ${maxErr} m`);
});

test('location parsing: MGRS and decimal degrees', () => {
  const p = E.parseLocation('38.74N, 104.79W'); near(p[0], 38.74, 1e-9, 'lat'); near(p[1], -104.79, 1e-9, 'lon');
  const q = E.parseLocation(E.toMGRS(38.74, -104.79, 5)); assert.ok(E.distM(38.74, -104.79, q[0], q[1]) < 2);
});

// ---- Lines of bearing ----
test('3 exact LOBs fix on the emitter', () => {
  const S = [[-12000, -5000], [3000, 14000], [15000, -9000]].map(([x, y]) =>
    ({ x, y, sd: 3, brg: (Math.atan2(-x, -y) * 180 / Math.PI + 360) % 360 }));
  const f = E.lobFix(S); near(f.x, 0, 0.5, 'x'); near(f.y, 0, 0.5, 'y'); assert.ok(f.a >= f.b && f.b > 0);
});

test('two perpendicular LOBs at 10 km, ±3°: 95% semi-axes 1281.6 m', () => {
  const f = E.lobFix([{ x: -10000, y: 0, brg: 90, sd: 3 }, { x: 0, y: -10000, brg: 0, sd: 3 }], [0, 0]);
  near(f.a, 1281.6, 1, 'semi-major'); near(f.b, 1281.6, 1, 'semi-minor');
});

test('parallel LOBs give no fix', () => {
  assert.strictEqual(E.lobFix([{ x: 0, y: 0, brg: 10, sd: 3 }, { x: 1000, y: 0, brg: 10, sd: 3 }]), null);
});

// ---- Mesh graph ----
test('mesh: groups, single points of failure, critical links, hops', () => {
  const g = E.meshGraph(7, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 3]]);
  assert.deepStrictEqual(g.groups, [[0, 1, 2, 3, 4, 5], [6]]);
  assert.deepStrictEqual([...g.cut].sort(), [1, 2, 3]);
  assert.deepStrictEqual([...g.bridges].sort(), [0, 1, 2]);
  assert.strictEqual(g.diam[0], 4);
  const ring = E.meshGraph(4, [[0, 1], [1, 2], [2, 3], [3, 0]]);
  assert.strictEqual(ring.cut.length, 0); assert.strictEqual(ring.bridges.length, 0); assert.strictEqual(ring.diam[0], 2);
  const star = E.meshGraph(4, [[0, 1], [0, 2], [0, 3]]);
  assert.deepStrictEqual(star.cut, [0]); assert.strictEqual(star.bridges.length, 3);
});

// ---- KMZ ----
test('KMZ: KML escapes text and the zip has a valid local header', () => {
  const kml = E.buildKML({ title: 'T & <x>', emitters: [{ name: 'A&B', lat: 38.5, lon: -104.6, html: '<b>x</b>' }],
    overlays: [{ name: 'cov', href: 'files/c.png', north: 39, south: 38, east: -104, west: -105, visible: true }],
    rings: [{ name: 'r', coords: E.circle(38.5, -104.6, 1000, 8) }] });
  assert.ok(kml.includes('T &amp; &lt;x&gt;') && kml.includes('A&amp;B'));
  const z = E.zip([{ name: 'doc.kml', data: new TextEncoder().encode(kml) }]);
  assert.deepStrictEqual([...z.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
});

// ---- run ----
let failed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('ok    ' + name); }
  catch (e) { failed++; console.log('FAIL  ' + name + '\n      ' + e.message); }
}
console.log(`\n${tests.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
