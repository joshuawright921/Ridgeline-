(function () {
'use strict';
const E = window.RFEngine;
const D2R = Math.PI / 180;
const $ = id => document.getElementById(id);
const fmt = (v, d) => (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(d == null ? 1 : d);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ------------------------------------------------------------------ state */
const COLORS = ['#E3A93B', '#5AB0F0', '#E8739E', '#8FD47E', '#B48CF2', '#F28C5E', '#4FD1C5', '#EFD65C', '#9FB4C7', '#F06A6A'];
const BASE_EM = { altRef: 'agl', rxAltRef: 'agl', role: 'comms', meshNet: '', eJamBw: 0, jamBwMHz: 10, dfLoMHz: 30, dfHiMHz: 88, dfAccDeg: 3, freqMHz: 50, powerW: 5, txGain: 0, txHeight: 2, txLoss: 0.5, antType: 'omni', az: 0, bw: 60, fbr: 20,
  rxHeight: 2, rxGain: 0, rxLoss: 0.5, rxSens: -110, radiusKm: 20, miscLoss: 0 };
const TEMPLATES = [
  { label: 'VHF manpack radio (50 MHz, 5 W)', name: 'VHF manpack' },
  { label: 'VHF vehicle radio (50 MHz, 50 W)', name: 'VHF vehicle', powerW: 50, txGain: 3, txHeight: 3.5, txLoss: 2, radiusKm: 35 },
  { label: 'UHF line-of-sight radio (300 MHz, 10 W)', name: 'UHF LOS', freqMHz: 300, powerW: 10, txGain: 2, txHeight: 3, txLoss: 1.5, rxGain: 2, rxLoss: 1, rxSens: -105, radiusKm: 25 },
  { label: 'L-band MANET radio (1350 MHz, 5 W)', name: 'MANET node', meshNet: 'MANET 1', freqMHz: 1350, powerW: 5, txGain: 3, txHeight: 2, txLoss: 1, rxGain: 3, rxLoss: 1, rxSens: -95, radiusKm: 15 },
  { label: 'Elevated relay (2.4 GHz, 1 W, 120 m)', name: 'Aerial relay', freqMHz: 2400, powerW: 1, txGain: 5, txHeight: 120, txLoss: 1, rxGain: 3, rxLoss: 1, rxSens: -95, radiusKm: 40 },
  { label: 'Directional sector (400 MHz, 100 W, 12 dBi)', name: 'Sector emitter', freqMHz: 400, powerW: 100, txGain: 12, txHeight: 5, txLoss: 2, antType: 'dir', az: 90, bw: 60, fbr: 20, rxSens: -100, radiusKm: 30 },
  { label: 'Jammer, directional (400 MHz, 100 W, 12 dBi)', name: 'Jammer', role: 'jammer', jamBwMHz: 20, freqMHz: 400, powerW: 100, txGain: 12, txHeight: 5, txLoss: 2, antType: 'dir', az: 90, bw: 60, fbr: 20, rxSens: -100, radiusKm: 30 },
  { label: 'DF / intercept team (VHF sensor)', name: 'DF team', role: 'sensor', freqMHz: 59, dfLoMHz: 30, dfHiMHz: 88, dfAccDeg: 3, powerW: 0, txGain: 2, txHeight: 6, txLoss: 1, rxSens: -115, radiusKm: 40 },
  { label: 'ENY emitter (VHF radio, 5 W)', name: 'ENY radio', role: 'eny', color: '#F06A6A', freqMHz: 46.5, powerW: 5, txGain: 0, txHeight: 2, txLoss: 0.5, radiusKm: 30 },
  { label: 'ENY jammer (VHF barrage, 50 W)', name: 'ENY jammer', role: 'eny', color: '#F06A6A', freqMHz: 50, eJamBw: 40, powerW: 50, txGain: 2, txHeight: 4, txLoss: 1, radiusKm: 40 },
  { label: 'UAS relay at fixed altitude (2.4 GHz, 1 W)', name: 'UAS relay', altRef: 'msl', placeAgl: 150, freqMHz: 2400, powerW: 1, txGain: 3, txHeight: 150, txLoss: 0.5, rxGain: 3, rxLoss: 1, rxSens: -95, radiusKm: 40 },
  { label: 'UAS jammer at fixed altitude (VHF, 10 W)', name: 'UAS jammer', role: 'jammer', altRef: 'msl', placeAgl: 300, jamBwMHz: 20, freqMHz: 50, powerW: 10, txGain: 2, txHeight: 300, txLoss: 0.5, rxSens: -110, radiusKm: 40 },
  { label: 'ENY UAS datalink (2.4 GHz, 1 W)', name: 'ENY UAS', role: 'eny', color: '#F06A6A', altRef: 'msl', placeAgl: 120, freqMHz: 2440, powerW: 1, txGain: 2, txHeight: 120, txLoss: 0.5, radiusKm: 40 },
  { label: 'Blank emitter', name: 'Emitter' }
];
const CLS = {
  U: { t: 'UNCLASSIFIED', bg: '#007A33', fg: '#FFFFFF' }, CUI: { t: 'CUI', bg: '#502B85', fg: '#FFFFFF' },
  C: { t: 'CONFIDENTIAL', bg: '#0033A0', fg: '#FFFFFF' }, S: { t: 'SECRET', bg: '#C8102E', fg: '#FFFFFF' },
  TS: { t: 'TOP SECRET', bg: '#FF8C00', fg: '#000000' }, TSSCI: { t: 'TOP SECRET//SCI', bg: '#FCE83A', fg: '#000000' }
};

const S = {
  terrain: new E.Terrain(), terrainVer: 0,
  emitters: [], selId: null, nextId: 1,
  tool: 'pan',
  view: { lat: 38.74, lon: -104.79, mpp: 80 },
  res: null, resStale: false,
  disp: { layer: 'composite', mode: 'signal', vmin: -110, vmax: -50, contour: 10, bands: 0, smooth: 1, linkGood: 10, linkPoor: 3, jsDisrupt: 0, jsDeny: 10, jammer: 'all', wanted: 'best', jamBasis: 'links', sigSens: -115, sigHeight: 10, sigGain: 0, sigRadius: 40, sigDet: 10, dfPower: 5, dfGain: 0, dfHeight: 2, dfMargin: 3, dfAngle: 30, dfFreq: 50, lobs: true, lobMissed: true, mesh: true, meshBroken: true, meshMin: 3, basemap: 'relief', customUrl: '', alpha: 0.78, relief: 0.7, grid: true, labels: true },
  profile: null, reported: {},
  clientId: Math.random().toString(36).slice(2, 10)
};

/* ------------------------------------------------------------------ small UI helpers */
let toastT = 0;
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms || 3200);
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function dtg(d) {
  d = d || new Date();
  const M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const p = n => String(n).padStart(2, '0');
  return p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + 'Z' + M[d.getUTCMonth()] + String(d.getUTCFullYear()).slice(2);
}
function clsInfo() {
  const c = CLS[$('cls').value] || CLS.U, cav = $('caveat').value.trim();
  return { text: c.t + (cav ? '//' + cav.toUpperCase() : ''), bg: c.bg, fg: c.fg };
}
function applyBanners() {
  const c = clsInfo();
  for (const id of ['bannerTop', 'bannerBot']) { const b = $(id); b.textContent = c.text; b.style.background = c.bg; b.style.color = c.fg; }
}
function safeName(s) { return (s || 'ridgeline').replace(/[^A-Za-z0-9 _.-]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'ridgeline'; }

/* ------------------------------------------------------------------ terrain loading */
async function loadFiles(files) {
  const list = Array.from(files).filter(f => /\.(dt[012]|hgt)$/i.test(f.name));
  if (!list.length) { toast('No DTED (.dt0/.dt1/.dt2) or .hgt files found in that selection'); return; }
  let ok = 0, errs = [];
  for (const f of list) {
    try { const t = E.parseTerrainFile(await f.arrayBuffer(), f.name); S.terrain.add(t); ok++; }
    catch (e) { errs.push(e.message); }
  }
  S.terrainVer++;
  terrainChanged();
  if (ok && !S.emitters.some(e => e.lat != null)) fitView();
  toast(ok + ' terrain tile' + (ok === 1 ? '' : 's') + ' loaded' + (errs.length ? ', ' + errs.length + ' failed: ' + errs[0] : ''), errs.length ? 6000 : 3000);
}
function loadDemo() {
  S.terrain.add(E.makeDemoTile(38, -105, 1201));
  S.terrainVer++; terrainChanged(); fitView();
  toast('Synthetic demo terrain loaded. It is generated, not real ground.', 4500);
}
function terrainChanged() {
  const ul = $('tileList'); ul.innerHTML = '';
  const cells = [...S.terrain.cells.values()].sort((a, b) => (b[0].latS - a[0].latS) || (a[0].lonW - b[0].lonW));
  for (const arr of cells) {
    arr.forEach((t, i) => {
      const li = document.createElement('li');
      const ns = t.latS >= 0 ? 'N' : 'S', ew = t.lonW >= 0 ? 'E' : 'W';
      const nm = ns + String(Math.abs(Math.round(t.latS))).padStart(2, '0') + ' ' + ew + String(Math.abs(Math.round(t.lonW))).padStart(3, '0');
      const note = i === 0 ? (t.voids ? (t.voidsFilledFrom ? ', ' + t.voids + ' voids filled from ' + t.voidsFilledFrom : ', ' + t.voids + ' voids filled') : '') : ', standby (finer data in use)';
      li.innerHTML = '<span' + (i ? ' style="opacity:.55;padding-left:12px"' : '') + '>' + (i ? 'also ' : '') + nm + '</span><span style="display:flex;gap:8px;align-items:center"><span' + (i ? ' style="opacity:.55"' : '') + '>' + t.kind + ', ' + Math.round(t.dLat * 111320) + ' m' + note + '</span><button class="btn ghost" style="padding:0 4px" title="Remove this tile" aria-label="Remove ' + nm + ' ' + t.kind + '">×</button></span>';
      li.querySelector('button').onclick = () => { S.terrain.remove(t); S.terrainVer++; terrainChanged(); };
      ul.appendChild(li);
    });
  }
  const n = S.terrain.list.length, sb = S.terrain.all.length - n;
  $('tileCount').textContent = n ? n + ' tile' + (n === 1 ? '' : 's') + (sb ? ' + ' + sb + ' standby' : '') : 'none loaded';
  $('demoHint').style.display = n ? 'none' : '';
  updateEmpty();
  S.emitters.forEach(applyPlaceAgl); renderList(); if (selEm()) renderEditor();
  baseDirty = true; markStale(); draw(); scheduleProfile();
}
function updateEmpty() { $('empty').style.display = (S.terrain.empty && !S.emitters.length) ? 'flex' : 'none'; }

/* ------------------------------------------------------------------ emitters */
function newEmitter(tplIdx, lat, lon) {
  const t = TEMPLATES[tplIdx == null ? 0 : tplIdx] || TEMPLATES[0];
  const id = 'em' + (S.nextId++);
  const em = Object.assign({}, BASE_EM, t, { id, uid: '', color: t.color || COLORS[(S.nextId - 2) % COLORS.length], enabled: true, lat: lat == null ? null : lat, lon: lon == null ? null : lon, source: 'plan' });
  delete em.label;
  em.name = uniqueName(t.name || 'Emitter');
  S.emitters.push(em);
  applyPlaceAgl(em);
  return em;
}
/* ---- antenna heights: AGL (above the ground under the antenna) or MSL (fixed altitude, as a UAS flies) */
const FT = 3.28084;
const isMsl = r => r === 'msl';
function groundAt(lat, lon) { return S.terrain.empty || lat == null ? 0 : S.terrain.elev(lat, lon); }
function aglOf(em) { return isMsl(em.altRef) ? em.txHeight - groundAt(em.lat, em.lon) : em.txHeight; }
function mslOf(em) { return isMsl(em.altRef) ? em.txHeight : groundAt(em.lat, em.lon) + em.txHeight; }
function rxAglAtSite(em) { return isMsl(em.rxAltRef) ? em.rxHeight - groundAt(em.lat, em.lon) : em.rxHeight; }
function belowGround(em) { return isMsl(em.altRef) && em.lat != null && !S.terrain.empty && aglOf(em) < 0; }
function pairRefs(a, bRef) { return { tx: isMsl(a.altRef) ? 'msl' : 'agl', rx: isMsl(bRef) ? 'msl' : 'agl' }; }
function htTxt(em) { return isMsl(em.altRef) ? fmt(em.txHeight, 0) + ' m MSL' + (em.lat != null && !S.terrain.empty ? ' (' + fmt(Math.max(0, aglOf(em)), 0) + ' m AGL)' : '') : fmt(em.txHeight) + ' m AGL'; }
function rxHtTxt(em) { return isMsl(em.rxAltRef) ? fmt(em.rxHeight, 0) + ' m MSL' : fmt(em.rxHeight) + ' m AGL'; }
function mastTxt(em) { return isMsl(em.altRef) ? fmt(em.txHeight, 0) + ' m MSL' : fmt(em.txHeight, 0) + ' m mast'; }
/* Templates for aircraft give a height above the ground; once placed on loaded terrain it becomes a fixed MSL altitude. */
function applyPlaceAgl(em) {
  if (em.placeAgl == null || em.lat == null || S.terrain.empty) return;
  if (isMsl(em.altRef)) em.txHeight = Math.round(groundAt(em.lat, em.lon) + em.placeAgl);
  delete em.placeAgl;
}
function convertRef(em, seg, v) {
  const g = groundAt(em.lat, em.lon), k = seg === 'altRef' ? 'txHeight' : 'rxHeight';
  em[k] = isMsl(v) ? Math.round(g + em[k]) : Math.max(0, Math.round(em[k] - g));
  if (seg === 'altRef') delete em.placeAgl;
}
function altCalc(em) {
  if (em.lat == null) return isMsl(em.altRef) ? 'The altitude is fixed above sea level, so the height above ground changes as you move it, like a UAS holding altitude.' : '';
  const g = groundAt(em.lat, em.lon), agl = aglOf(em), msl = mslOf(em);
  const ft = v => Math.round(v * FT).toLocaleString() + ' ft';
  if (S.terrain.empty) return 'No terrain loaded, so the ground is taken as sea level.';
  let h = 'Ground here <b>' + Math.round(g).toLocaleString() + ' m</b>. Antenna ' + (agl < 0 ? '<b>' + Math.round(-agl).toLocaleString() + ' m below the ground</b>' : '<b>' + Math.round(agl).toLocaleString() + ' m AGL</b> (' + ft(agl) + ')') + ', <b>' + Math.round(msl).toLocaleString() + ' m MSL</b> (' + ft(msl) + ').';
  if (isMsl(em.altRef)) h += agl < 0 ? '<br><span style="color:var(--red)">That altitude is below the ground here. Raise it to at least ' + Math.ceil(g + 10).toLocaleString() + ' m MSL.</span>' : ' Moving it keeps this altitude.';
  return h;
}
function rxAltCalc(em) {
  if (!isMsl(em.rxAltRef)) return '';
  const site = em.lat == null || S.terrain.empty ? '' : ' That is about <b>' + Math.round(rxAglAtSite(em)).toLocaleString() + ' m AGL</b> at this emitter.';
  return 'Receivers are taken to be flying at <b>' + Math.round(em.rxHeight).toLocaleString() + ' m MSL</b> (' + Math.round(em.rxHeight * FT).toLocaleString() + ' ft) everywhere.' + site + ' Where the ground is higher than that, no coverage is shown.';
}
function uniqueName(base) {
  const names = new Set(S.emitters.map(e => e.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(base + ' ' + i)) return base + ' ' + i;
}
function selEm() { return S.emitters.find(e => e.id === S.selId) || null; }
function select(id) { S.selId = id; renderList(); renderEditor(); draw(); }
function removeEm(id) {
  S.emitters = S.emitters.filter(e => e.id !== id);
  if (S.selId === id) S.selId = null;
  if (S.res && S.res.layers[id]) { delete S.res.layers[id]; buildComposite(); }
  if (S.lastPlacedId === id) S.lastPlacedId = null;
  renderList(); renderEditor(); refreshLayers(); markStale(); draw(); persist(); updateEmpty(); scheduleProfile();
}
function emMeta(em) {
  const alt = isMsl(em.altRef) ? ', ' + fmt(em.txHeight, 0) + ' m MSL' + (belowGround(em) ? ' (below ground)' : '') : '';
  return emMeta0(em) + alt;
}
function emMeta0(em) {
  const loc = em.lat == null ? 'not placed' : E.toMGRS(em.lat, em.lon, 4);
  if (isEny(em)) return 'ENY, ' + fmt(em.freqMHz, em.freqMHz < 100 ? 2 : 0) + ' MHz, ' + fmt(em.powerW, em.powerW < 10 ? 1 : 0) + ' W, ' + (em.lat == null ? 'not placed' : E.toMGRS(em.lat, em.lon, 4));
  if (isSensor(em)) return 'Sensor, ' + fmt(em.dfLoMHz, 0) + '–' + fmt(em.dfHiMHz, 0) + ' MHz, ' + (em.lat == null ? 'not placed' : E.toMGRS(em.lat, em.lon, 4));
  return (isJammer(em) ? 'Jammer, ' : '') + fmt(em.freqMHz, em.freqMHz < 100 ? 2 : 0) + ' MHz, ' + fmt(em.powerW, em.powerW < 10 ? 1 : 0) + ' W, ' + loc;
}
function renderList() {
  const L = $('emList'); L.innerHTML = '';
  for (const em of S.emitters) {
    const d = document.createElement('div');
    d.className = 'em' + (em.id === S.selId ? ' sel' : '') + (em.enabled ? '' : ' off');
    d.tabIndex = 0;
    const live = em.source !== 'plan' ? '<span class="tag' + (isStale(em) ? ' stale' : '') + '">' + (isStale(em) ? 'stale' : 'live') + '</span>' : '';
    d.innerHTML = '<span class="dot" style="background:' + em.color + '"></span><div><div class="nm">' + E.xmlEsc(em.name) + live + '</div><div class="meta">' + E.xmlEsc(emMeta(em)) + '</div></div>' +
      '<input type="checkbox" title="Include in analysis" ' + (em.enabled ? 'checked' : '') + '>';
    d.onclick = ev => { if (ev.target.tagName !== 'INPUT') select(em.id); };
    d.onkeydown = ev => { if (ev.key === 'Enter') select(em.id); };
    d.querySelector('input').onchange = ev => { em.enabled = ev.target.checked; renderList(); markStale(); persist(); };
    L.appendChild(d);
  }
  $('emCount').textContent = S.emitters.length;
}
const NUM_FIELDS = ['eJamBw', 'dfLoMHz', 'dfHiMHz', 'dfAccDeg', 'jamBwMHz', 'freqMHz', 'powerW', 'txGain', 'txHeight', 'txLoss', 'az', 'bw', 'fbr', 'rxHeight', 'rxGain', 'rxLoss', 'rxSens', 'radiusKm', 'miscLoss'];
function renderEditor() {
  const ed = $('editor'), em = selEm();
  if (!em) { ed.classList.remove('open'); ed.innerHTML = ''; return; }
  const n = (k, label, step, unit) => '<div><label class="f">' + label + (unit ? ' (' + unit + ')' : '') + '</label><input type="number" data-k="' + k + '" step="' + (step || 'any') + '" value="' + em[k] + '"></div>';
  ed.innerHTML =
    '<header><span class="dot" style="width:12px;height:12px;border-radius:50%;background:' + em.color + ';flex:0 0 12px"></span>' +
    '<input type="text" data-k="name" value="' + E.xmlEsc(em.name) + '" aria-label="Emitter name">' +
    '<button class="btn ghost" data-act="close" title="Close">Close</button></header>' +
    '<div class="grp"><h4>Location</h4>' +
    '<label class="f">MGRS or latitude, longitude</label><div class="row" style="margin:0"><input type="text" data-k="loc" value="' + (em.lat == null ? '' : E.toMGRS(em.lat, em.lon, 5)) + '" placeholder="13S EC 12345 67890"><button class="btn" data-act="pick" style="flex:0">Pick on map</button></div>' +
    '<div class="calc" data-calc="ll"></div>' +
    (em.source !== 'plan' ? '<div class="calc">Position from live feed (' + E.xmlEsc(em.source) + ')' + (em.uid ? ', id ' + E.xmlEsc(em.uid.slice(0, 18)) : '') + '</div>' : '') +
    '</div>' +
    '<div class="grp"><h4>' + (isSensor(em) ? 'Intercept range' : 'Coverage radius') + '</h4>' +
    '<div class="radius"><input type="range" data-k="radiusKm" min="1" max="300" step="1" value="' + Math.min(300, em.radiusKm) + '" aria-label="Coverage radius">' +
    '<input type="number" data-k="radiusKm" min="1" max="1000" step="1" value="' + em.radiusKm + '" aria-label="Coverage radius in km"><span>km</span></div>' +
    '<div class="calc" data-calc="radius"></div>' +
    '<div class="row" style="margin-bottom:0"><button class="btn" data-act="radAll">Use this radius for all emitters</button></div>' +
    '</div>' +
    '<div class="grp"><h4>Transmitter</h4>' +
    '<label class="f">Role</label><div class="seg" data-seg="role"><button data-v="comms" class="' + (em.role === 'comms' || !em.role ? 'on' : '') + '">Comms</button><button data-v="jammer" class="' + (isJammer(em) ? 'on' : '') + '">Jammer</button><button data-v="sensor" class="' + (isSensor(em) ? 'on' : '') + '">Sensor</button><button data-v="eny" class="' + (isEny(em) ? 'on' : '') + '">ENY</button></div>' +
    (isEny(em) ? '<p class="hint" style="margin:6px 0 0">An enemy emitter. Your DF teams try to get a LOB on it; it is left out of friendly coverage.</p><div class="g2">' + n('eJamBw', 'Jams a band of', 'any', 'MHz, 0 = no') + '<div></div></div>' : '') +
    (em.role === 'comms' || !em.role ? '<label class="f">Mesh network</label><input type="text" data-k="meshNet" list="meshNames" value="' + E.xmlEsc(em.meshNet || '') + '" placeholder="Not in a mesh"><datalist id="meshNames">' + [...new Set(S.emitters.map(meshName).filter(Boolean))].map(m => '<option value="' + E.xmlEsc(m) + '">').join('') + '</datalist><p class="hint" style="margin:4px 0 0">Nodes with the same mesh name try to link with each other over the terrain.</p>' : '') +
    (isSensor(em) ? '<p class="hint" style="margin:6px 0 0">A DF or intercept team. It does not transmit. The DF coverage view uses it to show where you get a LOB, cut or fix.</p><div class="g2">' +
      n('dfLoMHz', 'Search band from', 'any', 'MHz') + n('dfHiMHz', 'Search band to', 'any', 'MHz') + n('dfAccDeg', 'Bearing accuracy', 0.5, '° RMS') + n('rxSens', 'Sensitivity', 1, 'dBm') + n('txGain', 'Antenna gain', 0.5, 'dBi') + n('txHeight', isMsl(em.altRef) ? 'Altitude' : 'Antenna height', 0.5, isMsl(em.altRef) ? 'm MSL' : 'm AGL') + n('txLoss', 'Cable and line loss', 0.5, 'dB') + '</div>' +
      '<label class="f">Height reference</label><div class="seg" data-seg="altRef"><button data-v="agl" class="' + (isMsl(em.altRef) ? '' : 'on') + '">Above ground (AGL)</button><button data-v="msl" class="' + (isMsl(em.altRef) ? 'on' : '') + '">Above sea level (MSL)</button></div>' + '<div class="calc" data-calc="alt"></div>' +
      '<label class="f">Antenna pattern</label><div class="seg" data-seg="antType"><button data-v="omni" class="' + (em.antType !== 'dir' ? 'on' : '') + '">Omnidirectional</button><button data-v="dir" class="' + (em.antType === 'dir' ? 'on' : '') + '">Directional</button></div>' +
      (em.antType === 'dir' ? '<div class="g3">' + n('az', 'Azimuth', 1, '°T') + n('bw', 'Beamwidth', 1, '°') + n('fbr', 'Front/back', 1, 'dB') + '</div>' : '') + '</div>' : '') +
    (isSensor(em) ? '' :
    (isJammer(em) ? '<div class="g2">' + n('jamBwMHz', 'Jamming bandwidth', 'any', 'MHz') + '<div></div></div><div class="calc" data-calc="band"></div>' : '') +
    '<div class="g2">' +
    n('freqMHz', isJammer(em) ? 'Center frequency' : 'Frequency', 'any', 'MHz') + n('powerW', 'Power', 'any', 'W') + n('txGain', 'Antenna gain', 0.5, 'dBi') + n('txHeight', isMsl(em.altRef) ? 'Altitude' : 'Antenna height', 0.5, isMsl(em.altRef) ? 'm MSL' : 'm AGL') +
    n('txLoss', 'Cable and line loss', 0.5, 'dB') + n('miscLoss', 'Other losses', 0.5, 'dB') + '</div>' +
    '<label class="f">Height reference</label><div class="seg" data-seg="altRef"><button data-v="agl" class="' + (isMsl(em.altRef) ? '' : 'on') + '">Above ground (AGL)</button><button data-v="msl" class="' + (isMsl(em.altRef) ? 'on' : '') + '">Above sea level (MSL)</button></div>' + '<div class="calc" data-calc="alt"></div>' +
    '<label class="f">Antenna pattern</label><div class="seg" data-seg="antType"><button data-v="omni" class="' + (em.antType !== 'dir' ? 'on' : '') + '">Omnidirectional</button><button data-v="dir" class="' + (em.antType === 'dir' ? 'on' : '') + '">Directional</button></div>' +
    (em.antType === 'dir' ? '<div class="g3">' + n('az', 'Azimuth', 1, '°T') + n('bw', 'Beamwidth', 1, '°') + n('fbr', 'Front/back', 1, 'dB') + '</div>' : '') +
    '<div class="calc" data-calc="eirp"></div></div>' +
    (isEny(em) ? '' : '<div class="grp"><h4>Target receiver</h4>') +
    '<p class="hint" style="margin:4px 0 0">' + (isJammer(em) ? 'The receiver this jammer is attacking. Use the same settings as the friendly receiver.' : 'The receiver this emitter is talking to. Sensitivity sets where the link is denied.') + '</p><div class="g2">' +
    (isEny(em) ? '' : n('rxHeight', isMsl(em.rxAltRef) ? 'Altitude' : 'Antenna height', 0.5, isMsl(em.rxAltRef) ? 'm MSL' : 'm AGL') + n('rxGain', 'Antenna gain', 0.5, 'dBi') + n('rxLoss', 'Cable and line loss', 0.5, 'dB') + n('rxSens', 'Sensitivity', 1, 'dBm') + '</div>' +
      '<label class="f">Height reference</label><div class="seg" data-seg="rxAltRef"><button data-v="agl" class="' + (isMsl(em.rxAltRef) ? '' : 'on') + '">Above ground (AGL)</button><button data-v="msl" class="' + (isMsl(em.rxAltRef) ? 'on' : '') + '">Above sea level (MSL)</button></div>' + '<div class="calc" data-calc="rxalt"></div></div>')) +
    '<div class="grp"><h4>Display</h4><div class="g2">' +
    '<div><label class="f">Color</label><select data-k="color">' + COLORS.map(c => '<option value="' + c + '"' + (c === em.color ? ' selected' : '') + ' style="background:' + c + '">' + c + '</option>').join('') + '</select></div></div>' +
    '<div class="row" style="margin-top:12px"><button class="btn" data-act="profile">Path profile</button><button class="btn" data-act="dup">Duplicate</button><button class="btn" data-act="del" style="color:var(--red)">Delete</button></div></div>';
  ed.classList.add('open');
  const calc = () => {
    const ll = ed.querySelector('[data-calc=ll]');
    ll.innerHTML = em.lat == null ? 'Not placed yet. Use Pick on map or type a grid.' : 'Lat ' + fmt(em.lat, 5) + ', Lon ' + fmt(em.lon, 5) + (S.terrain.empty ? '' : ', ground <b>' + Math.round(S.terrain.elev(em.lat, em.lon)) + ' m</b>');
    const pdbm = 10 * Math.log10(Math.max(em.powerW, 1e-6) * 1000);
    radiusInfo(em, ed.querySelector('[data-calc=radius]'));
    const bandEl = ed.querySelector('[data-calc=band]');
    if (bandEl) {
      const fr = S.emitters.filter(e => !isJammer(e) && isOurs(e) && e.enabled), lo = em.freqMHz - em.jamBwMHz / 2, hi = em.freqMHz + em.jamBwMHz / 2;
      const hit = fr.filter(e => jamCovers(em, e)), miss = fr.filter(e => !jamCovers(em, e));
      bandEl.innerHTML = 'Covers ' + fmt(lo, lo < 100 ? 2 : 1) + ' to ' + fmt(hi, hi < 100 ? 2 : 1) + ' MHz. ' +
        (hit.length ? 'Reaches <b>' + hit.map(e => E.xmlEsc(e.name)).join(', ') + '</b>. ' : '') +
        (miss.length ? '<span style="color:var(--amber)">Off frequency for ' + miss.map(e => E.xmlEsc(e.name) + ' (' + fmt(e.freqMHz, e.freqMHz < 100 ? 2 : 0) + ' MHz)').join(', ') + '; no effect on ' + (miss.length > 1 ? 'them' : 'it') + '.</span>' : '');
    }
    const altEl = ed.querySelector('[data-calc=alt]'); if (altEl) altEl.innerHTML = altCalc(em);
    const rxAltEl = ed.querySelector('[data-calc=rxalt]'); if (rxAltEl) { rxAltEl.innerHTML = rxAltCalc(em); rxAltEl.style.display = rxAltEl.innerHTML ? '' : 'none'; }
    const eirpEl = ed.querySelector('[data-calc=eirp]'); if (eirpEl) eirpEl.innerHTML = 'Transmit power <b>' + fmt(pdbm) + ' dBm</b>, EIRP <b>' + fmt(E.eirpDbm(em)) + ' dBm</b>, wavelength ' + fmt(299.792458 / em.freqMHz, 2) + ' m';
  };
  calc();
  ed.querySelectorAll('[data-k]').forEach(inp => {
    const k = inp.dataset.k;
    inp.addEventListener(k === 'loc' ? 'change' : 'input', () => {
      if (k === 'name') { em.name = inp.value; }
      else if (k === 'meshNet') { em.meshNet = inp.value; }
      else if (k === 'color') { em.color = inp.value; renderEditor(); }
      else if (k === 'loc') {
        const p = E.parseLocation(inp.value);
        if (!p) { toast('Could not read that location. Use MGRS like 13S EC 12345 67890 or 38.74, -104.79'); return; }
        const first = em.lat == null; em.lat = p[0]; em.lon = p[1]; centerOn(em.lat, em.lon); if (first) onPlaced(em);
      } else {
        let v = parseFloat(inp.value); if (!isFinite(v)) return;
        if (k === 'dfLoMHz' || k === 'dfHiMHz') { em[k] = v; em.freqMHz = (em.dfLoMHz + em.dfHiMHz) / 2; }
        if (k === 'radiusKm') { v = clamp(v, 0.5, 1000); ed.querySelectorAll('[data-k=radiusKm]').forEach(o => { if (o !== inp) o.value = o.type === 'range' ? Math.min(300, v) : v; }); }
        em[k] = v;
      }
      calc(); renderList(); markStale(); draw(); persist(); publishSoon(); scheduleProfile();
    });
  });
  ed.querySelectorAll('[data-k=radiusKm]').forEach(inp => inp.addEventListener('change', () => ringIntoView(em)));
  ed.querySelectorAll('[data-seg] button').forEach(b => b.onclick = () => { const sg = b.parentNode.dataset.seg; if ((sg === 'altRef' || sg === 'rxAltRef') && (em[sg] || 'agl') !== b.dataset.v) convertRef(em, sg, b.dataset.v); em[sg] = b.dataset.v; if (b.dataset.v === 'eny') { em.color = '#F06A6A'; em.meshNet = ''; } if (b.dataset.v !== 'comms') em.meshNet = ''; if (b.dataset.v === 'sensor' && !(em.dfHiMHz > em.dfLoMHz)) { em.dfLoMHz = 30; em.dfHiMHz = 88; } renderEditor(); renderList(); markStale(); draw(); persist(); });
  ed.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const a = b.dataset.act;
    if (a === 'close') select(null);
    else if (a === 'pick') setTool('place');
    else if (a === 'radAll') { S.emitters.forEach(e => { if (e.source === 'plan' || e.id === em.id) e.radiusKm = em.radiusKm; }); renderList(); markStale(); draw(); persist(); toast('All emitters now use a ' + em.radiusKm + ' km radius'); }
    else if (a === 'del') removeEm(em.id);
    else if (a === 'profile') setTool('profile');
    else if (a === 'dup') {
      const c = Object.assign({}, em, { id: 'em' + (S.nextId++), name: uniqueName(em.name), color: COLORS[(S.nextId - 2) % COLORS.length], source: 'plan', uid: '', trail: null });
      if (c.lat != null) { const p = E.destination(c.lat, c.lon, 90, 2000); c.lat = p[0]; c.lon = p[1]; }
      S.emitters.push(c); select(c.id); markStale(); persist();
    }
  });
}
const NICE_RES = [30, 50, 75, 100, 150, 200, 300, 500, 750, 1000];
function autoRes(ems) {
  const R = Math.max(1, ...ems.map(e => e.radiusKm));
  return NICE_RES.find(v => v >= R * 2) || 1000; // about 1000 x 1000 cells per emitter
}
function resFor(ems) { const v = $('res').value; return v === 'auto' ? autoRes(ems) : parseFloat(v); }
function missingTiles(em) {
  if (S.terrain.empty || em.lat == null) return [];
  const dLat = em.radiusKm * 1000 / 111320, dLon = dLat / Math.cos(em.lat * D2R), out = [];
  for (let la = Math.floor(em.lat - dLat); la <= Math.floor(em.lat + dLat); la++)
    for (let lo = Math.floor(em.lon - dLon); lo <= Math.floor(em.lon + dLon); lo++)
      if (!S.terrain.has(la + 0.5, lo + 0.5)) out.push((la >= 0 ? 'N' : 'S') + String(Math.abs(la)).padStart(2, '0') + (lo >= 0 ? 'E' : 'W') + String(Math.abs(lo)).padStart(3, '0'));
  return out;
}
function radiusInfo(em, el) {
  if (!el) return;
  const hor = 4.12 * (Math.sqrt(Math.max(0, aglOf(em))) + Math.sqrt(Math.max(0, rxAglAtSite(em))));
  const res = $('res').value === 'auto' ? autoRes([em]) : parseFloat($('res').value);
  const cells = Math.round(em.radiusKm * 2000 / res);
  let h = 'Radio horizon over flat ground for these antenna heights is <b>' + fmt(hor, 1) + ' km</b>; hills and high ground extend or cut it. ' +
    'Grid ' + res + ' m' + ($('res').value === 'auto' ? ' (auto)' : '') + ', about ' + cells.toLocaleString() + ' × ' + cells.toLocaleString() + ' cells.';
  const miss = missingTiles(em);
  if (miss.length) h += '<br><span style="color:var(--amber)">No terrain loaded for ' + miss.slice(0, 6).join(', ') + (miss.length > 6 ? ' and ' + (miss.length - 6) + ' more' : '') + '. Those areas are treated as flat sea-level ground until you load the tiles.</span>';
  el.innerHTML = h;
}
function markStale() {
  if (S.df) { S.dfStale = true; const di = $('dfInfo'); if (di) di.textContent = 'Inputs changed since the last DF run. Compute DF coverage again to update it.'; }
  if (S.sig) { S.sigStale = true; const si = $('sigInfo'); if (si) si.textContent = 'Inputs changed since the last signature run. Compute the signature again to update it.'; }
  if (S.res) { S.resStale = true; $('runInfo').textContent = 'Inputs changed since the last run. Compute again to update the coverage.'; }
}

/* ------------------------------------------------------------------ map view */
const cv = $('map'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  // Measure the map area, not the 2D canvas: the canvas is hidden (0 x 0) while the 3D view is showing.
  const r = $('mapWrap').getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
  if (r.width < 2 || r.height < 2) return;
  W = r.width; H = r.height;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  baseDirty = true; draw();
}
function mkVP(w, h, lat, lon, mpp) {
  const k = 111320, c = Math.cos(lat * D2R);
  return { W: w, H: h, lat, lon, mpp, cosC: c,
    x: lo => w / 2 + (lo - lon) * k * c / mpp, y: la => h / 2 - (la - lat) * k / mpp,
    lonAt: x => lon + (x - w / 2) * mpp / (k * c), latAt: y => lat - (y - h / 2) * mpp / k };
}
function curVP() { return mkVP(W, H, S.view.lat, S.view.lon, S.view.mpp); }
function centerOn(lat, lon) { S.view.lat = lat; S.view.lon = lon; baseDirty = true; draw(); }
function fitBounds(b, pad) {
  if (!b) return;
  const wM = (b.east - b.west) * 111320 * Math.cos((b.north + b.south) / 2 * D2R), hM = (b.north - b.south) * 111320;
  S.view.lat = (b.north + b.south) / 2; S.view.lon = (b.east + b.west) / 2;
  S.view.mpp = Math.max(5, Math.max(wM / (W - (pad || 80)), hM / (H - (pad || 80))));
  baseDirty = true; draw();
}
function fitView() {
  const pts = S.emitters.filter(e => e.lat != null && e.enabled);
  if (S.res) return fitBounds(S.res.grid, 60);
  if (pts.length) {
    let b = { south: 90, north: -90, west: 180, east: -180 };
    for (const e of pts) { const r = e.radiusKm * 1000 / 111320, rl = r / Math.cos(e.lat * D2R); b.south = Math.min(b.south, e.lat - r); b.north = Math.max(b.north, e.lat + r); b.west = Math.min(b.west, e.lon - rl); b.east = Math.max(b.east, e.lon + rl); }
    return fitBounds(b, 60);
  }
  fitBounds(S.terrain.bounds(), 40);
}

/* -------- basemap: shaded relief */
let baseImg = null, baseVP = null, baseDirty = true, baseTimer = 0;
const HYPSO = [[0, [58, 68, 66]], [0.35, [82, 90, 82]], [0.7, [112, 112, 100]], [1, [150, 146, 136]]];
function hypso(t) {
  for (let i = 1; i < HYPSO.length; i++) if (t <= HYPSO[i][0]) {
    const a = HYPSO[i - 1], b = HYPSO[i], f = (t - a[0]) / (b[0] - a[0]);
    return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
  }
  return HYPSO[HYPSO.length - 1][1];
}
function renderBase(vp, scale, relief, gray) {
  const cw = Math.max(1, Math.round(vp.W * scale)), ch = Math.max(1, Math.round(vp.H * scale));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const img = g.createImageData(cw, ch), px = img.data;
  const el = new Float32Array(cw * ch);
  const T = S.terrain;
  const lons = new Float64Array(cw);
  for (let x = 0; x < cw; x++) lons[x] = vp.lonAt((x + 0.5) / scale);
  let mn = Infinity, mx = -Infinity;
  for (let y = 0; y < ch; y++) {
    const lat = vp.latAt((y + 0.5) / scale);
    for (let x = 0; x < cw; x++) {
      const lon = lons[x], k = y * cw + x;
      if (!T.has(lat, lon)) { el[k] = NaN; continue; }
      const v = T.elev(lat, lon); el[k] = v;
      if (v < mn) mn = v; if (v > mx) mx = v;
    }
  }
  const span = Math.max(50, mx - mn);
  const pm = vp.mpp / scale;
  const ex = clamp(1.6 + Math.log10(Math.max(1, pm)) * 0.9, 1.5, 6); // exaggerate relief as you zoom out
  const az = 315 * D2R, alt = 42 * D2R;
  const sx = Math.sin(az) * Math.cos(alt), sy = Math.cos(az) * Math.cos(alt), sz = Math.sin(alt);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const k = y * cw + x, v = el[k], o = k * 4;
    if (!(v === v)) { // no terrain: subtle backdrop
      if (gray) { px[o + 3] = 0; continue; }
      const s = ((x >> 3) + (y >> 3)) & 1 ? 0 : 3;
      px[o] = 27 + s; px[o + 1] = 35 + s; px[o + 2] = 44 + s; px[o + 3] = 255; continue;
    }
    const l = el[x > 0 ? k - 1 : k], r = el[x < cw - 1 ? k + 1 : k], u = el[y > 0 ? k - cw : k], d = el[y < ch - 1 ? k + cw : k];
    const dzdx = ((r === r ? r : v) - (l === l ? l : v)) / (2 * pm) * ex, dzdy = ((u === u ? u : v) - (d === d ? d : v)) / (2 * pm) * ex;
    const nx = -dzdx, ny = -dzdy, nz = 1, nl = Math.hypot(nx, ny, nz);
    let sh = (nx * -sx + ny * sy + nz * sz) / nl; // sun from NW
    sh = clamp(sh, 0, 1);
    if (gray) { const gv = clamp(128 + (sh - 0.66) * 300, 0, 255); px[o] = px[o + 1] = px[o + 2] = gv; px[o + 3] = 255; continue; }
    const base = hypso((v - mn) / span);
    const m = (1 - relief) + relief * (0.28 + 1.05 * sh);
    px[o] = base[0] * m; px[o + 1] = base[1] * m; px[o + 2] = base[2] * m; px[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function scheduleBase() {
  clearTimeout(baseTimer);
  baseTimer = setTimeout(() => {
    baseVP = curVP(); baseImg = renderBase(baseVP, Math.min(DPR, 1.5), S.disp.relief, imageryOn('screen')); baseDirty = false; draw();
  }, 70);
}

/* -------- imagery basemaps (online tile servers; opt-in) */
const R2D = 180 / Math.PI;
const BASEMAPS = {
  relief: { label: 'Shaded relief from DTED' },
  esri: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 19, exportable: true,
    attr: 'Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community' },
  esriTopo: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', max: 19, exportable: true,
    attr: 'Basemap: Esri, HERE, Garmin, USGS, NGA and contributors' },
  google: { google: true, max: 22, exportable: false, attr: 'Google' },
  custom: { custom: true, max: 20, exportable: true, attr: '' }
};
const TILES = { cache: new Map(), ver: 0, gSession: null, gKey: '', gBusy: false, errors: 0, warned: false, attr: '', redrawT: 0 };
function bmCur() { return BASEMAPS[S.disp.basemap || 'relief'] || BASEMAPS.relief; }
function imageryOn(purpose) {
  const bm = bmCur();
  if (bm === BASEMAPS.relief) return false;
  if (bm.custom && !/\{z\}/.test(S.disp.customUrl || '')) return false;
  if (bm.google && !TILES.gKey) return false;
  return purpose !== 'export' || bm.exportable;
}
function tileUrl(z, x, y) {
  const bm = bmCur();
  if (bm.google) return 'https://tile.googleapis.com/v1/2dtiles/' + z + '/' + x + '/' + y + '?session=' + encodeURIComponent(TILES.gSession) + '&key=' + encodeURIComponent(TILES.gKey);
  const t = bm.custom ? S.disp.customUrl : bm.url;
  return t.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{-y}', (1 << z) - 1 - y);
}
async function ensureGoogleSession() {
  if (TILES.gSession || TILES.gBusy || !TILES.gKey) return;
  TILES.gBusy = true;
  try {
    const r = await fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(TILES.gKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapType: 'satellite', language: 'en-US', region: 'US' }) });
    const j = await r.json();
    if (!r.ok || !j.session) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
    TILES.gSession = j.session; draw(); googleAttribution();
  } catch (e) { toast('Google imagery is unavailable: ' + e.message + '. Check that the key has the Map Tiles API enabled.', 8000); }
  TILES.gBusy = false;
}
let gAttrT = 0;
function googleAttribution() {
  clearTimeout(gAttrT);
  if (!bmCur().google || !TILES.gSession) return;
  gAttrT = setTimeout(async () => {
    const vp = curVP(), z = tileZoom(vp, DPR);
    try {
      const u = 'https://tile.googleapis.com/tile/v1/viewport?session=' + encodeURIComponent(TILES.gSession) + '&key=' + encodeURIComponent(TILES.gKey) +
        '&zoom=' + z + '&north=' + vp.latAt(0) + '&south=' + vp.latAt(vp.H) + '&east=' + vp.lonAt(vp.W) + '&west=' + vp.lonAt(0);
      const j = await (await fetch(u)).json();
      TILES.attr = 'Google' + (j.copyright ? ', ' + j.copyright : ''); showAttribution();
    } catch (e) { }
  }, 600);
}
function showAttribution() {
  const bm = bmCur(), el = $('attrib'); if (!el) return;
  el.textContent = !imageryOn('screen') ? '' : bm.google ? (TILES.attr || 'Google') : bm.custom ? 'Imagery: ' + hostOf(S.disp.customUrl) : bm.attr;
}
function hostOf(u) { try { return new URL(u.replace(/[{}]/g, '')).host; } catch (e) { return 'custom server'; } }
const tx2lon = (x, z) => x / Math.pow(2, z) * 360 - 180;
const ty2lat = (y, z) => R2D * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y / Math.pow(2, z)));
const lon2tx = (lon, z) => (lon + 180) / 360 * Math.pow(2, z);
const lat2ty = (lat, z) => { const r = clamp(lat, -85, 85) * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z); };
function tileZoom(vp, pr) {
  const want = vp.mpp / Math.max(1, pr || 1);
  return clamp(Math.round(Math.log2(156543.03 * Math.cos(vp.lat * D2R) / want) + 0.25), 2, bmCur().max || 19);
}
function neededTiles(vp, pr, maxTiles) {
  for (let z = tileZoom(vp, pr); z > 1; z--) {
    const x0 = Math.floor(lon2tx(vp.lonAt(0), z)), x1 = Math.floor(lon2tx(vp.lonAt(vp.W), z));
    const y0 = Math.floor(lat2ty(vp.latAt(0), z)), y1 = Math.floor(lat2ty(vp.latAt(vp.H), z));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= (maxTiles || 300)) {
      const n = Math.pow(2, z), out = [];
      for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) out.push([z, x, y]);
      return out;
    }
  }
  return [];
}
function tileKey(z, x, y) { return (S.disp.basemap === 'custom' ? S.disp.customUrl : S.disp.basemap) + '|' + z + '/' + x + '/' + y; }
function getTile(z, x, y) {
  const k = tileKey(z, x, y);
  let e = TILES.cache.get(k);
  if (e) { TILES.cache.delete(k); TILES.cache.set(k, e); return e; }
  if (bmCur().google && !TILES.gSession) { ensureGoogleSession(); return null; }
  e = { img: new Image(), ok: false, failed: false };
  e.img.crossOrigin = 'anonymous';
  e.p = new Promise(res => {
    e.img.onload = () => { e.ok = true; TILES.ver++; tileRedraw(); res(); };
    e.img.onerror = () => { e.failed = true; TILES.errors++; tileFailWarn(); res(); };
  });
  e.img.src = tileUrl(z, x, y);
  TILES.cache.set(k, e);
  while (TILES.cache.size > 900) TILES.cache.delete(TILES.cache.keys().next().value);
  return e;
}
function tileRedraw() { clearTimeout(TILES.redrawT); TILES.redrawT = setTimeout(draw, V3.on ? 500 : 60); }
function tileFailWarn() {
  if (TILES.warned || TILES.errors < 4) return;
  TILES.warned = true;
  const h = bmCur().google ? 'tile.googleapis.com' : bmCur().custom ? hostOf(S.disp.customUrl) : 'server.arcgisonline.com';
  toast('Imagery tiles are not loading from ' + h + '. The network may block it, or the server does not allow use from a local page. Shaded relief still works.', 9000);
}
function drawTiles(g, vp, pr, maxTiles) {
  const list = neededTiles(vp, pr, maxTiles);
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (const [z, x, y] of list) {
    const X0 = vp.x(tx2lon(x, z)), X1 = vp.x(tx2lon(x + 1, z)), Y0 = vp.y(ty2lat(y, z)), Y1 = vp.y(ty2lat(y + 1, z));
    const e = getTile(z, x, y);
    if (e && e.ok) { g.drawImage(e.img, X0, Y0, X1 - X0 + 0.6, Y1 - Y0 + 0.6); continue; }
    for (let dz = 1; dz <= 6 && z - dz >= 0; dz++) {
      const pz = z - dz, px = x >> dz, py = y >> dz, pe = TILES.cache.get(tileKey(pz, px, py));
      if (pe && pe.ok) {
        const sz = pe.img.naturalWidth / (1 << dz);
        g.drawImage(pe.img, (x - (px << dz)) * sz, (y - (py << dz)) * sz, sz, sz, X0, Y0, X1 - X0 + 0.6, Y1 - Y0 + 0.6);
        break;
      }
    }
  }
  g.restore();
  return list.length > 0;
}
function preloadTiles(vp, pr, maxTiles, ms) {
  const ps = neededTiles(vp, pr, maxTiles).map(([z, x, y]) => { const e = getTile(z, x, y); return e ? e.p : null; }).filter(Boolean);
  return Promise.race([Promise.all(ps), new Promise(r => setTimeout(r, ms || 10000))]);
}

/* -------- overlay image cache */
let ovCache = null; // {key, canvas, grid}
let contourCache = null;
const smCache = new WeakMap();
function sm(arr, r, grid) {
  grid = grid || (S.res && S.res.grid);
  if (!r || !grid) return arr;
  let m = smCache.get(arr); if (!m) { m = new Map(); smCache.set(arr, m); }
  if (!m.has(r)) m.set(r, E.smoothField(arr, grid.nx, grid.ny, r));
  return m.get(r);
}
function withSmooth(lay, r) { if (!lay) return lay; lay.raw = lay.field; lay.field = sm(lay.field, r); lay.contourField = sm(lay.raw, Math.max(2, r)); return lay; }
function curLayer() { return withSmooth(curLayerRaw(), S.disp.smooth); }
function curLayerRaw() {
  if (!S.res) return null;
  const g = S.res.grid;
  if (S.disp.layer === 'composite') {
    const thr = Math.min(...S.res.ems.map(e => e.rxSens));
    return { grid: g, field: S.res.comp.field, los: S.res.comp.los, cover: S.res.comp.cover, idx: S.res.comp.idx, thr, name: 'All emitters, best signal' };
  }
  const L = S.res.layers[S.disp.layer];
  if (!L) return null;
  return { grid: g, field: L.field, los: L.los, cover: L.field, idx: null, thr: L.em.rxSens, name: L.em.name, em: L.em };
}
function paintLayer(lay, w, h, mode) {
  const g = lay.grid, d = S.disp;
  if (isCatMode(mode)) return paintCats(lay, w, h);
  if (mode === 'los') return E.paintLOS(lay.cover, lay.los, g.nx, g.ny, w, h, Math.min(0.85, d.alpha));
  if (mode === 'server' && lay.idx) {
    const px = new Uint8ClampedArray(w * h * 4);
    const cols = S.res.ems.map(e => hexRgb(e.color));
    for (let y = 0; y < h; y++) {
      const j = Math.min(g.ny - 1, Math.floor((y + 0.5) / h * g.ny));
      for (let x = 0; x < w; x++) {
        const i = Math.min(g.nx - 1, Math.floor((x + 0.5) / w * g.nx)), id = lay.idx[j * g.nx + i];
        if (id < 0) continue;
        const o = (y * w + x) * 4, c = cols[id];
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255 * d.alpha * 0.85;
      }
    }
    return px;
  }
  return E.paintSignal(lay.field, g.nx, g.ny, w, h, { vmin: d.vmin, vmax: d.vmax, threshold: lay.thr, alpha: d.alpha, bandDb: d.bands });
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function overlayCanvas(lay, maxDim, mode) {
  const g = lay.grid;
  const up = clamp(Math.floor(maxDim / Math.max(g.nx, g.ny)), 1, 4);
  const w = g.nx * up, h = g.ny * up;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const px = paintLayer(lay, w, h, mode || S.disp.mode);
  c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
  return c;
}
function getOverlay() {
  const lay = isCatMode(S.disp.mode) ? catLayer(S.disp.mode) : curLayer(); if (!lay) return null;
  const d = S.disp, key = [S.res ? S.res.ver : 0, S.sig ? S.sig.ver : 0, d.layer, d.mode, d.vmin, d.vmax, d.alpha, d.bands, d.smooth, d.linkGood, d.linkPoor, d.jsDisrupt, d.jsDeny, d.jammer, d.wanted, d.jamBasis, d.sigSens, d.sigGain, d.sigDet, S.df ? S.df.ver : 0, d.dfPower, d.dfGain, d.dfMargin, d.dfAngle].join('|');
  if (!ovCache || ovCache.key !== key) ovCache = { key, canvas: overlayCanvas(lay, 2400), lay };
  return ovCache;
}
function contourLevels(lay) {
  const c = S.disp.contour; if (!c || S.disp.mode !== 'signal') return [];
  const out = [{ v: lay.thr, major: true }];
  for (let v = Math.ceil((lay.thr + 0.01) / c) * c; v <= S.disp.vmax + c; v += c) out.push({ v, major: false });
  return out;
}
function getContours() {
  const cm = isCatMode(S.disp.mode), lay = cm ? catLayer(S.disp.mode) : curLayer(); if (!lay) return null;
  const d = S.disp, key = [S.res ? S.res.ver : 0, S.sig ? S.sig.ver : 0, d.layer, d.contour, d.vmax, d.mode, d.smooth, d.linkGood, d.linkPoor, d.jsDisrupt, d.jsDeny, d.jammer, d.wanted, d.jamBasis, d.sigSens, d.sigGain, d.sigDet, S.df ? S.df.ver : 0, d.dfMargin, d.dfAngle, d.dfPower, d.dfGain].join('|');
  if (!contourCache || contourCache.key !== key) {
    const g = lay.grid;
    contourCache = { key, grid: g, sets: (cm ? catLevels(d.mode) : contourLevels(lay)).map(l => ({ major: l.major, v: l.v, segs: E.isoSegments(lay.contourField, g.nx, g.ny, l.v) })) };
  }
  return contourCache;
}

/* -------- link status and jamming effect (categorical views) */
const CATS = {
  reliable: { c: [63, 181, 138], a: 0.55, label: 'Reliable' },
  degraded: { c: [232, 197, 71], a: 0.82, label: 'Degraded' },
  disrupted: { c: [238, 138, 60], a: 0.9, label: 'Disrupted' },
  denied: { c: [215, 38, 61], a: 0.9, label: 'Denied' },
  unaffected: { c: [63, 181, 138], a: 0.38, label: 'Unaffected' },
  nolink: { c: [150, 160, 172], a: 0.22, label: 'No friendly link' },
  detected: { c: [215, 38, 61], a: 0.88, label: 'Likely detected' },
  possible: { c: [238, 138, 60], a: 0.85, label: 'Possibly detected' },
  hidden: { c: [63, 181, 138], a: 0.42, label: 'Hidden' },
  meshrel: { c: [63, 181, 138], a: 0.9, label: 'Reliable link' },
  meshup: { c: [232, 197, 71], a: 0.9, label: 'Link up' },
  meshmar: { c: [238, 138, 60], a: 0.9, label: 'Marginal or down' },
  meshjam: { c: [180, 140, 242], a: 0.9, label: 'Jammed' },
  lobfix: { c: [229, 72, 77], a: 0.8, label: 'Fix or cut' },
  lobline: { c: [90, 176, 240], a: 0.8, label: 'LOB' },
  lobrep: { c: [242, 193, 78], a: 0.8, label: 'Reported' },
  lobmiss: { c: [150, 160, 172], a: 0.5, label: 'No LOB' },
  dffix3: { c: [16, 122, 86], a: 0.85, label: 'Fix (3+ LOBs)' },
  dffix2: { c: [63, 181, 138], a: 0.75, label: 'Cut (2 LOBs)' },
  dfpoor: { c: [232, 197, 71], a: 0.82, label: 'LOBs too parallel' },
  dfdetect: { c: [238, 138, 60], a: 0.75, label: 'LOB only' },
  dfnone: { c: [150, 160, 172], a: 0.24, label: 'Not heard' }
};
const isCatMode = m => m === 'link' || m === 'jam' || m === 'sig' || m === 'df';
const isJammer = em => em.role === 'jammer';
const isSensor = em => em.role === 'sensor';
const isEny = em => em.role === 'eny';
const isOurs = em => !isSensor(em) && !isEny(em); // transmitters we own
const jamCovers = (j, w) => Math.abs(j.freqMHz - w.freqMHz) <= Math.max(0.0005, (j.jamBwMHz || 0) / 2);
let catCache = null;
function marginOf(L) {
  if (!L.margin) { const f = L.field, s = L.em.rxSens, m = new Float32Array(f.length); for (let k = 0; k < f.length; k++) m[k] = f[k] - s; L.margin = m; }
  return L.margin;
}
function jammerList() {
  const r = S.res; if (!r) return [];
  if (S.disp.jammer && S.disp.jammer !== 'all') return r.ems.filter(e => e.id === S.disp.jammer);
  return r.ems.filter(isJammer);
}
function wantedList() {
  const r = S.res; if (!r) return [];
  if (S.disp.wanted && S.disp.wanted !== 'best') return r.ems.filter(e => e.id === S.disp.wanted);
  return r.ems.filter(e => !isJammer(e));
}
function catLayer(mode) {
  if (mode === 'sig') return sigLayer();
  if (mode === 'df') return dfLayer();
  const r = S.res; if (!r) return null;
  const d = S.disp, g = r.grid, n = g.nx * g.ny;
  const key = [r.ver, mode, d.layer, d.jammer, d.wanted, d.smooth, d.jamBasis].join('|');
  if (catCache && catCache.key === key) return catCache.lay;
  let field, aux = null, name, jams = [], wants = [];
  if (mode === 'link') {
    if (d.layer === 'composite') { field = r.comp.margin; name = 'all friendly emitters'; }
    else { const L = r.layers[d.layer]; if (!L) return null; field = marginOf(L); name = L.em.name; }
  } else {
    jams = jammerList(); wants = wantedList().filter(e => !jams.includes(e));
    if (jams.length && d.jamBasis === 'footprint') {
      // Jammer footprint: jammer power at the target receiver compared with that receiver's sensitivity,
      // i.e. the worst case of a friendly receiver working right at the edge of its range.
      const Jf = new Float32Array(n).fill(NaN), F = new Float32Array(n).fill(NaN);
      const sens = Math.min(...jams.map(j => j.rxSens));
      for (const j of jams) { const f = r.layers[j.id].field; for (let k = 0; k < n; k++) { const v = f[k]; if (v === v) Jf[k] = Jf[k] === Jf[k] ? 10 * Math.log10(Math.pow(10, Jf[k] / 10) + Math.pow(10, v / 10)) : v; } }
      for (let k = 0; k < n; k++) if (Jf[k] === Jf[k]) F[k] = Jf[k] - sens;
      const lay = { grid: g, kind: 'jamfp', name: (jams.length > 1 ? 'all jammers' : jams[0].name), rawField: F, rawAux: null, J: Jf, S: null, jams, wants: [], offFreq: [], sens,
        field: sm(F, d.smooth), aux: null, contourField: sm(F, Math.max(2, d.smooth)) };
      catCache = { key, lay }; return lay;
    }
    if (!jams.length || !wants.length) { catCache = { key, lay: null }; return null; }
    // For each friendly link, add up only the jammers whose band covers its frequency.
    // At each point the receiver uses the best friendly link; its J/S decides the status.
    const J = new Float32Array(n).fill(NaN), Sw = new Float32Array(n).fill(NaN), M = new Float32Array(n).fill(NaN);
    field = new Float32Array(n).fill(NaN);
    const offFreq = jams.filter(j => !wants.some(w => jamCovers(j, w)));
    for (const w of wants) {
      const fw = r.layers[w.id].field, js = jams.filter(j => jamCovers(j, w)).map(j => r.layers[j.id].field);
      for (let k = 0; k < n; k++) {
        const v = fw[k]; if (!(v === v)) continue;
        const m = v - w.rxSens; if (M[k] >= m) continue;
        let p = 0; for (const f of js) { const jv = f[k]; if (jv === jv) p += Math.pow(10, jv / 10); }
        M[k] = m; Sw[k] = v; J[k] = p > 0 ? 10 * Math.log10(p) : NaN; field[k] = p > 0 ? J[k] - v : -99;
      }
    }
    var offF = offFreq;
    aux = M; name = (jams.length > 1 ? 'all jammers' : jams[0].name) + ' against ' + (wants.length > 1 ? 'all friendly links' : wants[0].name);
    var Jraw = J, Sraw = Sw;
  }
  let cf = sm(field, Math.max(2, d.smooth));
  if (aux) { cf = Float32Array.from(cf); for (let k = 0; k < n; k++) if (!(aux[k] >= 0)) cf[k] = NaN; } // no lines where there is no friendly link
  const lay = { grid: g, kind: mode, name, rawField: field, rawAux: aux, J: Jraw, S: Sraw, jams, wants, offFreq: offF || [],
    field: sm(field, d.smooth), aux: aux ? sm(aux, d.smooth) : null, contourField: cf };
  catCache = { key, lay };
  return lay;
}
function classify(mode, v, aux) {
  const d = S.disp;
  if (mode === 'link') {
    if (!(v === v)) return null;
    return v >= d.linkGood ? 'reliable' : v >= d.linkPoor ? 'degraded' : v >= 0 ? 'disrupted' : 'denied';
  }
  if (mode === 'df') { if (!(v === v)) return null; return DF_CLASSES[clamp(Math.round(v), 0, 4)]; }
  if (mode === 'sig') { if (!(v === v)) return null; return v >= d.sigDet ? 'detected' : v >= 0 ? 'possible' : 'hidden'; }
  if (mode === 'jamfp') { if (!(v === v)) return null; return v >= d.jsDeny ? 'denied' : v >= d.jsDisrupt ? 'disrupted' : 'unaffected'; }
  if (!(aux === aux)) return null;
  if (aux < 0) return 'nolink';
  if (!(v === v)) return 'unaffected';
  return v >= d.jsDeny ? 'denied' : v >= d.jsDisrupt ? 'disrupted' : 'unaffected';
}
function paintCats(lay, w, h) {
  const g = lay.grid, px = new Uint8ClampedArray(w * h * 4), al = S.disp.alpha;
  for (let y = 0; y < h; y++) {
    const gy = (y + 0.5) / h * g.ny;
    for (let x = 0; x < w; x++) {
      const gx = (x + 0.5) / w * g.nx;
      const v = E.sampleField(lay.field, g.nx, g.ny, gx, gy), a = lay.aux ? E.sampleField(lay.aux, g.nx, g.ny, gx, gy) : 0;
      const c = classify(lay.kind, v, a); if (!c) continue;
      const C = CATS[c], o = (y * w + x) * 4;
      px[o] = C.c[0]; px[o + 1] = C.c[1]; px[o + 2] = C.c[2]; px[o + 3] = 255 * Math.min(1, al * 1.15) * C.a;
    }
  }
  return px;
}
function catLevels(mode) {
  const d = S.disp;
  if (mode === 'sig') return [{ v: 0, major: true }, { v: d.sigDet, major: false }];
  if (mode === 'df') return [{ v: 0.5, major: false }, { v: 2.5, major: true }];
  return mode === 'link' ? [{ v: 0, major: true }, { v: d.linkPoor, major: false }, { v: d.linkGood, major: false }]
    : [{ v: d.jsDisrupt, major: false }, { v: d.jsDeny, major: true }];
}
function catSpec(mode, lay) {
  const d = S.disp;
  if (mode === 'df') return { kind: 'cats', title: 'DF coverage: LOB, cut and fix on an ENY emitter (' + (lay ? lay.name : 'our sensors') + ')',
    empty: lay ? 'Assumed ENY emitter: ' + (S.df ? S.df.f : d.dfFreq) + ' MHz, ' + d.dfPower + ' W, ' + d.dfGain + ' dBi, ' + d.dfHeight + ' m antenna.' + (S.dfStale ? ' Inputs changed: compute again.' : '') : 'Add sensors, then choose Compute DF coverage.', items: [
    ['dffix3', 'Fix: 3 or more LOBs'], ['dffix2', 'Cut: 2 LOBs intersecting'], ['dfpoor', 'LOBs too parallel: under ' + d.dfAngle + '°'],
    ['dfdetect', 'LOB only: 1 sensor hears it'], ['dfnone', 'Not heard']] };
  if (mode === 'sig') return { kind: 'cats', title: 'Signature: where an enemy receiver could hear ' + (lay ? lay.name : 'our emitters'),
    empty: lay ? 'dB over the enemy receiver\'s sensitivity (' + d.sigSens + ' dBm, ' + d.sigHeight + ' m antenna, ' + d.sigGain + ' dBi).' + (S.sigStale ? ' Inputs changed: compute again.' : '') : 'Choose Compute signature to run it.', items: [
    ['detected', 'Likely detected: ' + fmtS(d.sigDet) + ' dB or more'], ['possible', 'Possibly detected: 0 to ' + fmtS(d.sigDet) + ' dB'],
    ['hidden', 'Hidden: below enemy sensitivity']] };
  if (mode === 'jam' && lay && lay.kind === 'jamfp') return { kind: 'cats', title: 'Jammer footprint, ' + lay.name, empty: 'Worst case: a friendly receiver at the edge of its range (sensitivity ' + lay.sens + ' dBm).', items: [
    ['denied', 'Denied: ' + fmtS(d.jsDeny) + ' dB or more over sensitivity'], ['disrupted', 'Disrupted: ' + fmtS(d.jsDisrupt) + ' to ' + fmtS(d.jsDeny) + ' dB over'],
    ['unaffected', 'Below the disruption level']] };
  if (mode === 'link') return { kind: 'cats', title: 'Link status, ' + (lay ? lay.name : 'friendly emitters'), items: [
    ['reliable', 'Reliable: margin ' + d.linkGood + ' dB or more'], ['degraded', 'Degraded: ' + d.linkPoor + ' to ' + d.linkGood + ' dB margin'],
    ['disrupted', 'Disrupted: 0 to ' + d.linkPoor + ' dB margin'], ['denied', 'Denied: below receiver threshold']] };
  const off = lay && lay.offFreq.length ? lay.offFreq.map(j => j.name + ' (' + fmt(j.freqMHz, j.freqMHz < 100 ? 2 : 0) + ' MHz)').join(', ') + (lay.offFreq.length > 1 ? ' are' : ' is') + ' off the friendly frequencies and has no effect.' : '';
  return { kind: 'cats', title: lay ? 'Jamming effect, ' + lay.name : 'Jamming effect', empty: lay ? off : 'Set an emitter\'s role to Jammer, compute coverage, then choose it here.', items: [
    ['denied', 'Denied: J/S ' + fmtS(d.jsDeny) + ' dB or more'], ['disrupted', 'Disrupted: J/S ' + fmtS(d.jsDisrupt) + ' to ' + fmtS(d.jsDeny) + ' dB'],
    ['unaffected', 'Unaffected: J/S below ' + fmtS(d.jsDisrupt) + ' dB'], ['nolink', 'No friendly link to jam']] };
}
function fmtS(v) { return (v > 0 ? '+' : '') + v; }
function catAreas(lay) {
  const g = lay.grid, cell = (g.dLat * 111320) * (g.dLon * 111320 * Math.cos((g.north + g.south) / 2 * D2R)) / 1e6, out = {};
  for (let k = 0; k < lay.rawField.length; k++) { const c = classify(lay.kind, lay.rawField[k], lay.rawAux ? lay.rawAux[k] : 0); if (c) out[c] = (out[c] || 0) + cell; }
  return out;
}

/* -------- signature / EMCON: where an enemy intercept receiver could hear our emitters */
let sigVer = 0;
function runSignature(quiet) {
  const ems = S.emitters.filter(e => e.enabled && e.lat != null && isOurs(e));
  if (!ems.length) { toast('Add and place at least one emitter first'); return; }
  if (running) { toast('A computation is already running'); return; }
  const d = S.disp;
  running = true; const my = ++runId;
  const set = settings();
  const emc = ems.map(e => { const c = JSON.parse(JSON.stringify(e)); delete c.trail; c.rxHeight = d.sigHeight; c.rxAltRef = 'agl'; c.rxGain = 0; c.rxLoss = 0; c.radiusKm = Math.max(1, d.sigRadius); return c; });
  const grid = E.makeGrid(emc, resFor(emc), 4e6), n = grid.nx * grid.ny;
  const miss = [...new Set(emc.flatMap(missingTiles))];
  if (miss.length && !quiet) toast('Terrain missing for ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? ' and ' + (miss.length - 5) + ' more' : '') + ' inside the ' + d.sigRadius + ' km signature area. Load those DTED tiles for accurate results.', 7000);
  const layers = {}, jobs = [];
  emc.forEach(em => {
    layers[em.id] = { em, field: new Float32Array(n).fill(NaN) };
    const dLat = em.radiusKm * 1000 / 111320;
    const r0 = clamp(Math.floor((grid.north - (em.lat + dLat)) / grid.dLat) - 1, 0, grid.ny), r1 = clamp(Math.ceil((grid.north - (em.lat - dLat)) / grid.dLat) + 1, 0, grid.ny);
    const chunk = Math.max(4, Math.ceil(40000 / grid.nx));
    for (let r = r0; r < r1; r += chunk) jobs.push({ id: em.id, em, r0: r, r1: Math.min(r1, r + chunk) });
  });
  const total = jobs.length; let done = 0;
  const prog = $('prog'), bar = prog.firstElementChild; prog.style.display = 'block'; bar.style.width = '0%';
  $('btnRun').disabled = true; $('btnSig').disabled = true;
  $('sigInfo').textContent = 'Computing the signature of ' + emc.length + ' emitter' + (emc.length > 1 ? 's' : '') + ' out to ' + d.sigRadius + ' km on a ' + grid.nx + ' × ' + grid.ny + ' grid at ' + Math.round(grid.resM) + ' m…';
  const t0 = performance.now();
  const store = (job, out) => {
    layers[job.id].field.set(out, job.r0 * grid.nx);
    done++; bar.style.width = (100 * done / total).toFixed(1) + '%';
    if (done === total) finish();
  };
  const finish = () => {
    running = false; $('btnRun').disabled = false; $('btnSig').disabled = false; prog.style.display = 'none';
    if (my !== runId) return;
    S.sig = { grid, layers, ems: emc, ver: ++sigVer, h: d.sigHeight, R: d.sigRadius, set, when: new Date() };
    S.sigStale = false; ovCache = null; contourCache = null; catCache = null;
    $('sigInfo').textContent = 'Done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s. Enemy antenna ' + d.sigHeight + ' m, out to ' + d.sigRadius + ' km, ' + Math.round(grid.resM) + ' m grid.';
    refreshLayers(); if (V3.on) V3.meshKey = ''; draw();
  };
  const P = getPool();
  if (P.length) {
    const tiles = S.terrainVer; let q = 0;
    const feed = w => { if (q >= jobs.length) return; const j = jobs[q++]; w.cur = j; w.postMessage({ type: 'job', jid: q - 1, grid, em: j.em, set, r0: j.r0, r1: j.r1 }); };
    P.forEach(w => {
      if (w.ver !== tiles) { w.postMessage({ type: 'terrain', tiles: tilePayload() }); w.ver = tiles; }
      w.onmessage = e => { if (my !== runId) return; store(w.cur, e.data.out); feed(w); };
      feed(w);
    });
  } else {
    const loop = i => {
      if (my !== runId) return;
      const end = Math.min(jobs.length, i + 2);
      for (let k = i; k < end; k++) { const j = jobs[k]; store(j, E.computeRows(S.terrain, grid, j.em, set, j.r0, j.r1).out); }
      if (end < jobs.length) setTimeout(() => loop(end), 0);
    };
    loop(0);
  }
}
function sigLayer() {
  const G = S.sig; if (!G) return null;
  const d = S.disp, n = G.grid.nx * G.grid.ny;
  const key = ['sig', G.ver, d.layer, d.smooth, d.sigSens, d.sigGain].join('|');
  if (catCache && catCache.key === key) return catCache.lay;
  const one = d.layer !== 'composite' && G.layers[d.layer];
  const list = one ? [G.layers[d.layer]] : Object.values(G.layers);
  const P = new Float32Array(n).fill(NaN), F = new Float32Array(n).fill(NaN), who = new Int16Array(n).fill(-1);
  list.forEach((L, li) => { const f = L.field; for (let k = 0; k < n; k++) { const v = f[k]; if (v === v && !(P[k] >= v)) { P[k] = v; who[k] = li; } } });
  for (let k = 0; k < n; k++) if (P[k] === P[k]) { P[k] += d.sigGain; F[k] = P[k] - d.sigSens; }
  const name = one ? one.em.name : (list.length > 1 ? 'all emitters' : list[0].em.name);
  const lay = { grid: G.grid, kind: 'sig', name, rawField: F, rawAux: null, P, who, list,
    field: sm(F, d.smooth, G.grid), aux: null, contourField: sm(F, Math.max(2, d.smooth), G.grid) };
  catCache = { key, lay };
  return lay;
}

/* -------- DF coverage: where our sensors could hear and fix an enemy emitter */
let dfVer = 0;
function runDF(quiet) {
  const allSens = S.emitters.filter(e => e.enabled && e.lat != null && isSensor(e));
  const sens = allSens.filter(e => S.disp.dfFreq >= e.dfLoMHz && S.disp.dfFreq <= e.dfHiMHz);
  if (allSens.length && !sens.length) { toast('None of your sensors search ' + S.disp.dfFreq + ' MHz. Change the ENY frequency or the sensors\' search bands.', 7000); return; }
  if (!sens.length) { toast('Add a sensor first: pick the DF / intercept team template, or set an emitter\'s Role to Sensor.', 6000); return; }
  if (running) { toast('A computation is already running'); return; }
  const d = S.disp;
  running = true; const my = ++runId;
  const set = settings();
  // Path loss is reciprocal: compute from each sensor outward with a 0 dBm, 0 dBi source,
  // receiver height = assumed enemy antenna height. Sensor gain, loss and sensitivity are applied afterwards.
  const emc = sens.map(e => { const c = JSON.parse(JSON.stringify(e)); delete c.trail;
    c.sGain = e.txGain; c.sLoss = e.txLoss; c.sSens = e.rxSens;
    c.freqMHz = d.dfFreq; c.powerW = 0.001; c.txGain = 0; c.txLoss = 0; c.miscLoss = 0; c.rxHeight = d.dfHeight; c.rxAltRef = 'agl'; c.rxGain = 0; c.rxLoss = 0; return c; });
  const grid = E.makeGrid(emc, resFor(emc), 4e6), n = grid.nx * grid.ny;
  const miss = [...new Set(emc.flatMap(missingTiles))];
  if (miss.length && !quiet) toast('Terrain missing for ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? ' and ' + (miss.length - 5) + ' more' : '') + ' inside the sensors\' range. Load those DTED tiles for accurate results.', 7000);
  const layers = {}, jobs = [];
  emc.forEach(em => {
    layers[em.id] = { em, field: new Float32Array(n).fill(NaN) };
    const dLat = em.radiusKm * 1000 / 111320;
    const r0 = clamp(Math.floor((grid.north - (em.lat + dLat)) / grid.dLat) - 1, 0, grid.ny), r1 = clamp(Math.ceil((grid.north - (em.lat - dLat)) / grid.dLat) + 1, 0, grid.ny);
    const chunk = Math.max(4, Math.ceil(40000 / grid.nx));
    for (let r = r0; r < r1; r += chunk) jobs.push({ id: em.id, em, r0: r, r1: Math.min(r1, r + chunk) });
  });
  const total = jobs.length; let done = 0;
  const prog = $('prog'), bar = prog.firstElementChild; prog.style.display = 'block'; bar.style.width = '0%';
  $('btnRun').disabled = true; $('btnDF').disabled = true;
  $('dfInfo').textContent = 'Computing DF coverage for ' + emc.length + ' sensor' + (emc.length > 1 ? 's' : '') + ' on a ' + grid.nx + ' × ' + grid.ny + ' grid at ' + Math.round(grid.resM) + ' m…';
  const t0 = performance.now();
  const store = (job, out) => {
    layers[job.id].field.set(out, job.r0 * grid.nx);
    done++; bar.style.width = (100 * done / total).toFixed(1) + '%';
    if (done === total) finish();
  };
  const finish = () => {
    running = false; $('btnRun').disabled = false; $('btnDF').disabled = false; prog.style.display = 'none';
    if (my !== runId) return;
    S.df = { grid, layers, ems: emc, ver: ++dfVer, h: d.dfHeight, f: d.dfFreq, skipped: allSens.length - sens.length, set, when: new Date() };
    S.dfStale = false; ovCache = null; contourCache = null; catCache = null;
    $('dfInfo').textContent = 'Done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s. ' + emc.length + ' sensor' + (emc.length > 1 ? 's' : '') + ' at ' + d.dfFreq + ' MHz' + (S.df.skipped ? ' (' + S.df.skipped + ' not searching that frequency)' : '') + ', ENY antenna ' + d.dfHeight + ' m, ' + Math.round(grid.resM) + ' m grid.';
    if (V3.on) V3.meshKey = ''; draw();
  };
  const P = getPool();
  if (P.length) {
    const tiles = S.terrainVer; let q = 0;
    const feed = w => { if (q >= jobs.length) return; const j = jobs[q++]; w.cur = j; w.postMessage({ type: 'job', jid: q - 1, grid, em: j.em, set, r0: j.r0, r1: j.r1 }); };
    P.forEach(w => {
      if (w.ver !== tiles) { w.postMessage({ type: 'terrain', tiles: tilePayload() }); w.ver = tiles; }
      w.onmessage = e => { if (my !== runId) return; store(w.cur, e.data.out); feed(w); };
      feed(w);
    });
  } else {
    const loop = i => {
      if (my !== runId) return;
      const end = Math.min(jobs.length, i + 2);
      for (let k = i; k < end; k++) { const j = jobs[k]; store(j, E.computeRows(S.terrain, grid, j.em, set, j.r0, j.r1).out); }
      if (end < jobs.length) setTimeout(() => loop(end), 0);
    };
    loop(0);
  }
}
const DF_CLASSES = ['dfnone', 'dfdetect', 'dfpoor', 'dffix2', 'dffix3'];
function dfLayer() {
  const G = S.df; if (!G) return null;
  const d = S.disp, g = G.grid, n = g.nx * g.ny;
  const key = ['df', G.ver, d.smooth, d.dfPower, d.dfGain, d.dfMargin, d.dfAngle].join('|');
  if (catCache && catCache.key === key) return catCache.lay;
  const sensors = G.ems, ns = sensors.length;
  const pe = 10 * Math.log10(Math.max(1e-6, d.dfPower) * 1000) + d.dfGain;
  const score = new Float32Array(n).fill(NaN), cnt = new Uint8Array(n), ang = new Float32Array(n), best = new Float32Array(n).fill(NaN), bestIdx = new Int8Array(n).fill(-1);
  const heardMask = new Uint32Array(n);
  const brg = new Float64Array(ns);
  const cosL = Math.cos((g.north + g.south) / 2 * D2R);
  for (let j = 0; j < g.ny; j++) {
    const lat = g.north - (j + 0.5) * g.dLat;
    for (let i = 0; i < g.nx; i++) {
      const k = j * g.nx + i, lon = g.west + (i + 0.5) * g.dLon;
      let inside = false, c = 0, m = 0;
      for (let s = 0; s < ns; s++) {
        const f = G.layers[sensors[s].id].field[k];
        if (!(f === f)) continue;
        inside = true;
        const lvl = pe + f + sensors[s].sGain - sensors[s].sLoss;
        if (!(best[k] >= lvl)) { best[k] = lvl; bestIdx[k] = s; }
        if (lvl - sensors[s].sSens >= d.dfMargin) {
          brg[c] = Math.atan2((lon - sensors[s].lon) * cosL, lat - sensors[s].lat) / D2R; c++; m |= (1 << s);
        }
      }
      if (!inside) continue;
      let a = 0;
      for (let p = 0; p < c; p++) for (let q = p + 1; q < c; q++) { let dd = Math.abs(brg[p] - brg[q]) % 180; if (dd > 90) dd = 180 - dd; if (dd > a) a = dd; }
      cnt[k] = c; ang[k] = a; heardMask[k] = m;
      score[k] = c === 0 ? 0 : c === 1 ? 1 : a < d.dfAngle ? 2 : c === 2 ? 3 : 4;
    }
  }
  const lay = { grid: g, kind: 'df', name: ns > 1 ? ns + ' sensors' : sensors[0].name, rawField: score, rawAux: null, cnt, ang, best, bestIdx, heardMask, sensors,
    field: sm(score, d.smooth, g), aux: null, contourField: sm(score, Math.max(2, d.smooth), g) };
  catCache = { key, lay };
  return lay;
}
function drawMarker(g, em, x, y, sc) {
  if (isEny(em)) { // hostile: red diamond
    const r = 10 * sc;
    g.fillStyle = '#E5484D'; g.strokeStyle = '#fff'; g.lineWidth = 2 * sc;
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.2 * sc, 0, 7); g.fill();
    return;
  }
  if (isSensor(em)) { // sensors: square with a listening dot
    const r = 7.5 * sc;
    g.fillStyle = em.color; g.strokeStyle = '#fff'; g.lineWidth = 2 * sc;
    g.beginPath(); g.rect(x - r, y - r, 2 * r, 2 * r); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.4 * sc, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4 * sc;
    for (const a of [0, 90, 180, 270]) { const t = a * D2R; g.beginPath(); g.moveTo(x + Math.sin(t) * 13 * sc, y - Math.cos(t) * 13 * sc); g.lineTo(x + Math.sin(t) * 16 * sc, y - Math.cos(t) * 16 * sc); g.stroke(); }
    return;
  }
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5 * sc; g.lineCap = 'round';
  for (const s of [-1, 1]) for (const rr of [11, 15]) { g.beginPath(); g.arc(x, y, rr * sc, (s < 0 ? Math.PI : 0) - 0.55, (s < 0 ? Math.PI : 0) + 0.55); g.stroke(); }
  g.fillStyle = em.color; g.strokeStyle = '#fff'; g.lineWidth = 2 * sc;
  g.beginPath(); g.arc(x, y, 7 * sc, 0, 7); g.fill(); g.stroke();
}
function emSubLabel(em, mast) {
  const f = fmt(em.freqMHz, em.freqMHz < 100 ? 2 : 0) + ' MHz  ';
  if (isSensor(em)) return 'DF ' + fmt(em.dfLoMHz, 0) + '–' + fmt(em.dfHiMHz, 0) + ' MHz  ±' + fmt(em.dfAccDeg, 1) + '°' + (mast ? '  ' + mastTxt(em) : '');
  if (isEny(em)) return 'ENY  ' + f + fmt(em.powerW, em.powerW < 10 ? 1 : 0) + ' W';
  return f + fmt(em.powerW, em.powerW < 10 ? 1 : 0) + ' W' + (mast ? '  ' + mastTxt(em) : '');
}

/* -------- lines of bearing: which DF teams detect each ENY emitter, and the resulting LOB, cut or fix */
const KIND_TXT = { none: 'Not detected', lob: 'LOB only', parallel: 'LOBs too parallel', cut: 'CUT', fix: 'FIX' };
let lobCache = null;
function lobKey(list) { return list.map(e => [e.id, e.name, e.lat, e.lon, e.freqMHz, e.powerW, e.txGain, e.txHeight, e.altRef, e.txLoss, e.miscLoss, e.antType, e.az, e.bw, e.fbr, e.dfLoMHz, e.dfHiMHz, e.dfAccDeg, e.rxSens, e.radiusKm, e.color].join(',')).join(';'); }
function fixFrom(lat0, lon0, list, guessLL) {
  const L = list.map(l => { const xy = E.toLocal(lat0, lon0, l.lat, l.lon); return { x: xy[0], y: xy[1], brg: l.brg, sd: l.sd }; });
  const f = E.lobFix(L, guessLL ? E.toLocal(lat0, lon0, guessLL[0], guessLL[1]) : null); if (!f) return null;
  const ll = E.fromLocal(lat0, lon0, f.x, f.y); f.lat0 = lat0; f.lon0 = lon0; f.lat = ll[0]; f.lon = ll[1];
  return f;
}
function kindOf(n, fix) { if (!n) return 'none'; if (n === 1) return 'lob'; if (!fix || fix.crossing < S.disp.dfAngle) return 'parallel'; return n >= 3 ? 'fix' : 'cut'; }
function computeLOBs() {
  const enys = S.emitters.filter(e => e.enabled && e.lat != null && isEny(e));
  const sens = S.emitters.filter(e => e.enabled && e.lat != null && isSensor(e));
  const key = [S.terrainVer, $('model').value, $('kf').value, $('clutter').value, S.disp.dfMargin, S.disp.dfAngle, lobKey(enys), lobKey(sens)].join('|');
  if (lobCache && lobCache.key === key) return lobCache.res;
  const set = settings(); set.maxSamples = 800;
  const res = enys.map(e => {
    const lobs = sens.map(s => {
      const dist = E.distM(s.lat, s.lon, e.lat, e.lon), brg = E.bearing(s.lat, s.lon, e.lat, e.lon), o = { s, dist, brg, ok: false };
      if (e.freqMHz < s.dfLoMHz || e.freqMHz > s.dfHiMHz) { o.reason = o.short = 'off band'; return o; }
      if (dist > s.radiusKm * 1000) { o.reason = o.short = 'out of range'; return o; }
      const p = E.pathLoss(S.terrain, e.lat, e.lon, s.lat, s.lon, e.txHeight, s.txHeight, e.freqMHz, set, null, false, pairRefs(e, s.altRef));
      o.level = E.eirpDbm(e) - E.patternLossDb(e, E.bearing(e.lat, e.lon, s.lat, s.lon)) - (e.miscLoss || 0) - p.total + s.txGain - s.txLoss;
      o.margin = o.level - s.rxSens; o.los = p.los;
      if (o.margin < S.disp.dfMargin) {
        o.reason = o.margin >= 0 ? 'heard, ' + fmtS(Math.round(o.margin)) + ' dB, under the ' + S.disp.dfMargin + ' dB LOB margin'
          : (p.los ? 'too weak, ' : 'masked by terrain, ') + fmtS(Math.round(o.margin)) + ' dB';
        o.short = o.margin >= 0 ? 'no LOB ' + fmtS(Math.round(o.margin)) + ' dB' : (p.los ? 'weak ' : 'masked ') + fmtS(Math.round(o.margin)) + ' dB';
        return o;
      }
      o.ok = true; return o;
    });
    const hits = lobs.filter(l => l.ok);
    const fix = hits.length >= 2 ? fixFrom(e.lat, e.lon, hits.map(l => ({ lat: l.s.lat, lon: l.s.lon, brg: l.brg, sd: l.s.dfAccDeg })), [e.lat, e.lon]) : null;
    return { e, lobs, hits, fix, kind: kindOf(hits.length, fix) };
  });
  lobCache = { key, res };
  return res;
}
function reportedResult() {
  const sens = S.emitters.filter(e => e.enabled && e.lat != null && isSensor(e));
  const list = sens.map(s => ({ s, v: S.reported[s.id] })).filter(o => o.v !== '' && o.v != null && isFinite(parseFloat(o.v))).map(o => ({ s: o.s, brg: ((parseFloat(o.v) % 360) + 360) % 360 }));
  if (!list.length) return null;
  let lat0 = 0, lon0 = 0; list.forEach(o => { lat0 += o.s.lat / list.length; lon0 += o.s.lon / list.length; });
  const fix = list.length >= 2 ? fixFrom(lat0, lon0, list.map(o => ({ lat: o.s.lat, lon: o.s.lon, brg: o.brg, sd: o.s.dfAccDeg }))) : null;
  // a reported fix behind the sensors (LOBs diverging) is not a real intersection
  const ahead = fix && list.every(o => Math.cos((E.bearing(o.s.lat, o.s.lon, fix.lat, fix.lon) - o.brg) * D2R) > 0.5);
  return { list, fix: ahead ? fix : null, kind: kindOf(list.length, ahead ? fix : null), diverge: fix && !ahead };
}
function fmtKm(m) { return m >= 1000 ? fmt(m / 1000, m >= 10000 ? 0 : 1) + ' km' : Math.round(m / 10) * 10 + ' m'; }
function fixLabel(f) { return E.toMGRS(f.lat, f.lon, 5); }
/* Draw with any projection P(lat, lon) -> [x, y] or null, so the same code serves 2D, 3D and slides. */
function drawLOBsWith(g, P, sc, segs) {
  if (!S.disp.lobs) return;
  const font = getComputedStyle(document.body).fontFamily;
  const poly = (pts) => { let started = false; g.beginPath(); for (const ll of pts) { const q = P(ll[0], ll[1]); if (!q) { started = false; continue; } if (!started) { g.moveTo(q[0], q[1]); started = true; } else g.lineTo(q[0], q[1]); } };
  const line = (a, b) => { const pts = []; for (let i = 0; i <= segs; i++) pts.push([a[0] + (b[0] - a[0]) * i / segs, a[1] + (b[1] - a[1]) * i / segs]); poly(pts); };
  const label = (ll, lines, color, align, dx, dy) => {
    const q = P(ll[0], ll[1]); if (!q) return;
    g.save(); g.lineJoin = 'round'; g.textAlign = align || 'left';
    const x = q[0] + (dx || 0) * sc, y = q[1] + (dy || 0) * sc;
    lines.forEach((t, i) => {
      if (!t) return;
      g.font = (i ? '400 ' : '700 ') + Math.round((i ? 11.5 : 13) * sc) + 'px ' + font;
      g.strokeStyle = 'rgba(16,22,28,.92)'; g.lineWidth = 3.5 * sc; g.fillStyle = i ? 'rgba(235,240,245,.95)' : color;
      g.strokeText(t, x, y + i * 15 * sc); g.fillText(t, x, y + i * 15 * sc);
    });
    g.restore();
  };
  const leftOf = f => E.fromLocal(f.lat0, f.lon0, f.x - Math.abs(f.a * Math.cos(f.phi)) - Math.abs(f.b * Math.sin(f.phi)), f.y);
  const drawLob = (s, brg, dist, color, dashed) => {
    const L = Math.min(s.radiusKm * 1000, Math.max(dist * 1.3, dist + 2500));
    const acc = s.dfAccDeg || 0, wedge = [[s.lat, s.lon]];
    for (let i = 0; i <= 12; i++) wedge.push(E.destination(s.lat, s.lon, brg - acc + 2 * acc * i / 12, L));
    wedge.push([s.lat, s.lon]);
    g.save();
    if (acc > 0) { poly(wedge); g.fillStyle = color; g.globalAlpha = 0.16; g.fill(); g.globalAlpha = 1; }
    const end = E.destination(s.lat, s.lon, brg, L);
    if (dashed) g.setLineDash([8 * sc, 5 * sc]);
    line([s.lat, s.lon], end); g.strokeStyle = 'rgba(10,14,20,.7)'; g.lineWidth = 4.2 * sc; g.stroke();
    g.strokeStyle = color; g.lineWidth = 2 * sc; g.stroke();
    g.restore();
  };
  const drawEllipse = (f, color, fillA) => {
    const pts = E.ellipsePts(f.lat0, f.lon0, f, 72);
    g.save(); poly(pts); g.fillStyle = color; g.globalAlpha = fillA; g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3 * sc; g.stroke(); g.strokeStyle = color; g.lineWidth = 1.6 * sc; g.stroke();
    const c = P(f.lat, f.lon); if (c) { g.strokeStyle = '#fff'; g.lineWidth = 1.5 * sc; g.beginPath(); g.moveTo(c[0] - 6 * sc, c[1]); g.lineTo(c[0] + 6 * sc, c[1]); g.moveTo(c[0], c[1] - 6 * sc); g.lineTo(c[0], c[1] + 6 * sc); g.stroke(); }
    g.restore();
  };
  for (const r of computeLOBs()) {
    for (const l of r.lobs) {
      if (l.ok) { drawLob(l.s, l.brg, l.dist, l.s.color, false); continue; }
      if (!S.disp.lobMissed) continue;
      g.save(); g.setLineDash([3 * sc, 5 * sc]); line([l.s.lat, l.s.lon], [r.e.lat, r.e.lon]); g.strokeStyle = 'rgba(200,208,216,.55)'; g.lineWidth = 1.2 * sc; g.stroke(); g.restore();
      const mid = [l.s.lat + (r.e.lat - l.s.lat) * 0.45, l.s.lon + (r.e.lon - l.s.lon) * 0.45];
      label(mid, ['', l.short], '#fff', 'center', 0, 4);
    }
    if (r.fix && (r.kind === 'fix' || r.kind === 'cut' || r.kind === 'parallel')) {
      drawEllipse(r.fix, '#E5484D', 0.22);
      label(leftOf(r.fix), [KIND_TXT[r.kind] + '  ' + r.e.name, fixLabel(r.fix), '95% ellipse ' + fmtKm(2 * r.fix.a) + ' × ' + fmtKm(2 * r.fix.b)], r.kind === 'parallel' ? '#E8C547' : '#FF8A8E', 'right', -14, -6);
    } else if (r.kind === 'lob') {
      label([r.e.lat, r.e.lon], ['LOB only'], '#EE8A3C', 'right', -16, 4);
    }
  }
  const rep = reportedResult();
  if (rep) {
    for (const o of rep.list) drawLob(o.s, o.brg, rep.fix ? E.distM(o.s.lat, o.s.lon, rep.fix.lat, rep.fix.lon) : 15000, '#F2C14E', true);
    if (rep.fix) {
      drawEllipse(rep.fix, '#F2C14E', 0.2);
      label(leftOf(rep.fix), ['REPORTED ' + KIND_TXT[rep.kind], fixLabel(rep.fix), '95% ellipse ' + fmtKm(2 * rep.fix.a) + ' × ' + fmtKm(2 * rep.fix.b)], '#F2C14E', 'right', -14, 46);
    }
  }
}
/* Results card */
let lobCardKey = '', lobInputsKey = '';
function renderLobCard() {
  const card = $('lobCard');
  const sens = S.emitters.filter(e => e.enabled && e.lat != null && isSensor(e));
  if (!sens.length) { card.hidden = true; return; }
  card.hidden = false;
  const res = computeLOBs(), rep = reportedResult();
  const key = lobCache.key + '|' + JSON.stringify(S.reported) + '|' + S.disp.lobs + S.disp.lobMissed;
  if (key === lobCardKey) return;
  lobCardKey = key;
  const chip = k => '<span class="kchip k-' + k + '">' + KIND_TXT[k] + '</span>';
  let h = '';
  if (!res.length) h += '<p class="hint" style="margin:4px 0 8px">Add an ENY emitter (template "ENY emitter", or set a Role to ENY) to see which teams get a LOB on it.</p>';
  for (const r of res) {
    h += '<div class="lobres"><div class="lobhead">' + chip(r.kind) + '<b>' + E.xmlEsc(r.e.name) + '</b><span>' + r.hits.length + ' of ' + r.lobs.length + ' teams</span></div>';
    if (r.fix) h += '<div class="lobgrid">' + fixLabel(r.fix) + '<br>95% ellipse ' + fmtKm(2 * r.fix.a) + ' × ' + fmtKm(2 * r.fix.b) + ', crossing ' + Math.round(r.fix.crossing) + '°</div>';
    h += '<ul>' + r.lobs.map(l => '<li class="' + (l.ok ? 'ok' : 'no') + '"><i style="background:' + l.s.color + '"></i><em class="nm">' + E.xmlEsc(l.s.name) + '</em><span>' +
      (l.ok ? 'LOB ' + String(Math.round(l.brg) % 360).padStart(3, '0') + '°, ' + fmtS(Math.round(l.margin)) + ' dB' : l.reason) + '</span></li>').join('') + '</ul></div>';
  }
  $('lobBody').innerHTML = h;
  const ik = sens.map(s => s.id + s.name).join('|');
  if (ik !== lobInputsKey) {
    lobInputsKey = ik;
    $('repInputs').innerHTML = sens.map(s => '<label><i style="background:' + s.color + '"></i>' + E.xmlEsc(s.name) +
      '<input type="number" min="0" max="360" step="0.1" data-rep="' + s.id + '" value="' + (S.reported[s.id] != null ? S.reported[s.id] : '') + '" placeholder="°T"></label>').join('');
    $('repInputs').querySelectorAll('input').forEach(inp => inp.addEventListener('input', () => { S.reported[inp.dataset.rep] = inp.value; draw(); persist(); }));
  }
  $('repResult').innerHTML = !rep ? 'Type the bearings your teams report (degrees true).' :
    rep.diverge ? '<span style="color:var(--amber)">These bearings do not cross in front of the teams. Check the reported values.</span>' :
    chip(rep.kind) + (rep.fix ? ' <b>' + fixLabel(rep.fix) + '</b><br>95% ellipse ' + fmtKm(2 * rep.fix.a) + ' × ' + fmtKm(2 * rep.fix.b) + ', crossing ' + Math.round(rep.fix.crossing) + '°' : rep.list.length === 1 ? ' One bearing: enter a second for a cut.' : '');
}

/* -------- mesh networks: can the nodes stay linked over this terrain? */
const MESH_ST = {
  reliable: { c: '#3FB58A', k: 'ff8ab53f', label: 'Reliable' }, up: { c: '#E8C547', k: 'ff47c5e8', label: 'Up' },
  marginal: { c: '#EE8A3C', k: 'ff3c8aee', label: 'Marginal' }, down: { c: '#E5484D', k: 'ff4d48e5', label: 'Down' },
  jammed: { c: '#B48CF2', k: 'fff28cb4', label: 'Jammed' }
};
let meshCache = null;
const meshName = e => (e.meshNet || '').trim();
const enyJams = (j, f) => isEny(j) && j.eJamBw > 0 && Math.abs(j.freqMHz - f) <= j.eJamBw / 2;
function meshNodes() { return S.emitters.filter(e => e.enabled && e.lat != null && isOurs(e) && !isJammer(e) && meshName(e)); }
function meshJammers() { return S.emitters.filter(e => e.enabled && e.lat != null && (isJammer(e) || (isEny(e) && e.eJamBw > 0))); }
function computeMesh() {
  const nodes = meshNodes(), jams = meshJammers();
  const key = [S.terrainVer, $('model').value, $('kf').value, $('clutter').value, S.disp.meshMin, S.disp.linkGood, S.disp.jsDisrupt,
    lobKey(nodes), nodes.map(meshName).join('|'), lobKey(jams), jams.map(j => j.eJamBw + ',' + j.role).join('|')].join('#');
  if (meshCache && meshCache.key === key) return meshCache.res;
  const set = settings(); set.maxSamples = 800;
  const jl = new Map(); // jammer -> node received jammer power, cached per run
  const jamAt = (rx, f, lvl) => {
    let pw = 0, who = [];
    for (const j of jams) {
      if (!(isJammer(j) ? jamCovers(j, { freqMHz: f }) : enyJams(j, f))) continue;
      const d = E.distM(j.lat, j.lon, rx.lat, rx.lon); if (d > j.radiusKm * 1000) continue;
      const k = j.id + '>' + rx.id + '@' + f;
      if (!jl.has(k)) { const p = E.pathLoss(S.terrain, j.lat, j.lon, rx.lat, rx.lon, j.txHeight, rx.txHeight, f, set, null, false, pairRefs(j, rx.altRef)); jl.set(k, E.eirpDbm(j) - E.patternLossDb(j, E.bearing(j.lat, j.lon, rx.lat, rx.lon)) - (j.miscLoss || 0) - p.total + rx.txGain - rx.txLoss); }
      pw += Math.pow(10, jl.get(k) / 10); who.push(j);
    }
    return pw > 0 ? { js: 10 * Math.log10(pw) - lvl, who } : null;
  };
  const nets = new Map();
  for (const e of nodes) { const k = meshName(e); if (!nets.has(k)) nets.set(k, []); nets.get(k).push(e); }
  const res = [];
  for (const [name, ns] of nets) {
    const links = [];
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
      const a = ns[i], b = ns[j], dist = E.distM(a.lat, a.lon, b.lat, b.lon);
      const L = { a, b, i, j, dist };
      if (Math.abs(a.freqMHz - b.freqMHz) > 0.0005) { L.status = 'down'; L.reason = 'different frequency'; links.push(L); continue; }
      if (dist > Math.max(a.radiusKm, b.radiusKm) * 1000) { L.status = 'down'; L.reason = 'beyond analysis radius'; L.far = true; links.push(L); continue; }
      const p = E.pathLoss(S.terrain, a.lat, a.lon, b.lat, b.lon, a.txHeight, b.txHeight, a.freqMHz, set, null, false, pairRefs(a, b.altRef));
      const lab = E.eirpDbm(a) - E.patternLossDb(a, E.bearing(a.lat, a.lon, b.lat, b.lon)) - (a.miscLoss || 0) - p.total + b.txGain - b.txLoss;
      const lba = E.eirpDbm(b) - E.patternLossDb(b, E.bearing(b.lat, b.lon, a.lat, a.lon)) - (b.miscLoss || 0) - p.total + a.txGain - a.txLoss;
      L.mAB = lab - b.rxSens; L.mBA = lba - a.rxSens; L.margin = Math.min(L.mAB, L.mBA); L.los = p.los;
      if (L.margin >= 0) {
        const jb = jamAt(b, a.freqMHz, lab), ja = jamAt(a, a.freqMHz, lba);
        const worst = [jb, ja].filter(Boolean).sort((x, y) => y.js - x.js)[0];
        if (worst) { L.js = worst.js; if (worst.js >= S.disp.jsDisrupt) { L.status = 'jammed'; L.reason = 'jammed by ' + worst.who.map(w => w.name).join(', ') + ' (J/S ' + fmtS(Math.round(worst.js)) + ' dB)'; } }
      }
      if (!L.status) L.status = L.margin >= S.disp.linkGood ? 'reliable' : L.margin >= S.disp.meshMin ? 'up' : L.margin >= 0 ? 'marginal' : 'down';
      if (!L.reason) L.reason = L.status === 'down' ? (p.los ? 'too weak' : 'masked by terrain') : '';
      links.push(L);
    }
    const upIdx = links.map((l, k) => (l.status === 'reliable' || l.status === 'up') ? k : -1).filter(k => k >= 0);
    const G = E.meshGraph(ns.length, upIdx.map(k => [links[k].i, links[k].j]));
    G.bridges.forEach(bi => { links[upIdx[bi]].critical = true; });
    const up = upIdx.map(k => links[k]);
    const weakest = up.slice().sort((x, y) => x.margin - y.margin)[0];
    res.push({ name, nodes: ns, links, G, up, weakest, connected: G.groups.length === 1, cut: G.cut.map(i => ns[i]),
      hops: Math.max(0, ...G.diam), jammed: links.filter(l => l.status === 'jammed').length,
      freqMix: new Set(ns.map(e => e.freqMHz)).size > 1 });
  }
  meshCache = { key, res };
  return res;
}
/* Draw links with any node projection pos(em) -> [x, y] or null. */
function drawMeshWith(g, pos, sc) {
  if (!S.disp.mesh) return;
  const font = getComputedStyle(document.body).fontFamily;
  for (const net of computeMesh()) {
    const order = ['down', 'jammed', 'marginal', 'up', 'reliable'];
    const links = net.links.filter(l => !l.far && (S.disp.meshBroken || l.status === 'up' || l.status === 'reliable')).sort((x, y) => order.indexOf(x.status) - order.indexOf(y.status));
    for (const l of links) {
      const p = pos(l.a), q = pos(l.b); if (!p || !q) continue;
      const st = MESH_ST[l.status], good = l.status === 'up' || l.status === 'reliable';
      g.save(); g.lineCap = 'round';
      if (!good) g.setLineDash([7 * sc, 6 * sc]);
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
      if (l.critical) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7 * sc; g.stroke(); }
      g.strokeStyle = 'rgba(10,14,20,.6)'; g.lineWidth = (good ? 5 : 3.4) * sc; g.stroke();
      g.strokeStyle = st.c; g.lineWidth = (l.status === 'reliable' ? 3 : good ? 2.6 : 1.6) * sc; g.globalAlpha = good ? 1 : 0.85; g.stroke();
      g.restore();
      if (l.status !== 'reliable' || l.critical) {
        const t = l.status === 'jammed' ? 'jammed' : (l.margin >= 0 ? '+' : '') + Math.round(l.margin) + ' dB' + (l.critical ? '  critical' : '');
        g.save(); g.font = '600 ' + Math.round(11 * sc) + 'px ' + font; g.textAlign = 'center'; g.lineJoin = 'round';
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2 - 5 * sc;
        g.strokeStyle = 'rgba(16,22,28,.9)'; g.lineWidth = 3.5 * sc; g.strokeText(t, mx, my); g.fillStyle = st.c; g.fillText(t, mx, my); g.restore();
      }
    }
    for (const e of net.cut) { // single points of failure
      const p = pos(e); if (!p) continue;
      g.save(); g.strokeStyle = '#EE8A3C'; g.lineWidth = 2.4 * sc; g.setLineDash([4 * sc, 3 * sc]);
      g.beginPath(); g.arc(p[0], p[1], 21 * sc, 0, 7); g.stroke(); g.restore();
    }
  }
}
function meshLinkAt(x, y) {
  const vp = curVP(); let best = null, bd = 7;
  for (const net of computeMesh()) for (const l of net.links) {
    if (l.far || !(S.disp.meshBroken || l.status === 'up' || l.status === 'reliable')) continue;
    const ax = vp.x(l.a.lon), ay = vp.y(l.a.lat), bx = vp.x(l.b.lon), by = vp.y(l.b.lat);
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
    const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
    if (d < bd && t > 0.05 && t < 0.95) { bd = d; best = l; }
  }
  return best;
}
let meshCardKey = '';
function renderMeshCard() {
  const card = $('meshCard'), nets = computeMesh();
  if (!nets.length) { card.hidden = true; return; }
  card.hidden = false;
  const key = meshCache.key + '|' + S.disp.mesh + S.disp.meshBroken;
  if (key === meshCardKey) return;
  meshCardKey = key;
  const pair = l => E.xmlEsc(l.a.name) + '–' + E.xmlEsc(l.b.name);
  let h = '';
  for (const n of nets) {
    const split = !n.connected;
    h += '<div class="lobres"><div class="lobhead"><span class="kchip ' + (split ? 'k-fix' : n.cut.length ? 'k-parallel' : 'k-ok') + '">' + (split ? 'SPLIT INTO ' + n.G.groups.length : 'CONNECTED') + '</span><b>' + E.xmlEsc(n.name) + '</b><span>' + n.nodes.length + ' nodes</span></div>';
    if (n.nodes.length < 2) { h += '<div class="lobgrid">Add a second node with the same mesh name.</div></div>'; continue; }
    h += '<div class="lobgrid">' + n.up.length + ' of ' + n.links.length + ' links up' + (n.connected ? ', at most ' + n.hops + ' hop' + (n.hops === 1 ? '' : 's') : '') + (n.weakest ? '<br>Weakest up link ' + pair(n.weakest) + ' ' + fmtS(Math.round(n.weakest.margin)) + ' dB' : '') + '</div>';
    if (split) h += '<ul>' + n.G.groups.map((g, k) => '<li class="no"><em class="nm">Group ' + (k + 1) + '</em><span>' + g.map(i => E.xmlEsc(n.nodes[i].name)).join(', ') + '</span></li>').join('') + '</ul>';
    h += '<ul>' + (n.cut.length ? '<li class="warn"><em class="nm">Single point of failure</em><span>' + n.cut.map(e => E.xmlEsc(e.name)).join(', ') + '</span></li>' : (n.connected ? '<li class="ok"><em class="nm">No single point of failure</em><span></span></li>' : '')) +
      (n.links.some(l => l.critical) ? '<li class="warn"><em class="nm">Critical links</em><span>' + n.links.filter(l => l.critical).map(pair).join(', ') + '</span></li>' : '') +
      (n.jammed ? '<li class="no"><em class="nm">Jammed links</em><span>' + n.jammed + '</span></li>' : '') + '</ul>';
    if (n.freqMix) h += '<p class="hint" style="color:var(--amber);margin:4px 0 0">Nodes in this mesh are on different frequencies, so some cannot link.</p>';
    h += '</div>';
  }
  $('meshBody').innerHTML = h;
}

/* -------- scene drawing (shared by screen and slide export) */
function drawScene(g, vp, o) {
  o = o || {};
  const res = S.res;
  // basemap: optional imagery, then DTED shaded relief (blended over imagery as terrain shading)
  g.fillStyle = '#1B232C'; g.fillRect(0, 0, vp.W, vp.H);
  const imagery = imageryOn(o.export ? 'export' : 'screen') && drawTiles(g, vp, o.pr || DPR, o.maxTiles);
  g.save();
  if (imagery) { g.globalCompositeOperation = 'overlay'; g.globalAlpha = Math.min(1, S.disp.relief * 1.15); }
  if (o.base) g.drawImage(o.base, 0, 0, vp.W, vp.H);
  else if (baseImg && baseVP) {
    const x0 = vp.x(baseVP.lonAt(0)), y0 = vp.y(baseVP.latAt(0)), x1 = vp.x(baseVP.lonAt(baseVP.W)), y1 = vp.y(baseVP.latAt(baseVP.H));
    g.drawImage(baseImg, x0, y0, x1 - x0, y1 - y0);
  }
  g.restore();
  if (imagery && o.attrib) {
    const t = bmCur().custom ? 'Imagery: ' + hostOf(S.disp.customUrl) : bmCur().attr;
    g.save(); g.font = '400 ' + Math.round(11 * (o.scale || 1)) + 'px ' + getComputedStyle(document.body).fontFamily;
    const w = g.measureText(t).width; g.fillStyle = 'rgba(20,26,33,.7)'; g.fillRect(vp.W - w - 14, vp.H - 46, w + 14, 20);
    g.fillStyle = 'rgba(230,235,240,.85)'; g.fillText(t, vp.W - w - 7, vp.H - 32); g.restore();
  }

  // coverage
  const ov = (res || S.sig || S.df) ? (o.overlay || getOverlay()) : null;
  if (ov && ov.canvas) {
    const gr = (ov.lay && ov.lay.grid) || res.grid;
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(ov.canvas, vp.x(gr.west), vp.y(gr.north), vp.x(gr.east) - vp.x(gr.west), vp.y(gr.south) - vp.y(gr.north));
    g.restore();
    const cc = getContours();
    if (cc) drawContours(g, vp, cc, gr, o.scale || 1);
  }
  if (S.disp.grid) drawMGRSGrid(g, vp, o.scale || 1);
  if (!o.noEmitters) { drawMeshWith(g, em => [vp.x(em.lon), vp.y(em.lat)], o.scale || 1); drawLOBsWith(g, (la, lo) => [vp.x(lo), vp.y(la)], o.scale || 1, 1); drawEmitters(g, vp, o.scale || 1); }
  const ep = !o.noProfile && profEndpoints();
  if (ep) {
    const em = ep.a;
    g.save(); g.setLineDash([6, 5]); g.lineCap = 'round';
    g.strokeStyle = 'rgba(10,14,20,.5)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(vp.x(em.lon), vp.y(em.lat)); g.lineTo(vp.x(ep.lon), vp.y(ep.lat)); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6; g.stroke();
    g.setLineDash([]);
    if (!ep.b) { g.fillStyle = '#fff'; g.beginPath(); g.arc(vp.x(ep.lon), vp.y(ep.lat), 4, 0, 7); g.fill(); }
    g.restore();
  }
  if (!o.noScaleBar) drawScaleBar(g, vp, o.scale || 1, o.scaleBarY);
}
function drawContours(g, vp, cc, gr, sc) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (const set of cc.sets) {
      const s = set.segs; if (!s.length) continue;
      g.beginPath();
      for (let i = 0; i < s.length; i += 4) {
        g.moveTo(vp.x(gr.west + s[i] * gr.dLon), vp.y(gr.north - s[i + 1] * gr.dLat));
        g.lineTo(vp.x(gr.west + s[i + 2] * gr.dLon), vp.y(gr.north - s[i + 3] * gr.dLat));
      }
      if (pass === 0) { g.strokeStyle = 'rgba(10,14,20,.38)'; g.lineWidth = (set.major ? 3.6 : 2.4) * sc; }
      else { g.strokeStyle = set.major ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.55)'; g.lineWidth = (set.major ? 1.7 : 0.9) * sc; }
      g.stroke();
    }
  }
  g.restore();
}
function drawMGRSGrid(g, vp, sc) {
  const lat = vp.lat, lon = vp.lon;
  if (lat < -80 || lat > 84) return;
  const zone = E.utmZone(lat, lon);
  const corners = [[vp.latAt(0), vp.lonAt(0)], [vp.latAt(0), vp.lonAt(vp.W)], [vp.latAt(vp.H), vp.lonAt(0)], [vp.latAt(vp.H), vp.lonAt(vp.W)]].map(p => E.llToUtm(p[0], p[1], zone));
  const south = lat < 0;
  let e0 = Math.min(...corners.map(c => c.easting)), e1 = Math.max(...corners.map(c => c.easting));
  let n0 = Math.min(...corners.map(c => c.northing)), n1 = Math.max(...corners.map(c => c.northing));
  const steps = [100, 1000, 10000, 100000];
  let st = steps.find(s => s / vp.mpp >= 70 * sc) || 100000;
  if ((e1 - e0) / st > 200) return;
  g.save();
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1 * sc;
  g.font = '500 ' + Math.round(11 * sc) + 'px ' + getComputedStyle(document.body).fontFamily;
  g.fillStyle = 'rgba(230,235,240,.75)';
  const lab = v => st >= 100000 ? String(Math.floor(v / 100000) % 10) : String(Math.floor(v / 1000) % 100).padStart(2, '0') + (st === 100 ? '.' + Math.floor(v / 100) % 10 : '');
  const samples = 16;
  for (let e = Math.ceil(e0 / st) * st; e <= e1; e += st) {
    g.beginPath();
    for (let i = 0; i <= samples; i++) { const n = n0 + (n1 - n0) * i / samples; const p = E.utmToLl(zone, e, n, south); i ? g.lineTo(vp.x(p[1]), vp.y(p[0])) : g.moveTo(vp.x(p[1]), vp.y(p[0])); }
    g.stroke();
    const pt = E.utmToLl(zone, e, (n0 + n1) / 2, south); const x = vp.x(pt[1]);
    const ly = vp.H - (vp.export ? 8 : 38) * sc; if (x > 250 * sc && x < vp.W - 20 * sc) g.fillText(lab(e), x + 3 * sc, ly);
  }
  for (let n = Math.ceil(n0 / st) * st; n <= n1; n += st) {
    g.beginPath();
    for (let i = 0; i <= samples; i++) { const e = e0 + (e1 - e0) * i / samples; const p = E.utmToLl(zone, e, n, south); i ? g.lineTo(vp.x(p[1]), vp.y(p[0])) : g.moveTo(vp.x(p[1]), vp.y(p[0])); }
    g.stroke();
    const pt = E.utmToLl(zone, (e0 + e1) / 2, n, south); const y = vp.y(pt[0]);
    if (y > (vp.export ? 24 : 70) * sc && y < vp.H - 60 * sc) g.fillText(lab(n), 5 * sc, y - 3 * sc);
  }
  g.restore();
}
function isStale(em) { return em.source !== 'plan' && em.lastSeen && (Date.now() - em.lastSeen) / 1000 > (parseFloat($('staleSec').value) || 120); }
function ringIntoView(em) {
  if (em.lat == null) return;
  const vp = curVP(), R = em.radiusKm * 1000, x = vp.x(em.lon), y = vp.y(em.lat);
  const right = vp.W - ($('editor').classList.contains('open') ? 360 : 20);
  if (x - R / vp.mpp > 20 && x + R / vp.mpp < right && y - R / vp.mpp > 70 && y + R / vp.mpp < vp.H - 50) return;
  const dLat = R * 1.08 / 111320, dLon = dLat / Math.cos(em.lat * D2R);
  fitBounds({ north: em.lat + dLat, south: em.lat - dLat, west: em.lon - dLon, east: em.lon + dLon * 1.6 }, 60);
}
function radiusHandle(em, vp) {
  const right = vp.W - ($('editor').classList.contains('open') ? 360 : 20), bottom = vp.H - 50;
  let first = null;
  for (const brg of [270, 180, 0, 90, 225, 315, 135, 45]) {
    const p = E.destination(em.lat, em.lon, brg, em.radiusKm * 1000), xy = [vp.x(p[1]), vp.y(p[0])];
    if (!first) first = xy;
    if (xy[0] > 20 && xy[0] < right && xy[1] > 70 && xy[1] < bottom) return xy;
  }
  return first;
}
function drawRings(g, vp, sc) {
  const font = getComputedStyle(document.body).fontFamily;
  for (const em of S.emitters) {
    if (em.lat == null || !em.enabled || (isEny(em) && em.id !== S.selId)) continue;
    const sel = em.id === S.selId;
    const pts = E.circle(em.lat, em.lon, em.radiusKm * 1000, 128);
    g.save();
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(vp.x(p[1]), vp.y(p[0])) : g.moveTo(vp.x(p[1]), vp.y(p[0])));
    g.setLineDash(sel ? [7 * sc, 5 * sc] : [2 * sc, 5 * sc]);
    g.strokeStyle = 'rgba(10,14,20,.4)'; g.lineWidth = (sel ? 3.5 : 2.5) * sc; g.stroke();
    g.strokeStyle = sel ? 'rgba(227,169,59,.95)' : 'rgba(255,255,255,.35)'; g.lineWidth = (sel ? 1.6 : 1) * sc; g.stroke();
    g.setLineDash([]);
    if (sel) {
      const [hx, hy] = radiusHandle(em, vp), x = vp.x(em.lon), y = vp.y(em.lat);
      g.strokeStyle = 'rgba(227,169,59,.6)'; g.lineWidth = 1 * sc; g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy); g.stroke();
      g.fillStyle = '#E3A93B'; g.strokeStyle = '#1A222B'; g.lineWidth = 2 * sc;
      g.beginPath(); g.arc(hx, hy, 7 * sc, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#1A222B'; g.beginPath(); g.moveTo(hx - 3.5 * sc, hy); g.lineTo(hx - 0.5 * sc, hy - 3 * sc); g.lineTo(hx - 0.5 * sc, hy + 3 * sc); g.fill();
      g.beginPath(); g.moveTo(hx + 3.5 * sc, hy); g.lineTo(hx + 0.5 * sc, hy - 3 * sc); g.lineTo(hx + 0.5 * sc, hy + 3 * sc); g.fill();
      const t = fmt(em.radiusKm, em.radiusKm < 10 ? 1 : 0) + ' km';
      g.font = '600 ' + Math.round(12.5 * sc) + 'px ' + font; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(16,22,28,.9)'; g.lineWidth = 3.5 * sc; g.strokeText(t, hx + 12 * sc, hy - 9 * sc);
      g.fillStyle = '#E3A93B'; g.fillText(t, hx + 12 * sc, hy - 9 * sc);
    }
    g.restore();
  }
}
function drawEmitters(g, vp, sc) {
  const font = getComputedStyle(document.body).fontFamily;
  if (!vp.export) drawRings(g, vp, sc);
  for (const em of S.emitters) {
    if (em.lat == null) continue;
    const x = vp.x(em.lon), y = vp.y(em.lat);
    if (x < -200 || y < -200 || x > vp.W + 200 || y > vp.H + 200) continue;
    const stale = isStale(em);
    g.save();
    g.globalAlpha = em.enabled ? (stale ? 0.45 : 1) : 0.4;
    if (em.trail && em.trail.length > 1) {
      for (let i = 1; i < em.trail.length; i++) {
        g.strokeStyle = em.color; g.globalAlpha = (em.enabled ? 1 : 0.4) * (0.15 + 0.6 * i / em.trail.length); g.lineWidth = 2 * sc;
        g.beginPath(); g.moveTo(vp.x(em.trail[i - 1][1]), vp.y(em.trail[i - 1][0])); g.lineTo(vp.x(em.trail[i][1]), vp.y(em.trail[i][0])); g.stroke();
      }
      g.globalAlpha = em.enabled ? (stale ? 0.45 : 1) : 0.4;
    }
    if (em.antType === 'dir') {
      const r = 46 * sc, a0 = (em.az - em.bw / 2 - 90) * D2R, a1 = (em.az + em.bw / 2 - 90) * D2R;
      const grd = g.createRadialGradient(x, y, 4 * sc, x, y, r);
      grd.addColorStop(0, em.color + 'aa'); grd.addColorStop(1, em.color + '00');
      g.fillStyle = grd; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a0, a1); g.closePath(); g.fill();
    }
    if (em.id === S.selId && !vp.export) { g.strokeStyle = '#E3A93B'; g.lineWidth = 2.5 * sc; g.beginPath(); g.arc(x, y, 14 * sc, 0, 7); g.stroke(); }
    if (stale) { g.setLineDash([3 * sc, 3 * sc]); g.strokeStyle = '#fff'; g.lineWidth = 1.2 * sc; g.beginPath(); g.arc(x, y, 12 * sc, 0, 7); g.stroke(); g.setLineDash([]); }
    drawMarker(g, em, x, y, sc);
    if (S.disp.labels) {
      g.font = '600 ' + Math.round(13 * sc) + 'px ' + font; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(16,22,28,.85)'; g.lineWidth = 3.5 * sc; g.fillStyle = '#fff';
      g.strokeText(em.name, x + 19 * sc, y - 2 * sc); g.fillText(em.name, x + 19 * sc, y - 2 * sc);
      g.font = '400 ' + Math.round(11.5 * sc) + 'px ' + font; g.fillStyle = 'rgba(230,235,240,.9)';
      const sub = emSubLabel(em, false);
      g.strokeText(sub, x + 19 * sc, y + 12 * sc); g.fillText(sub, x + 19 * sc, y + 12 * sc);
    }
    g.restore();
  }
}
function niceDist(m) { const p = Math.pow(10, Math.floor(Math.log10(m))); for (const k of [5, 2, 1]) if (k * p <= m) return k * p; return p; }
function drawScaleBar(g, vp, sc, yPos) {
  const target = 140 * sc, m = niceDist(target * vp.mpp), px = m / vp.mpp;
  const x = 16 * sc, y = yPos || vp.H - 48 * sc;
  g.save();
  g.fillStyle = 'rgba(20,26,33,.65)'; g.fillRect(x - 8 * sc, y - 20 * sc, px + 16 * sc + 60 * sc, 32 * sc);
  g.fillStyle = '#fff'; g.fillRect(x, y, px / 2, 5 * sc); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + px / 2, y, px / 2, 5 * sc);
  g.strokeStyle = '#fff'; g.lineWidth = 1 * sc; g.strokeRect(x, y, px, 5 * sc);
  g.font = '500 ' + Math.round(12 * sc) + 'px ' + getComputedStyle(document.body).fontFamily; g.fillStyle = '#fff';
  g.fillText('0', x - 3 * sc, y - 5 * sc);
  g.fillText(m >= 1000 ? (m / 1000) + ' km' : m + ' m', x + px - 6 * sc, y - 5 * sc);
  g.restore();
}

let raf = 0;
function draw() {
  try { renderLobCard(); renderMeshCard(); } catch (e) { console.warn(e); }
  if (bmCur().google) googleAttribution();
  if (V3.on) { refresh3d(); return; }
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (baseDirty) scheduleBase();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawScene(ctx, curVP());
    drawLegend($('legCanvas'), 1);
  });
}

/* ------------------------------------------------------------------ legend */
function legendSpec() {
  if (isCatMode(S.disp.mode)) return catSpec(S.disp.mode, catLayer(S.disp.mode));
  const lay = curLayer();
  const hasMesh = S.disp.mesh && computeMesh().length, hasLob = S.disp.lobs && (computeLOBs().some(r => r.lobs.length) || reportedResult());
  if (!lay && (hasMesh || hasLob)) {
    const items = [];
    if (hasMesh) items.push(['meshrel', 'Mesh link, reliable (' + S.disp.linkGood + ' dB or more)'], ['meshup', 'Mesh link, up (' + S.disp.meshMin + ' to ' + S.disp.linkGood + ' dB)'],
      ['meshmar', 'Marginal or down (dashed)'], ['meshjam', 'Jammed (dashed)']);
    if (hasLob) items.push(['lobfix', 'FIX or CUT: 95% error ellipse'], ['lobline', 'LOB, shaded by bearing accuracy'], ['lobrep', 'Reported bearings and fix'], ['lobmiss', 'Team cannot get a LOB']);
    return { kind: 'cats', title: hasMesh && hasLob ? 'Mesh links and lines of bearing' : hasMesh ? 'Mesh links' : 'Lines of bearing', items,
      empty: (hasMesh ? 'White halo: critical link. Orange ring: single point of failure. ' : '') + (hasLob ? 'Cut or fix needs LOBs crossing at ' + S.disp.dfAngle + '° or more.' : '') };
  }
  if (!lay) return { title: 'Received signal (dBm)', kind: 'signal', thr: Math.min(-110, ...S.emitters.map(e => e.rxSens)) };
  if (S.disp.mode === 'los') return { title: 'Line of sight from ' + (lay.em ? lay.em.name : 'any emitter'), kind: 'los' };
  if (S.disp.mode === 'server') return { title: 'Strongest emitter at each point', kind: 'server' };
  return { title: 'Received signal (dBm)', kind: 'signal', thr: lay.thr };
}
function drawLegend(c, sc, spec) {
  spec = spec || legendSpec();
  $('legTitle').textContent = spec.title;
  const g = c.getContext('2d');
  const items = spec.kind === 'server' ? (S.res ? S.res.ems : []) : null;
  const h = spec.kind === 'cats' ? spec.items.length * 22 + 4 + (spec.empty ? 50 : 0) : spec.kind === 'server' ? Math.max(24, items.length * 20 + 4) : spec.kind === 'los' ? 30 : 74;
  if (c.height !== h * sc) c.height = h * sc;
  c.style.height = h + 'px'; c.style.width = (c.width / sc) + 'px';
  g.setTransform(sc, 0, 0, sc, 0, 0); g.clearRect(0, 0, c.width, c.height);
  drawLegendBody(g, spec, c.width / sc, items);
}
function drawLegendBody(g, spec, w, items, textColor) {
  const font = getComputedStyle(document.body).fontFamily;
  const tc = textColor || '#E6EBF0', mc = textColor ? textColor : '#95A2B0';
  g.font = '400 12px ' + font; g.textBaseline = 'alphabetic';
  if (spec.kind === 'los') {
    const sw = (x, col, t) => { g.fillStyle = col; g.fillRect(x, 6, 16, 16); g.fillStyle = tc; g.fillText(t, x + 22, 19); };
    sw(0, 'rgb(64,196,170)', 'Line of sight'); sw(118, 'rgba(70,56,100,1)', 'Masked by terrain');
    return;
  }
  if (spec.kind === 'cats') {
    spec.items.forEach(([c, t], i) => {
      const C = CATS[c];
      g.fillStyle = 'rgba(' + C.c.join(',') + ',' + Math.max(0.55, C.a) + ')'; g.fillRect(0, 4 + i * 22, 16, 16);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.strokeRect(0.5, 4.5 + i * 22, 15, 15);
      g.fillStyle = tc; g.fillText(t, 24, 17 + i * 22);
    });
    if (spec.empty) { g.fillStyle = mc; wrapText(g, spec.empty, 0, spec.items.length * 22 + 18, w, 15); }
    return;
  }
  if (spec.kind === 'server') {
    (items || []).forEach((e, i) => { g.fillStyle = e.color; g.fillRect(0, 4 + i * 20, 16, 14); g.fillStyle = tc; g.fillText(e.name, 24, 15 + i * 20); });
    return;
  }
  const d = S.disp, x0 = 0, bw = w - 2, y0 = 4, bh = 14;
  const span = d.vmax - d.vmin;
  for (let i = 0; i < bw; i++) {
    let v = d.vmin + span * i / bw;
    if (d.bands) v = d.vmin + Math.floor((v - d.vmin) / d.bands) * d.bands + d.bands / 2;
    const c = E.rampColor((v - d.vmin) / span);
    g.fillStyle = 'rgb(' + c.map(Math.round).join(',') + ')'; g.fillRect(x0 + i, y0, 1, bh);
  }
  if (spec.thr != null && spec.thr > d.vmin && spec.thr < d.vmax) {
    const tx = x0 + (spec.thr - d.vmin) / span * bw;
    g.fillStyle = 'rgba(20,26,33,.75)'; g.fillRect(x0, y0, tx - x0, bh);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx, y0 - 2); g.lineTo(tx, y0 + bh + 2); g.stroke();
  }
  const step = span > 60 ? 20 : 10;
  g.fillStyle = tc; g.textAlign = 'center';
  let lastX = -99;
  for (let v = Math.ceil(d.vmin / step) * step; v <= d.vmax; v += step) {
    const x = x0 + (v - d.vmin) / span * bw;
    g.fillRect(x, y0 + bh, 1, 4);
    const lx = clamp(x, 14, w - 14);
    if (lx - lastX >= 34) { g.fillText(String(v), lx, y0 + bh + 17); lastX = lx; }
  }
  g.textAlign = 'left'; g.fillStyle = mc;
  g.fillText('Weaker', 0, y0 + bh + 35); g.textAlign = 'right'; g.fillText('Stronger', w, y0 + bh + 35); g.textAlign = 'left';
  if (spec.thr != null) { g.fillStyle = tc; g.fillRect(0, y0 + bh + 45, 12, 2); g.fillStyle = mc; g.fillText('Receiver threshold ' + Math.round(spec.thr) + ' dBm', 18, y0 + bh + 50); }
}

/* ------------------------------------------------------------------ interaction */
let drag = null;
function hitEmitter(x, y) {
  const vp = curVP(); let best = null, bd = 16;
  for (const em of S.emitters) { if (em.lat == null) continue; const d = Math.hypot(vp.x(em.lon) - x, vp.y(em.lat) - y); if (d < bd) { bd = d; best = em; } }
  return best;
}
function evXY(ev) { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
cv.addEventListener('pointerdown', ev => {
  const [x, y] = evXY(ev); cv.setPointerCapture(ev.pointerId);
  const vp = curVP(), lat = vp.latAt(y), lon = vp.lonAt(x);
  if (S.tool === 'place') {
    let em = selEm();
    if (!em || em.lat != null && !em._placing) { em = newEmitter(+$('tplSel').value); S.selId = em.id; }
    em.lat = lat; em.lon = lon; em._placing = false;
    setTool('pan'); renderList(); renderEditor(); markStale(); draw(); persist(); publishSoon(); updateEmpty(); onPlaced(em);
    return;
  }
  if (S.tool === 'profile') { runProfile(lat, lon); return; }
  const se = selEm();
  if (se && se.lat != null) { const h = radiusHandle(se, vp); if (Math.hypot(h[0] - x, h[1] - y) < 13) { drag = { radius: se, sx: x, sy: y, moved: false }; cv.classList.add('drag'); return; } }
  const em = hitEmitter(x, y);
  if (em) { select(em.id); drag = { em, moved: false, sx: x, sy: y }; }
  else drag = { pan: true, sx: x, sy: y, lat: S.view.lat, lon: S.view.lon, moved: false };
  cv.classList.add('drag');
});
cv.addEventListener('pointermove', ev => {
  const [x, y] = evXY(ev);
  if (!drag) {
    const se = selEm(); let near = false;
    if (se && se.lat != null && S.tool === 'pan') { const h = radiusHandle(se, curVP()); near = Math.hypot(h[0] - x, h[1] - y) < 13; }
    cv.style.cursor = near ? 'ew-resize' : '';
  }
  if (drag) {
    if (Math.hypot(x - drag.sx, y - drag.sy) > 3) drag.moved = true;
    if (drag.radius) {
      const vp = curVP(), em = drag.radius;
      let km = E.distM(em.lat, em.lon, vp.latAt(y), vp.lonAt(x)) / 1000;
      km = km < 10 ? Math.round(km * 2) / 2 : Math.round(km);
      em.radiusKm = clamp(km, 0.5, 1000);
      $('editor').querySelectorAll('[data-k=radiusKm]').forEach(o => o.value = o.type === 'range' ? Math.min(300, em.radiusKm) : em.radiusKm);
      radiusInfo(em, $('editor').querySelector('[data-calc=radius]'));
      draw();
    } else if (drag.pan) {
      const vp = mkVP(W, H, drag.lat, drag.lon, S.view.mpp);
      S.view.lat = drag.lat + (y - drag.sy) * S.view.mpp / 111320;
      S.view.lon = drag.lon - (x - drag.sx) * S.view.mpp / (111320 * vp.cosC);
      baseDirty = true; draw();
    } else if (drag.moved) {
      const vp = curVP(); drag.em.lat = vp.latAt(y); drag.em.lon = vp.lonAt(x); draw(); scheduleProfile();
    }
  }
  readout(x, y);
});
cv.addEventListener('pointerup', () => {
  if (drag && drag.radius && drag.moved) { renderList(); markStale(); persist(); publishSoon(); }
  if (drag && drag.em && drag.moved) { renderList(); renderEditor(); markStale(); persist(); publishSoon(); scheduleProfile(); }
  if (drag && drag.pan && !drag.moved) {
    const l = meshLinkAt(drag.sx, drag.sy);
    if (l) { setProfilePair(l.a.id, l.b.id); if ($('profile').classList.contains('collapsed')) $('profToggle').click(); }
    else select(null);
  }
  drag = null; cv.classList.remove('drag');
});
cv.addEventListener('wheel', ev => {
  ev.preventDefault();
  const [x, y] = evXY(ev), vp = curVP(), lat = vp.latAt(y), lon = vp.lonAt(x);
  S.view.mpp = clamp(S.view.mpp * Math.exp(ev.deltaY * 0.0015), 2, 5000);
  const v2 = curVP();
  S.view.lat += lat - v2.latAt(y); S.view.lon += lon - v2.lonAt(x);
  baseDirty = true; draw();
}, { passive: false });
function readout(x, y) {
  const vp = curVP(), lat = vp.latAt(y), lon = vp.lonAt(x);
  const parts = ['<span><b>' + E.toMGRS(lat, lon, 5) + '</b></span>', '<span>' + fmt(lat, 5) + ', ' + fmt(lon, 5) + '</span>'];
  if (S.terrain.has(lat, lon)) parts.push('<span>Elevation <b>' + Math.round(S.terrain.elev(lat, lon)) + ' m</b></span>');
  const cm = isCatMode(S.disp.mode), cl = cm ? catLayer(S.disp.mode) : null;
  if (cl) {
    const g = cl.grid, gx = (lon - g.west) / g.dLon, gy = (g.north - lat) / g.dLat;
    if (gx >= 0 && gy >= 0 && gx < g.nx && gy < g.ny) {
      const k = Math.floor(gy) * g.nx + Math.floor(gx), v = cl.rawField[k], a = cl.rawAux ? cl.rawAux[k] : 0, c = classify(cl.kind, v, a);
      if (c) {
        const col = 'rgb(' + CATS[c].c.join(',') + ')';
        parts.push('<span><b style="color:' + col + '">' + CATS[c].label + '</b></span>');
        if (cl.kind === 'link') parts.push('<span>Margin <b>' + (v >= 0 ? '+' : '') + fmt(v, 0) + ' dB</b></span>');
        else if (cl.kind === 'df') {
          const names = cl.sensors.filter((s, si) => cl.heardMask[k] & (1 << si)).map(s => E.xmlEsc(s.name));
          parts.push('<span>LOBs <b>' + cl.cnt[k] + '</b>' + (names.length ? ' (' + names.join(', ') + ')' : '') + '</span>');
          if (cl.cnt[k] >= 2) parts.push('<span>Best crossing angle <b>' + Math.round(cl.ang[k]) + '°</b></span>');
          if (cl.bestIdx[k] >= 0) parts.push('<span>Strongest at ' + E.xmlEsc(cl.sensors[cl.bestIdx[k]].name) + ' <b>' + fmt(cl.best[k], 0) + ' dBm</b></span>');
        }
        else if (cl.kind === 'sig') parts.push('<span>Enemy would receive <b>' + fmt(cl.P[k], 0) + ' dBm</b>, ' + fmtS(Math.round(v)) + ' dB over its sensitivity</span>' + (cl.list.length > 1 && cl.who[k] >= 0 ? '<span>Loudest: <b>' + E.xmlEsc(cl.list[cl.who[k]].em.name) + '</b></span>' : ''));
        else if (cl.kind === 'jamfp') parts.push('<span>Jammer <b>' + fmt(cl.J[k], 0) + ' dBm</b>, ' + fmtS(Math.round(v)) + ' dB over sensitivity</span>');
        else {
          if (cl.S[k] === cl.S[k]) parts.push('<span>Friendly signal <b>' + fmt(cl.S[k], 0) + ' dBm</b></span>');
          if (cl.J[k] === cl.J[k]) parts.push('<span>Jammer <b>' + fmt(cl.J[k], 0) + ' dBm</b></span>');
          if (cl.J[k] === cl.J[k] && cl.S[k] === cl.S[k]) parts.push('<span>J/S <b>' + fmtS(Math.round(v)) + ' dB</b></span>');
        }
      }
    }
  }
  const lay = cm ? null : curLayer();
  if (lay) {
    const g = lay.grid, gx = (lon - g.west) / g.dLon, gy = (g.north - lat) / g.dLat;
    if (gx >= 0 && gy >= 0 && gx < g.nx && gy < g.ny) {
      const k = Math.floor(gy) * g.nx + Math.floor(gx);
      const v = E.sampleField(lay.raw, g.nx, g.ny, gx, gy);
      if (v === v) {
        const m = v - lay.thr;
        parts.push('<span>Signal <b>' + fmt(v, 0) + ' dBm</b></span><span>Margin <b style="color:' + (m >= 0 ? 'var(--teal)' : 'var(--red)') + '">' + (m >= 0 ? '+' : '') + fmt(m, 0) + ' dB</b></span>');
      }
      if (lay.cover[k] === lay.cover[k]) parts.push('<span>' + (lay.los[k] ? 'Line of sight' : 'Masked by terrain') + '</span>');
      if (lay.idx && lay.idx[k] >= 0) parts.push('<span>Best: <b>' + E.xmlEsc(S.res.ems[lay.idx[k]].name) + '</b></span>');
    }
  }
  $('readoutText').innerHTML = parts.join('');
}
function setTool(t) {
  if (V3.on && t !== 'pan') { if (t === 'fit') { viewPreset('oblique'); return; } setView3d(false); }
  if (t === 'fit') { fitView(); return; }
  if (t === 'profile' && !pickProfileEm()) { toast('Place an emitter first, then choose Path profile'); return; }
  S.tool = t; cv.className = t === 'pan' ? '' : t;
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  if (t === 'place') { const em = selEm(); if (em) em._placing = true; toast('Click the map to place ' + (em ? em.name : 'a new emitter')); }
  if (t === 'profile') toast('Click any point to see the path profile from ' + pickProfileEm().name);
}
function pickProfileEm() { const s = selEm(); if (s && s.lat != null) return s; return S.emitters.find(e => e.lat != null) || null; }
document.querySelectorAll('#tools button').forEach(b => b.onclick = () => setTool(b.dataset.t));
window.addEventListener('keydown', ev => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const k = ev.key.toLowerCase();
  if (k === 'p' || k === 'escape') setTool('pan'); else if (k === 'e') setTool('place'); else if (k === 'r') setTool('profile'); else if (k === 'f') setTool('fit'); else if (k === '3') setView3d(!V3.on); else if (k === '[') setSide(!document.body.classList.contains('side-collapsed'));
  else if ((k === 'delete' || k === 'backspace') && selEm()) removeEm(S.selId);
});

/* ------------------------------------------------------------------ compute */
const WORKER_TAIL = '\n;(function(){var T=null;self.onmessage=function(e){var m=e.data;if(m.type==="terrain"){T=new self.RFEngine.Terrain(m.tiles);return;}' +
  'if(m.type==="job"){var r=self.RFEngine.computeRows(T,m.grid,m.em,m.set,m.r0,m.r1);self.postMessage({jid:m.jid,out:r.out,los:r.los},[r.out.buffer,r.los.buffer]);}};})();';
let pool = null;
function getPool() {
  if (pool) return pool;
  pool = [];
  try {
    const src = $('engine-src').textContent + WORKER_TAIL;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = clamp((navigator.hardwareConcurrency || 4) - 1, 1, 12);
    for (let i = 0; i < n; i++) { const w = new Worker(url); w.ver = -1; pool.push(w); }
  } catch (e) { pool = []; }
  return pool;
}
function tilePayload() { return S.terrain.list.map(t => ({ name: t.name, latS: t.latS, lonW: t.lonW, nLat: t.nLat, nLon: t.nLon, dLat: t.dLat, dLon: t.dLon, data: t.data, kind: t.kind })); }
function settings() {
  const stepIn = parseFloat($('step').value) || 0;
  return { model: $('model').value, kFactor: parseFloat($('kf').value) || 4 / 3, clutterDbPerKm: parseFloat($('clutter').value) || 0,
    stepM: stepIn > 0 ? stepIn : Math.max(25, S.terrain.minSpacingM()), maxSamples: 600, edges: 2 };
}
let runId = 0, running = false, rerunPending = false;
function runCoverage(quiet) {
  const ems = S.emitters.filter(e => e.enabled && e.lat != null && isOurs(e));
  if (!ems.length) { toast(S.emitters.some(e => !isOurs(e)) ? 'Sensors do not transmit. Add a transmitter, or choose Show, then DF coverage.' : 'Add and place at least one emitter first', 6000); return; }
  if (S.terrain.empty && $('model').value !== 'fspl' && !quiet) toast('No terrain loaded, so ground is treated as flat sea level', 4500);
  if (running) { rerunPending = true; return; }
  running = true; const my = ++runId;
  const set = settings();
  const resM = resFor(ems);
  const grid = E.makeGrid(ems, resM, 4e6);
  const miss = [...new Set(ems.flatMap(missingTiles))];
  if (miss.length && !quiet) toast('Terrain missing for ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? ' and ' + (miss.length - 5) + ' more' : '') + '. Load those DTED tiles for accurate coverage there.', 7000);
  const n = grid.nx * grid.ny;
  const layers = {};
  const jobs = [];
  ems.forEach((em, ei) => {
    const emc = JSON.parse(JSON.stringify(em)); delete emc.trail;
    layers[em.id] = { em: emc, field: new Float32Array(n).fill(NaN), los: new Uint8Array(n) };
    const dLat = em.radiusKm * 1000 / 111320;
    const r0 = clamp(Math.floor((grid.north - (em.lat + dLat)) / grid.dLat) - 1, 0, grid.ny), r1 = clamp(Math.ceil((grid.north - (em.lat - dLat)) / grid.dLat) + 1, 0, grid.ny);
    const chunk = Math.max(4, Math.ceil(40000 / grid.nx));
    for (let r = r0; r < r1; r += chunk) jobs.push({ id: em.id, em: emc, r0: r, r1: Math.min(r1, r + chunk) });
  });
  const total = jobs.length; let done = 0;
  const prog = $('prog'), bar = prog.firstElementChild; prog.style.display = 'block'; bar.style.width = '0%';
  $('btnRun').disabled = true;
  $('runInfo').textContent = 'Computing ' + ems.length + ' emitter' + (ems.length > 1 ? 's' : '') + ' on a ' + grid.nx + ' × ' + grid.ny + ' grid at ' + Math.round(grid.resM) + ' m' + ($('res').value === 'auto' ? ' (auto)' : '') + (grid.coarsened ? ' (resolution coarsened to ' + Math.round(grid.resM) + ' m to fit memory)' : '') + '…';
  const t0 = performance.now();
  const store = (job, out, los) => {
    const L = layers[job.id], off = job.r0 * grid.nx;
    L.field.set(out, off); L.los.set(los, off);
    done++; bar.style.width = (100 * done / total).toFixed(1) + '%';
    if (done === total) finish();
  };
  const finish = () => {
    running = false; $('btnRun').disabled = false; prog.style.display = 'none';
    if (my !== runId) return;
    S.res = { grid, layers, ems: ems.map(e => layers[e.id].em), ver: my, set, when: new Date() };
    buildComposite(); S.resStale = false;
    $('runInfo').textContent = 'Done in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s. ' + grid.nx + ' × ' + grid.ny + ' cells at ' + Math.round(grid.resM) + ' m.';
    refreshLayers(); if (!quiet && !S._fitOnce) { S._fitOnce = true; fitView(); } draw();
    if (!quiet && ems.some(isJammer) && !isCatMode(S.disp.mode)) toast('Jammer signal is shown with the others. To see where it disrupts or denies links, choose Show, then Jamming effect.', 7000);
    if (rerunPending) { rerunPending = false; setTimeout(() => runCoverage(true), 50); }
  };
  const P = getPool();
  if (P.length) {
    const tiles = S.terrainVer;
    let q = 0, failed = false;
    const feed = w => {
      if (q >= jobs.length) return;
      const j = jobs[q++]; w.cur = j;
      w.postMessage({ type: 'job', jid: q - 1, grid, em: j.em, set, r0: j.r0, r1: j.r1 });
    };
    P.forEach(w => {
      if (w.ver !== tiles) { w.postMessage({ type: 'terrain', tiles: tilePayload() }); w.ver = tiles; }
      w.onmessage = e => { if (my !== runId) return; store(w.cur, e.data.out, e.data.los); feed(w); };
      w.onerror = err => { if (failed) return; failed = true; err.preventDefault && err.preventDefault(); P.forEach(x => x.terminate()); pool = []; running = false; runMain(); };
      feed(w);
    });
    var runMain = () => { console.warn('Workers unavailable, computing on main thread'); running = true; done = 0; mainLoop(0); };
  } else mainLoop(0);
  function mainLoop(i) {
    if (my !== runId) return;
    const end = Math.min(jobs.length, i + 2);
    for (let k = i; k < end; k++) { const j = jobs[k]; const r = E.computeRows(S.terrain, grid, j.em, set, j.r0, j.r1); store(j, r.out, r.los); }
    if (end < jobs.length) setTimeout(() => mainLoop(end), 0);
  }
}
function coverageKm2(field, thr) {
  const g = S.res.grid, cell = (g.dLat * 111320) * (g.dLon * 111320 * Math.cos((g.north + g.south) / 2 * D2R)) / 1e6;
  let n = 0; for (let k = 0; k < field.length; k++) if (field[k] >= thr) n++;
  return n * cell;
}
function buildComposite() {
  const r = S.res; if (!r) return;
  const n = r.grid.nx * r.grid.ny;
  const field = new Float32Array(n).fill(NaN), cover = new Float32Array(n).fill(NaN), los = new Uint8Array(n), idx = new Int16Array(n).fill(-1), margin = new Float32Array(n).fill(NaN);
  r.ems = r.ems.filter(e => r.layers[e.id]);
  r.ems.forEach((em, ei) => {
    const L = r.layers[em.id];
    if (!isJammer(em)) for (let k = 0; k < n; k++) { const m = L.field[k] - em.rxSens; if (m === m && !(margin[k] >= m)) margin[k] = m; } // link status: friendly emitters only
    for (let k = 0; k < n; k++) {
      const v = L.field[k];
      if (!(v === v)) continue;
      cover[k] = 0; if (L.los[k]) los[k] = 1;
      if (v >= em.rxSens && !(field[k] >= v)) { field[k] = v; idx[k] = ei; }
    }
  });
  r.comp = { field, cover, los, idx, margin };
  catCache = null;
  r.ver = (r.ver || 0) + 0.001; ovCache = null; contourCache = null;
}
function refreshLayers() {
  const sel = $('layerSel'), cur = S.disp.layer;
  const srcEms = S.res ? S.res.ems : S.sig ? S.sig.ems : [];
  sel.innerHTML = '<option value="composite">All emitters, best signal</option>' + (srcEms.length ? srcEms.map(e => '<option value="' + e.id + '">' + E.xmlEsc(e.name) + '</option>').join('') : '');
  if (cur === 'composite' || (S.res && S.res.layers[cur]) || (S.sig && S.sig.layers[cur])) sel.value = cur; else { sel.value = 'composite'; S.disp.layer = 'composite'; }
  const jams = S.res ? S.res.ems.filter(isJammer) : [], fr = S.res ? S.res.ems.filter(e => !isJammer(e)) : [];
  $('jamSel').innerHTML = '<option value="all">All jammers combined</option>' + jams.map(e => '<option value="' + e.id + '">' + E.xmlEsc(e.name) + '</option>').join('');
  $('wantSel').innerHTML = '<option value="best">Best friendly signal (all links)</option>' + fr.map(e => '<option value="' + e.id + '">' + E.xmlEsc(e.name) + '</option>').join('');
  if (![...$('jamSel').options].some(o => o.value === S.disp.jammer)) S.disp.jammer = 'all';
  if (![...$('wantSel').options].some(o => o.value === S.disp.wanted)) S.disp.wanted = 'best';
  $('jamSel').value = S.disp.jammer; $('wantSel').value = S.disp.wanted;
  ovCache = null; contourCache = null; catCache = null;
}
function fitScale() {
  const lay = curLayer(); if (!lay) return;
  const vals = []; const f = lay.raw;
  for (let k = 0; k < f.length; k += 7) if (f[k] === f[k] && f[k] >= lay.thr) vals.push(f[k]);
  if (!vals.length) return;
  vals.sort((a, b) => a - b);
  S.disp.vmin = Math.floor(lay.thr / 5) * 5; S.disp.vmax = Math.ceil(vals[Math.floor(vals.length * 0.97)] / 5) * 5;
  if (S.disp.vmax - S.disp.vmin < 20) S.disp.vmax = S.disp.vmin + 20;
  $('vmin').value = S.disp.vmin; $('vmax').value = S.disp.vmax;
  ovCache = null; contourCache = null; draw();
}

/* ------------------------------------------------------------------ path profile */
function profEndpoints() {
  const P = S.profile; if (!P) return null;
  const a = S.emitters.find(e => e.id === P.from && e.lat != null); if (!a) return null;
  if (P.to) { const b = S.emitters.find(e => e.id === P.to && e.lat != null); return b && b !== a ? { a, b, lat: b.lat, lon: b.lon } : null; }
  return { a, b: null, lat: P.lat, lon: P.lon };
}
function setProfilePair(from, to) { S.profile = { from, to }; updateProfile(); }
function runProfile(lat, lon) { const em = pickProfileEm(); if (!em) return; S.profile = { from: em.id, lat, lon }; updateProfile(); }
function onPlaced(em) {
  applyPlaceAgl(em);
  const prev = S.lastPlacedId && S.emitters.find(e => e.id === S.lastPlacedId && e.lat != null && e.id !== em.id);
  S.lastPlacedId = em.id;
  if (prev) setProfilePair(prev.id, em.id); else scheduleProfile();
}
let profRaf = 0;
function scheduleProfile() { if (!profRaf) profRaf = requestAnimationFrame(() => { profRaf = 0; updateProfile(); }); }
function profSelects() {
  const placed = S.emitters.filter(e => e.lat != null), P = S.profile || {};
  const opt = (e, v) => '<option value="' + e.id + '"' + (e.id === v ? ' selected' : '') + '>' + E.xmlEsc(e.name) + '</option>';
  $('profFrom').innerHTML = placed.length ? placed.map(e => opt(e, P.from)).join('') : '<option value="">No emitters placed</option>';
  const tos = placed.filter(e => e.id !== P.from);
  $('profTo').innerHTML = (P.from && !P.to && P.lat != null ? '<option value="pt" selected>Map point ' + E.toMGRS(P.lat, P.lon, 4) + '</option>' : '') +
    (tos.length ? tos.map(e => opt(e, P.to)).join('') : '<option value="">Place another emitter</option>');
  $('profFrom').disabled = !placed.length; $('profTo').disabled = !tos.length && !(P.lat != null); $('profSwap').disabled = !P.to;
}
function updateProfile() {
  if (!profEndpoints() && !(S.profile && S.profile.lat != null)) { // default to the last two placed emitters
    const pl = S.emitters.filter(e => e.lat != null);
    if (pl.length >= 2) S.profile = { from: pl[pl.length - 2].id, to: pl[pl.length - 1].id };
  }
  profSelects();
  const ep = profEndpoints();
  const empty = $('profEmpty');
  if (!ep) {
    if (S.profile) S.profile.data = null;
    const n = S.emitters.filter(e => e.lat != null).length;
    empty.style.display = 'flex';
    empty.innerHTML = n === 0 ? 'Place an emitter, then place another. The path from the last emitter you placed to the new one shows here.'
      : n === 1 ? 'Place another emitter to see the path from ' + E.xmlEsc(S.emitters.find(e => e.lat != null).name) + ' to it. Or use Path profile on the map to check any point.'
      : 'Pick two emitters above, or use Path profile on the map to check any point.';
    $('profStats').innerHTML = ''; const c = $('profCanvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
    draw(); return;
  }
  empty.style.display = 'none';
  const { a, b, lat, lon } = ep;
  const rxH = b ? b.txHeight : a.rxHeight, rxG = b ? b.txGain : a.rxGain, rxL = b ? b.txLoss : a.rxLoss, sens = b ? b.rxSens : a.rxSens;
  const set = settings(); set.maxSamples = 1500; set.stepM = Math.min(set.stepM, 30);
  const pf = isSensor(a) && b && !isSensor(b) ? b.freqMHz : a.freqMHz;
  const p = E.pathLoss(S.terrain, a.lat, a.lon, lat, lon, a.txHeight, rxH, pf, set, null, true, pairRefs(a, b ? b.altRef : a.rxAltRef));
  const brg = E.bearing(a.lat, a.lon, lat, lon);
  const rx = E.rxLevel(Object.assign({}, a, { rxGain: rxG, rxLoss: rxL }), p.total, brg), margin = rx - sens;
  const pr = p.profile; let minClr = Infinity;
  for (let i = 1; i < pr.n - 1; i++) {
    const d1 = pr.dist[i], d2 = p.d - d1, los = pr.h0 + (pr.h1 - pr.h0) * d1 / p.d;
    const r = Math.sqrt(pr.lam * d1 * d2 / p.d); minClr = Math.min(minClr, (los - pr.bulged[i]) / r);
  }
  S.profile.data = { p, em: a, toName: b ? b.name : 'Receiver', rx, margin, brg, minClr };
  const row = (k, v, st) => '<div><span>' + k + '</span><b' + (st ? ' style="' + st + '"' : '') + '>' + v + '</b></div>';
  const offF = b && Math.abs(a.freqMHz - b.freqMHz) > 0.0005 && !(isJammer(a) && jamCovers(a, b)) && !isSensor(a) && !isSensor(b);
  $('profStats').innerHTML =
    (p.txBelow || p.rxBelow ? '<p class="hint" style="color:var(--red);margin:0 0 6px">' + E.xmlEsc(p.txBelow ? a.name : (b ? b.name : 'The receiver')) + '\'s MSL altitude is below the ground there, so it is placed on the ground for this path.</p>' : '') +
    (offF ? '<p class="hint" style="color:var(--amber);margin:0 0 6px">Different frequencies (' + fmt(a.freqMHz, 2) + ' and ' + fmt(b.freqMHz, 2) + ' MHz), so these two can\'t talk directly. Shown for terrain only.</p>' : '') +
    row('Distance', fmt(p.d / 1000, 2) + ' km') + row('Bearing', fmt(brg, 0) + '° true') +
    row('Path', p.los ? 'Line of sight' : 'Obstructed', p.los ? 'color:var(--teal)' : 'color:var(--red)') +
    row('Fresnel clearance', fmt(Math.max(-999, minClr * 100), 0) + '%') +
    row('Heights above ground', fmt(p.aglTx, 0) + ' m to ' + fmt(p.aglRx, 0) + ' m') +
    row('Free-space loss', fmt(p.fspl) + ' dB') + row('Terrain loss', fmt(p.diff) + ' dB') + (p.clutter ? row('Clutter loss', fmt(p.clutter) + ' dB') : '') +
    row('Total path loss', fmt(p.total) + ' dB') + levelRows();
  function levelRows() {
    const tx = isSensor(a) ? (b && !isSensor(b) ? b : null) : a;
    if (!tx) return '<p class="hint" style="margin:6px 0 0">Sensors do not transmit, so this shows terrain and line of sight only. Pick a transmitter at either end to see what the sensor would hear.</p>';
    if (isSensor(a)) { // sensor listening to emitter b: path loss is the same in both directions
      const lvl = E.rxLevel(Object.assign({}, b, { rxGain: a.txGain, rxLoss: a.txLoss }), p.total, E.bearing(b.lat, b.lon, a.lat, a.lon)), m = lvl - a.rxSens;
      return row('Level at ' + E.xmlEsc(a.name), fmt(lvl) + ' dBm') + row('Sensor sensitivity', fmt(a.rxSens, 0) + ' dBm') +
        row(m >= S.disp.dfMargin ? 'LOB possible' : 'No LOB', (m >= 0 ? '+' : '') + fmt(m) + ' dB', m >= S.disp.dfMargin ? 'color:var(--teal)' : 'color:var(--red)');
    }
    const sensEnd = b && isSensor(b);
    return row('EIRP toward ' + (b ? 'it' : 'point'), fmt(E.eirpDbm(a) - E.patternLossDb(a, brg)) + ' dBm') +
      row((sensEnd ? 'Level at sensor ' : isJammer(a) ? 'Jammer level' : 'Received level') + (b && !sensEnd ? ' at ' + E.xmlEsc(b.name) : ''), fmt(rx) + ' dBm') + row(sensEnd ? 'Sensor sensitivity' : 'Receiver threshold', fmt(sens, 0) + ' dBm') +
      row(sensEnd ? (margin >= S.disp.dfMargin ? 'LOB possible' : 'No LOB') : isJammer(a) ? 'Over sensitivity' : 'Link margin', (margin >= 0 ? '+' : '') + fmt(margin) + ' dB', sensEnd ? (margin >= S.disp.dfMargin ? 'color:var(--teal)' : 'color:var(--red)') : (margin >= 0) !== isJammer(a) ? 'color:var(--teal)' : 'color:var(--red)') +
      (b ? '<p class="hint" style="margin:6px 0 0">Uses ' + E.xmlEsc(b.name) + '\'s antenna height, gain and sensitivity at the far end.</p>' : '');
  }
  drawProfile();
  draw();
}
function drawProfile() {
  const c = $('profCanvas'), r = c.getBoundingClientRect(); if (!S.profile || !S.profile.data || r.width < 10) return;
  c.width = r.width * DPR; c.height = r.height * DPR;
  const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const w = r.width, h = r.height, { p, em } = S.profile.data, pr = p.profile;
  const font = getComputedStyle(document.body).fontFamily;
  const padL = 54, padR = 16, padT = 18, padB = 30;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pr.n; i++) { lo = Math.min(lo, pr.bulged[i]); hi = Math.max(hi, pr.bulged[i]); }
  hi = Math.max(hi, pr.h0, pr.h1); const rng = Math.max(40, hi - lo);
  lo -= rng * 0.12; hi += rng * 0.3;
  const X = d => padL + d / p.d * (w - padL - padR), Y = z => padT + (hi - z) / (hi - lo) * (h - padT - padB);
  g.font = '11px ' + font; g.fillStyle = '#95A2B0'; g.strokeStyle = 'rgba(255,255,255,.07)';
  for (let k = 0; k <= 4; k++) { const z = lo + (hi - lo) * k / 4; g.beginPath(); g.moveTo(padL, Y(z)); g.lineTo(w - padR, Y(z)); g.stroke(); g.fillText(Math.round(z) + ' m', 6, Y(z) + 4); }
  for (let k = 0; k <= 5; k++) { const d = p.d * k / 5; g.textAlign = k === 0 ? 'left' : k === 5 ? 'right' : 'center'; g.fillText(fmt(d / 1000, 1) + ' km', X(d), h - 10); } g.textAlign = 'left';
  g.save(); g.beginPath(); g.rect(padL, padT, w - padL - padR, h - padT - padB); g.clip();
  // Fresnel zone
  g.beginPath();
  for (let i = 0; i < pr.n; i++) { const d1 = pr.dist[i], los = pr.h0 + (pr.h1 - pr.h0) * d1 / p.d, rr = Math.sqrt(pr.lam * d1 * (p.d - d1) / p.d); i ? g.lineTo(X(d1), Y(los + rr)) : g.moveTo(X(d1), Y(los + rr)); }
  for (let i = pr.n - 1; i >= 0; i--) { const d1 = pr.dist[i], los = pr.h0 + (pr.h1 - pr.h0) * d1 / p.d, rr = Math.sqrt(pr.lam * d1 * (p.d - d1) / p.d); g.lineTo(X(d1), Y(los - rr)); }
  g.closePath(); g.fillStyle = 'rgba(227,169,59,.14)'; g.fill(); g.strokeStyle = 'rgba(227,169,59,.5)'; g.lineWidth = 1; g.stroke();
  // terrain
  const grd = g.createLinearGradient(0, padT, 0, h - padB); grd.addColorStop(0, '#8C8676'); grd.addColorStop(1, '#3C4440');
  g.beginPath(); g.moveTo(X(0), h - padB);
  for (let i = 0; i < pr.n; i++) g.lineTo(X(pr.dist[i]), Y(pr.bulged[i]));
  g.lineTo(X(p.d), h - padB); g.closePath(); g.fillStyle = grd; g.fill();
  g.strokeStyle = '#C9C2AE'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < pr.n; i++) i ? g.lineTo(X(pr.dist[i]), Y(pr.bulged[i])) : g.moveTo(X(0), Y(pr.bulged[0])); g.stroke();
  // ray
  g.strokeStyle = p.los ? '#4FC3A1' : '#E5664B'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(pr.h0)); g.lineTo(X(p.d), Y(pr.h1)); g.stroke();
  // antennas
  for (const [d, z0, z1, lbl] of [[0, pr.bulged[0], pr.h0, em.name], [p.d, pr.bulged[pr.n - 1], pr.h1, S.profile.data.toName]]) {
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(d), Y(z0)); g.lineTo(X(d), Y(z1)); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(d), Y(z1), 3.5, 0, 7); g.fill();
    g.font = '600 12px ' + font; g.textAlign = d ? 'right' : 'left'; g.fillText(lbl, X(d) + (d ? -6 : 6), Y(z1) - 6); g.textAlign = 'left';
  }
  if (!p.los && pr.obstruction > 0) { const i = pr.obstruction; g.fillStyle = '#E5664B'; g.beginPath(); g.arc(X(pr.dist[i]), Y(pr.bulged[i]), 4.5, 0, 7); g.fill(); }
  g.restore();
}
$('profToggle').onclick = () => {
  const c = $('profile').classList.toggle('collapsed'); $('profToggle').setAttribute('aria-expanded', String(!c));
  resize(); drawProfile(); draw3d();
};
if (window.ResizeObserver) new ResizeObserver(() => { resize(); drawProfile(); draw3d(); }).observe($('mapWrap'));
$('profFrom').onchange = () => { const f = $('profFrom').value, P = S.profile || {}; let t = P.to; if (t === f) t = P.from; if (!t || t === f) t = (S.emitters.find(e => e.lat != null && e.id !== f) || {}).id; if (t) setProfilePair(f, t); else { S.profile = { from: f }; updateProfile(); } };
$('profTo').onchange = () => { const t = $('profTo').value; if (t && t !== 'pt') setProfilePair($('profFrom').value, t); };
$('profSwap').onclick = () => { const P = S.profile; if (P && P.to) setProfilePair(P.to, P.from); };

/* ------------------------------------------------------------------ export: KMZ */
function canvasPng(c) { return new Promise(r => c.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/png')); }
function emitterIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
  for (const s of [-1, 1]) for (const rr of [20, 28]) { g.beginPath(); g.arc(32, 32, rr, (s < 0 ? Math.PI : 0) - 0.55, (s < 0 ? Math.PI : 0) + 0.55); g.stroke(); }
  g.fillStyle = '#E3A93B'; g.lineWidth = 3.5; g.beginPath(); g.arc(32, 32, 12, 0, 7); g.fill(); g.stroke();
  return c;
}
function legendPng(spec) {
  const items = spec.kind === 'server' ? S.res.ems : null;
  const w = 320, bodyH = spec.kind === 'cats' ? spec.items.length * 22 + 6 : spec.kind === 'server' ? items.length * 20 + 6 : spec.kind === 'los' ? 30 : 74;
  const h = 64 + bodyH, sc = 2;
  const c = document.createElement('canvas'); c.width = w * sc; c.height = h * sc;
  const g = c.getContext('2d'); g.scale(sc, sc);
  const font = getComputedStyle(document.body).fontFamily, cl = clsInfo();
  g.fillStyle = 'rgba(33,43,54,.94)'; roundRect(g, 0, 0, w, h, 8); g.fill();
  g.fillStyle = cl.bg; roundRect(g, 0, 0, w, 18, [8, 8, 0, 0]); g.fill();
  g.fillStyle = cl.fg; g.font = '600 10.5px ' + font; g.textAlign = 'center'; g.fillText(cl.text, w / 2, 13); g.textAlign = 'left';
  g.fillStyle = '#E6EBF0'; g.font = '600 13px ' + font; g.fillText(spec.title, 12, 38);
  g.save(); g.translate(12, 46); drawLegendBody(g, spec, w - 24, items); g.restore();
  return c;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function emitterHtml(em) {
  const r = (a, b) => '<tr><td style="color:#555;padding-right:10px">' + a + '</td><td><b>' + b + '</b></td></tr>';
  if (isSensor(em)) return '<table style="font-family:sans-serif;font-size:12px">' + r('Role', 'DF / intercept sensor') + r('Location', E.toMGRS(em.lat, em.lon, 5)) + r('Search band', fmt(em.dfLoMHz, 1) + ' to ' + fmt(em.dfHiMHz, 1) + ' MHz') + r('Bearing accuracy', '±' + fmt(em.dfAccDeg, 1) + '° RMS') + r('Sensitivity', fmt(em.rxSens, 0) + ' dBm') + r('Antenna', fmt(em.txGain) + ' dBi, ' + htTxt(em)) + r('Intercept range', fmt(em.radiusKm, 0) + ' km') + '</table>';
  return '<table style="font-family:sans-serif;font-size:12px">' +
    r('Location', E.toMGRS(em.lat, em.lon, 5)) + r('Frequency', fmt(em.freqMHz, 3) + ' MHz') + r('Power', fmt(em.powerW, 1) + ' W (' + fmt(10 * Math.log10(em.powerW * 1000)) + ' dBm)') +
    r('Antenna', (em.antType === 'dir' ? 'Directional, ' + fmt(em.az, 0) + '° az, ' + fmt(em.bw, 0) + '° beam' : 'Omnidirectional') + ', ' + fmt(em.txGain) + ' dBi') +
    r('Antenna height', htTxt(em)) + r('EIRP', fmt(E.eirpDbm(em)) + ' dBm') +
    r('Receiver', rxHtTxt(em) + ', ' + fmt(em.rxGain) + ' dBi, threshold ' + fmt(em.rxSens, 0) + ' dBm') + r('Analysis radius', fmt(em.radiusKm, 0) + ' km') + '</table>';
}
function modelText(set) {
  const m = { deygout: 'Free-space loss plus terrain diffraction (Deygout, 3 edges, ITU-R P.526 knife-edge)', bullington: 'Free-space loss plus terrain diffraction (Bullington, ITU-R P.526 knife-edge)', fspl: 'Free-space loss only' }[set.model];
  return m + '; k = ' + fmt(set.kFactor, 2) + (set.clutterDbPerKm ? '; clutter ' + set.clutterDbPerKm + ' dB/km' : '');
}
function terrainText() {
  if (S.terrain.empty) return 'No terrain loaded (flat earth)';
  const kinds = [...new Set(S.terrain.list.map(t => t.kind))].join(' + ');
  return kinds + ', ' + S.terrain.list.length + ' tile' + (S.terrain.list.length > 1 ? 's' : '');
}
async function exportKMZ() {
  const sigM = S.disp.mode === 'sig', dfM = S.disp.mode === 'df';
  const X = sigM ? S.sig : dfM ? S.df : null;
  const hasLob = (S.disp.lobs && (computeLOBs().length > 0 || !!reportedResult())) || (S.disp.mesh && computeMesh().length > 0);
  if (!S.res && !X && !hasLob) { toast(sigM ? 'Compute the signature first' : dfM ? 'Compute DF coverage first' : 'Compute coverage first'); return; }
  if (sigM ? S.sigStale : dfM ? S.dfStale : S.resStale) toast('Note: inputs changed since the last run; exporting the last computed results', 4000);
  const r = S.res, base = r || X, files = [], overlays = [];
  let g = base ? base.grid : null;
  const title = $('title').value.trim() || 'Coverage', cl = clsInfo(), when = dtg();
  const catM = isCatMode(S.disp.mode) ? S.disp.mode : null;
  const mode = (S.disp.mode === 'server' || catM) ? 'signal' : S.disp.mode;
  const addLayer = async (lay, name, file, visible, m) => {
    g = lay.grid || base.grid;
    if (isCatMode(m)) {
      const c = overlayCanvas(lay, 3600, m), cg = c.getContext('2d');
      const vp = { x: lo => (lo - g.west) / (g.east - g.west) * c.width, y: la => (g.north - la) / (g.north - g.south) * c.height };
      drawContours(cg, vp, { sets: catLevels(m).map(l => ({ major: l.major, segs: E.isoSegments(lay.contourField, g.nx, g.ny, l.v) })) }, g, c.width / g.nx / 2.2);
      files.push({ name: 'files/' + file, data: await canvasPng(c) });
      overlays.push({ name, href: 'files/' + file, north: g.north, south: g.south, east: g.east, west: g.west, visible, drawOrder: 3 });
      return;
    }
    lay = withSmooth(lay, S.disp.smooth);
    const c = overlayCanvas(lay, 3600, m);
    const cg = c.getContext('2d');
    if ((m || mode) === 'signal' && S.disp.contour) {
      const vp = { x: lo => (lo - g.west) / (g.east - g.west) * c.width, y: la => (g.north - la) / (g.north - g.south) * c.height };
      const sets = contourLevels(lay).map(l => ({ major: l.major, segs: E.isoSegments(lay.contourField, g.nx, g.ny, l.v) }));
      drawContours(cg, vp, { sets }, g, c.width / g.nx / 2.2);
    }
    files.push({ name: 'files/' + file, data: await canvasPng(c) });
    overlays.push({ name, href: 'files/' + file, north: g.north, south: g.south, east: g.east, west: g.west, visible, drawOrder: visible ? 2 : 1 });
  };
  toast('Building KMZ…', 10000);
  const comp = r ? { grid: r.grid, field: r.comp.field, los: r.comp.los, cover: r.comp.cover, idx: r.comp.idx, thr: Math.min(...r.ems.map(e => e.rxSens)) } : null;
  const catL = catM ? catLayer(catM) : null;
  if (catM && !catL && !hasLob) { toast('Nothing to export for this view yet. For jamming, mark an emitter as Jammer and compute coverage.', 6000); return; }
  if (catL) {
    await addLayer(catL, catSpec(catM, catL).title, catM === 'link' ? 'link_status.png' : catM === 'sig' ? 'signature.png' : catM === 'df' ? 'df_coverage.png' : 'jamming_effect.png', true, catM);
    if (catM === 'sig' && !catL.list.length) { }
    if (catM === 'link') for (const em of r.ems.filter(e => !isJammer(e))) {
      const L = r.layers[em.id];
      const lay = { grid: r.grid, kind: 'link', name: em.name, rawField: marginOf(L), field: sm(marginOf(L), S.disp.smooth), contourField: sm(marginOf(L), Math.max(2, S.disp.smooth)) };
      await addLayer(lay, 'Link status, ' + em.name, 'link_' + safeName(em.name) + '_' + em.id + '.png', false, 'link');
    }
  }
  if (catM === 'sig' && S.sig.ems.length > 1) for (const em of S.sig.ems) {
    const F0 = S.sig.layers[em.id].field, F = new Float32Array(F0.length);
    for (let k = 0; k < F.length; k++) F[k] = F0[k] + S.disp.sigGain - S.disp.sigSens;
    await addLayer({ grid: S.sig.grid, kind: 'sig', name: em.name, rawField: F, field: sm(F, S.disp.smooth, S.sig.grid), contourField: sm(F, Math.max(2, S.disp.smooth), S.sig.grid) },
      'Signature, ' + em.name, 'signature_' + safeName(em.name) + '_' + em.id + '.png', false, 'sig');
  }
  if (r) {
  await addLayer(comp, 'All emitters, best signal', 'coverage_all.png', !catM, mode);
  if (r.ems.length > 1) await addLayer(comp, 'Strongest emitter at each point', 'best_emitter.png', false, 'server');
  for (const em of r.ems) {
    const L = r.layers[em.id];
    await addLayer({ grid: r.grid, field: L.field, los: L.los, cover: L.field, thr: em.rxSens, em }, em.name, 'coverage_' + safeName(em.name) + '_' + em.id + '.png', false, mode);
  }
  if (mode === 'signal') await addLayer(comp, 'Line of sight (any emitter)', 'line_of_sight.png', false, 'los');
  }
  const spec = catL ? catSpec(catM, catL) : mode === 'los' ? { title: 'Line of sight', kind: 'los' } : comp ? { title: 'Received signal (dBm)', kind: 'signal', thr: comp.thr } : null;
  const emList0 = (dfM && S.df ? S.df.ems.concat(r ? r.ems : []) : r ? r.ems : X ? X.ems : []).slice();
  for (const e of S.emitters) if ((isSensor(e) || isEny(e)) && e.enabled && e.lat != null && !emList0.some(x => x.id === e.id)) emList0.push(e);
  const emList = emList0.map(e => S.emitters.find(x => x.id === e.id) || e).filter(e => e.lat != null);
  if (spec) files.push({ name: 'files/legend.png', data: await canvasPng(legendPng(spec)) });
  files.push({ name: 'files/emitter.png', data: await canvasPng(emitterIcon()) });
  const desc = '<div style="font-family:sans-serif"><div style="background:' + cl.bg + ';color:' + cl.fg + ';text-align:center;font-weight:bold;padding:2px">' + E.xmlEsc(cl.text) + '</div>' +
    '<h3>' + E.xmlEsc(title) + '</h3><p>' + E.xmlEsc($('unit').value) + '<br>' + (base ? 'Computed ' + dtg((X || base).when) : 'Exported ' + dtg()) + '</p>' +
    '<p><b>Model:</b> ' + E.xmlEsc(modelText(base ? (X || base).set : settings())) + '<br><b>Terrain:</b> ' + E.xmlEsc(terrainText()) + (base ? '<br><b>Grid:</b> ' + Math.round((X || base).grid.resM) + ' m' : '') + '</p>' +
    (dfM ? '<p><b>Assumed ENY emitter:</b> ' + S.disp.dfPower + ' W, ' + S.disp.dfGain + ' dBi, ' + S.disp.dfHeight + ' m antenna. 1 LOB = LOB, 2 intersecting LOBs = cut, 3+ = fix; LOBs must cross at ' + S.disp.dfAngle + '° or more.</p>' : '') +
    (sigM ? '<p><b>Assumed enemy receiver:</b> ' + S.disp.sigSens + ' dBm sensitivity, ' + S.disp.sigHeight + ' m antenna, ' + S.disp.sigGain + ' dBi gain</p>' : '') +
    '<p style="color:#666">Predicted coverage is a planning estimate. It does not account for buildings, vegetation detail, interference, or atmospheric effects beyond the k-factor.</p></div>';
  const kc = hex => { const n = parseInt(hex.slice(1), 16); return 'ff' + [n & 255, (n >> 8) & 255, (n >> 16) & 255].map(v => v.toString(16).padStart(2, '0')).join(''); };
  const lines = [];
  if (S.disp.lobs) {
    for (const lr of computeLOBs()) {
      for (const l of lr.hits) lines.push({ name: l.s.name + ' LOB ' + Math.round(l.brg) + '° on ' + lr.e.name, color: kc(l.s.color), width: 2.5,
        coords: [[l.s.lat, l.s.lon], E.destination(l.s.lat, l.s.lon, l.brg, Math.min(l.s.radiusKm * 1000, Math.max(l.dist * 1.3, l.dist + 2500)))] });
      if (lr.fix && lr.kind !== 'lob') lines.push({ name: KIND_TXT[lr.kind] + ' ' + lr.e.name + ' ' + fixLabel(lr.fix), polygon: true, color: 'ff4d48e5', fill: '554d48e5', width: 2,
        html: KIND_TXT[lr.kind] + ' on ' + E.xmlEsc(lr.e.name) + '<br>' + fixLabel(lr.fix) + '<br>95% error ellipse ' + fmtKm(2 * lr.fix.a) + ' × ' + fmtKm(2 * lr.fix.b) + '<br>' + lr.hits.length + ' LOBs, best crossing ' + Math.round(lr.fix.crossing) + '°',
        coords: E.ellipsePts(lr.fix.lat0, lr.fix.lon0, lr.fix, 72) });
    }
    const rp = reportedResult();
    if (rp) {
      for (const o of rp.list) lines.push({ name: 'Reported ' + o.s.name + ' ' + o.brg + '°', color: 'ff4ec1f2', width: 2.5, coords: [[o.s.lat, o.s.lon], E.destination(o.s.lat, o.s.lon, o.brg, rp.fix ? E.distM(o.s.lat, o.s.lon, rp.fix.lat, rp.fix.lon) * 1.3 : 15000)] });
      if (rp.fix) lines.push({ name: 'Reported ' + KIND_TXT[rp.kind] + ' ' + fixLabel(rp.fix), polygon: true, color: 'ff4ec1f2', fill: '554ec1f2', width: 2, coords: E.ellipsePts(rp.fix.lat0, rp.fix.lon0, rp.fix, 72),
        html: 'Reported ' + KIND_TXT[rp.kind] + '<br>' + fixLabel(rp.fix) + '<br>95% error ellipse ' + fmtKm(2 * rp.fix.a) + ' × ' + fmtKm(2 * rp.fix.b) });
    }
  }
  if (S.disp.mesh) for (const n of computeMesh()) for (const l of n.links) {
    if (l.far || !(S.disp.meshBroken || l.status === 'up' || l.status === 'reliable')) continue;
    lines.push({ name: n.name + ': ' + l.a.name + ' to ' + l.b.name + ' (' + MESH_ST[l.status].label.toLowerCase() + ')', color: MESH_ST[l.status].k, width: l.status === 'reliable' ? 3.5 : 2.5,
      html: E.xmlEsc(n.name) + '<br>' + E.xmlEsc(l.a.name) + ' to ' + E.xmlEsc(l.b.name) + '<br>' + MESH_ST[l.status].label + (l.margin != null ? ', margin ' + fmtS(Math.round(l.margin)) + ' dB' : '') + (l.reason ? '<br>' + E.xmlEsc(l.reason) : '') + (l.critical ? '<br><b>Critical link</b>' : '') + '<br>' + fmtKm(l.dist),
      coords: [[l.a.lat, l.a.lon], [l.b.lat, l.b.lon]] });
  }
  const kml = E.buildKML({
    title: title + ' (' + cl.text + ')', description: desc, legendHref: spec ? 'files/legend.png' : null, overlays, lines, linesName: S.disp.mesh && computeMesh().length ? (computeLOBs().some(r => r.lobs.length) ? 'Mesh links and lines of bearing' : 'Mesh links') : 'Lines of bearing',
    emitters: emList.map(em => ({ name: em.name, lat: em.lat, lon: em.lon, html: emitterHtml(em) })),
    rings: emList.map(em => ({ name: em.name + ' ' + em.radiusKm + ' km', coords: E.circle(em.lat, em.lon, em.radiusKm * 1000, 120) }))
  });
  files.unshift({ name: 'doc.kml', data: new TextEncoder().encode(kml) });
  download(new Blob([E.zip(files)], { type: 'application/vnd.google-earth.kmz' }), safeName(title) + '_' + when + '.kmz');
  toast('KMZ exported' + (overlays.length ? ' with ' + overlays.length + ' coverage layer' + (overlays.length > 1 ? 's' : '') : '') + (lines.length ? (overlays.length ? ' and ' : ' with ') + lines.length + ' DF line' + (lines.length > 1 ? 's' : '') + ' and ellipses' : ''));
}

/* ------------------------------------------------------------------ export: briefing slide */
async function exportSlide() {
  const SW = 1920, SH = 1080, c = document.createElement('canvas'); c.width = SW; c.height = SH;
  const g = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily, cl = clsInfo();
  g.fillStyle = '#1A222B'; g.fillRect(0, 0, SW, SH);
  // banners
  const bh = 34;
  for (const y of [0, SH - bh]) { g.fillStyle = cl.bg; g.fillRect(0, y, SW, bh); g.fillStyle = cl.fg; g.font = '600 19px ' + font; g.textAlign = 'center'; g.fillText(cl.text, SW / 2, y + 24); }
  g.textAlign = 'left';
  // header
  const title = $('title').value.trim() || 'Coverage estimate';
  g.fillStyle = '#E6EBF0'; g.font = '600 42px ' + font; g.fillText(title, 40, bh + 62);
  g.fillStyle = '#95A2B0'; g.font = '400 22px ' + font; g.fillText($('unit').value, 40, bh + 96);
  g.textAlign = 'right'; g.fillStyle = '#E6EBF0'; g.font = '500 22px ' + font; g.fillText(S.res ? dtg(S.res.when) : dtg(), SW - 40, bh + 62);
  g.fillStyle = '#95A2B0'; g.font = '400 16px ' + font; g.fillText('Ridgeline RF coverage planner', SW - 40, bh + 92); g.textAlign = 'left';
  // map frame
  const mx = 40, my = bh + 124, mw = 1370, mh = SH - bh - my - 30;
  let cLat = S.view.lat, cLon = S.view.lon, wM = W * S.view.mpp, hM = H * S.view.mpp;
  const fg = (isCatMode(S.disp.mode) && catLayer(S.disp.mode) || {}).grid || (S.res && S.res.grid);
  if (fg) { const gr = fg; cLat = (gr.north + gr.south) / 2; cLon = (gr.east + gr.west) / 2; wM = (gr.east - gr.west) * 111320 * Math.cos(cLat * D2R) * 1.04; hM = (gr.north - gr.south) * 111320 * 1.04; }
  const mpp = Math.max(wM / mw, hM / mh);
  const vp = mkVP(mw, mh, cLat, cLon, mpp); vp.export = true;
  if (V3.on) {
    g.save(); g.beginPath(); g.rect(mx, my, mw, mh); g.clip();
    const bgG = g.createRadialGradient(mx + mw / 2, my + mh * 0.35, 50, mx + mw / 2, my + mh / 2, mw * 0.75);
    bgG.addColorStop(0, '#2A3643'); bgG.addColorStop(1, '#161D25'); g.fillStyle = bgG; g.fillRect(mx, my, mw, mh);
    cv3.width = mw; cv3.height = mh;
    const cam = render3d(mw, mh);
    g.drawImage(cv3, mx, my);
    g.translate(mx, my); g.exportMode = true; drawOverlay3d(g, cam, mw, mh, 1.15); g.exportMode = false;
    g.restore();
    cv3.width = 1; draw3d();
  } else {
  const useImg = imageryOn('export');
  if (bmCur().google) toast('Google imagery is not included in exported slides (Google terms). The slide uses shaded relief.', 6000);
  if (useImg) { toast('Loading imagery for the slide…', 8000); await preloadTiles(vp, 1, 500, 12000); }
  const base = renderBase(vp, 1, S.disp.relief, useImg);
  g.save(); g.beginPath(); g.rect(mx, my, mw, mh); g.clip(); g.translate(mx, my);
  const ov = (S.res || S.sig) ? getOverlay() : null;
  drawScene(g, vp, { base, overlay: ov && ov.canvas ? ov : null, scale: 1.15, noProfile: true, scaleBarY: mh - 26, export: true, pr: 1, maxTiles: 500, attrib: true });
  // north arrow
  g.translate(mw - 50, 54);
  g.fillStyle = 'rgba(20,26,33,.65)'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -20); g.lineTo(9, 10); g.lineTo(0, 4); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(0, -20); g.lineTo(-9, 10); g.lineTo(0, 4); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = '600 13px ' + font; g.textAlign = 'center'; g.fillText('N', 0, 25); g.textAlign = 'left';
  g.restore();
  }
  g.strokeStyle = '#394654'; g.lineWidth = 1; g.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
  // right column
  const rx = mx + mw + 34, rw = SW - rx - 40; let y = my;
  const spec = legendSpec();
  g.fillStyle = '#E6EBF0'; g.font = '600 20px ' + font; y = wrapText(g, spec.title, rx, y + 20, rw, 26) - 12;
  g.save(); g.translate(rx, y); g.scale(1.25, 1.25); drawLegendBody(g, spec, rw / 1.25, S.res ? S.res.ems : []); g.restore();
  y += spec.kind === 'cats' ? spec.items.length * 27.5 + 14 + (spec.empty ? 44 : 0) : spec.kind === 'server' ? (S.res ? S.res.ems.length : 0) * 25 + 20 : spec.kind === 'los' ? 46 : 104;
  if (S.disp.contour && spec.kind === 'signal') { g.fillStyle = '#95A2B0'; g.font = '400 15px ' + font; g.fillText('White lines every ' + S.disp.contour + ' dB; bold line is the receiver threshold', rx, y); y += 28; }
  y += 14; g.strokeStyle = '#394654'; g.beginPath(); g.moveTo(rx, y); g.lineTo(rx + rw, y); g.stroke(); y += 34;
  g.fillStyle = '#E6EBF0'; g.font = '600 20px ' + font; g.fillText('Emitters', rx, y); y += 14;
  const rank = e => isEny(e) ? 0 : isSensor(e) ? 1 : 2; // ENY results first: they matter most on a DF slide
  const ems = S.emitters.filter(e => e.enabled && e.lat != null).sort((a, b) => rank(a) - rank(b));
  const meshRes = S.disp.mesh ? computeMesh().filter(n => n.nodes.length > 1).reduce((a, n) => a + 70 + (n.cut.length ? 20 : 0) + (n.connected ? 0 : 20 * n.G.groups.length), 0) : 0;
  const reserve = (isCatMode(S.disp.mode) ? 90 + spec.items.length * 24 : S.res && !S.resStale ? 120 : 30) + meshRes;
  const maxRows = Math.floor((my + mh - 160 - reserve - y) / 62);
  ems.slice(0, maxRows).forEach(em => {
    y += 30;
    g.fillStyle = em.color; g.beginPath(); g.arc(rx + 8, y - 6, 7, 0, 7); g.fill();
    g.fillStyle = '#E6EBF0'; g.font = '600 18px ' + font; g.fillText(em.name, rx + 26, y);
    g.fillStyle = '#95A2B0'; g.font = '400 15px ' + font;
    g.fillText(isSensor(em) ? 'DF sensor, ' + fmt(em.dfLoMHz, 0) + '–' + fmt(em.dfHiMHz, 0) + ' MHz, ±' + fmt(em.dfAccDeg, 1) + '°, ' + fmt(em.rxSens, 0) + ' dBm' : (isEny(em) ? 'ENY, ' : '') + fmt(em.freqMHz, em.freqMHz < 100 ? 2 : 0) + ' MHz, ' + fmt(em.powerW, em.powerW < 10 ? 1 : 0) + ' W, ' + fmt(em.txHeight, 0) + ' m mast, ' + (em.antType === 'dir' ? fmt(em.az, 0) + '° sector' : 'omni'), rx + 26, y + 21);
    const L = S.res && S.res.layers[em.id];
    const lr = isEny(em) ? computeLOBs().find(r => r.e.id === em.id && r.lobs.length) : null;
    if (lr) { g.fillStyle = lr.kind === 'fix' || lr.kind === 'cut' ? '#FF8A8E' : '#95A2B0'; g.fillText(KIND_TXT[lr.kind] + ', ' + lr.hits.length + ' LOB' + (lr.hits.length === 1 ? '' : 's') + (lr.fix && lr.kind !== 'lob' ? ', ' + fixLabel(lr.fix) + ', 95% ' + fmtKm(2 * lr.fix.a) + ' × ' + fmtKm(2 * lr.fix.b) : ''), rx + 26, y + 40); g.fillStyle = '#95A2B0'; } else
    g.fillText((isJammer(em) ? 'Jammer, ' : isSensor(em) ? 'Sensor, ' : isEny(em) && em.eJamBw > 0 ? 'Jams ' + fmt(em.freqMHz - em.eJamBw / 2, 0) + '–' + fmt(em.freqMHz + em.eJamBw / 2, 0) + ' MHz, ' : '') + (em.meshNet && isOurs(em) && !isJammer(em) ? em.meshNet + ', ' : '') + E.toMGRS(em.lat, em.lon, 4) + (L && !S.resStale && !isJammer(em) && !isSensor(em) ? '   covers ' + Math.round(coverageKm2(L.field, L.em.rxSens)).toLocaleString() + ' km²' : ''), rx + 26, y + 40);
    y += 32;
  });
  const cl2 = isCatMode(S.disp.mode) && !(S.disp.mode === 'sig' ? S.sigStale : S.disp.mode === 'df' ? S.dfStale : S.resStale) ? catLayer(S.disp.mode) : null;
  if (cl2) {
    const A = catAreas(cl2); y += 40;
    g.fillStyle = '#E6EBF0'; g.font = '600 18px ' + font; g.fillText('Area by status', rx, y);
    spec.items.forEach(([c]) => { if (!A[c]) return; y += 24; g.fillStyle = 'rgb(' + CATS[c].c.join(',') + ')'; g.fillRect(rx, y - 13, 14, 14); g.fillStyle = '#95A2B0'; g.font = '400 15px ' + font; g.fillText(CATS[c].label + '  ' + Math.round(A[c]).toLocaleString() + ' km²', rx + 24, y); });
  } else if (S.res && !S.resStale) {
    const tot = coverageKm2(S.res.comp.field, -Infinity), all = coverageKm2(S.res.comp.cover, -Infinity);
    y += 44; g.fillStyle = '#E6EBF0'; g.font = '600 18px ' + font;
    g.fillText('Combined coverage ' + Math.round(tot).toLocaleString() + ' km²', rx, y);
    g.fillStyle = '#95A2B0'; g.font = '400 15px ' + font;
    g.fillText(Math.round(100 * tot / Math.max(1, all)) + '% of the ' + Math.round(all).toLocaleString() + ' km² analysed is above receiver threshold', rx, y + 22);
  }
  if (ems.length > maxRows) { y += 26; g.fillStyle = '#95A2B0'; g.font = '400 15px ' + font; g.fillText('+' + (ems.length - maxRows) + ' more (see KMZ)', rx + 26, y); }
  if (S.disp.mesh) for (const n of computeMesh()) {
    if (n.nodes.length < 2) continue;
    y += 40; g.font = '600 18px ' + font; g.fillStyle = '#E6EBF0'; g.fillText('Mesh ' + n.name + ': ', rx, y);
    const w0 = g.measureText('Mesh ' + n.name + ': ').width; g.fillStyle = n.connected ? (n.cut.length ? '#E8C547' : '#3FB58A') : '#FF8A8E';
    g.fillText(n.connected ? 'connected' : 'split into ' + n.G.groups.length + ' groups', rx + w0, y);
    g.font = '400 15px ' + font; g.fillStyle = '#95A2B0';
    y += 22; g.fillText(n.nodes.length + ' nodes, ' + n.up.length + ' of ' + n.links.length + ' links up' + (n.connected ? ', at most ' + n.hops + ' hops' : '') + (n.jammed ? ', ' + n.jammed + ' jammed' : ''), rx, y);
    if (n.cut.length) { y += 20; g.fillText('Single point of failure: ' + n.cut.map(e => e.name).join(', '), rx, y); }
    if (!n.connected) n.G.groups.forEach((gr, k) => { y += 20; g.fillText('Group ' + (k + 1) + ': ' + gr.map(i => n.nodes[i].name).join(', '), rx, y); });
  }
  // method note at bottom of right column
  const set = S.res ? S.res.set : settings();
  let ny = my + mh - 120;
  g.strokeStyle = '#394654'; g.beginPath(); g.moveTo(rx, ny - 18); g.lineTo(rx + rw, ny - 18); g.stroke();
  g.fillStyle = '#95A2B0'; g.font = '400 14px ' + font;
  ny = wrapText(g, 'Method: ' + modelText(set) + '.', rx, ny, rw, 19);
  ny = wrapText(g, 'Terrain: ' + terrainText() + (S.res ? '; ' + Math.round(S.res.grid.resM) + ' m grid' : '') + '.', rx, ny + 4, rw, 19);
  if (S.disp.mode === 'df') wrapText(g, 'Planning estimate only. Assumed ENY emitter ' + S.disp.dfPower + ' W, ' + S.disp.dfHeight + ' m antenna; LOB when ' + S.disp.dfMargin + ' dB over sensor sensitivity; cut or fix needs LOBs crossing at ' + S.disp.dfAngle + '° or more.', rx, ny + 4, rw, 19); else
  if (S.disp.mode === 'sig') wrapText(g, 'Planning estimate only. Assumed enemy receiver: ' + S.disp.sigSens + ' dBm sensitivity, ' + S.disp.sigHeight + ' m antenna, ' + S.disp.sigGain + ' dBi gain.', rx, ny + 4, rw, 19); else
  wrapText(g, S.disp.mode === 'jam' ? 'Planning estimate only. Jamming assumes the jammer is on the friendly frequency; J/S thresholds ' + fmtS(S.disp.jsDisrupt) + ' and ' + fmtS(S.disp.jsDeny) + ' dB.' : 'Planning estimate only. Buildings, vegetation detail and interference are not modeled.', rx, ny + 4, rw, 19);
  try { c.toBlob(b => download(b, safeName(title) + '_' + (S.res ? dtg(S.res.when) : dtg()) + '.png'), 'image/png'); }
  catch (e) { toast('The imagery server does not allow its tiles in exported images. Choose shaded relief as the background and export again.', 9000); return; }
  toast('Briefing slide exported (1920 × 1080)');
}
function wrapText(g, text, x, y, w, lh) {
  const words = text.split(' '); let line = '';
  for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y); y += lh; line = wd; } else line = t; }
  if (line) { g.fillText(line, x, y); y += lh; }
  return y;
}

/* ------------------------------------------------------------------ plan save/load, persistence */
function planJson() {
  return { app: 'ridgeline', version: 1, saved: new Date().toISOString(),
    emitters: S.emitters.filter(e => e.source === 'plan').map(e => { const c = Object.assign({}, e); delete c.trail; delete c._placing; return c; }),
    settings: { model: $('model').value, res: $('res').value, kf: $('kf').value, clutter: $('clutter').value, step: $('step').value },
    display: S.disp, view: S.view, reported: S.reported, export: { title: $('title').value, unit: $('unit').value, cls: $('cls').value, caveat: $('caveat').value } };
}
function applyPlan(p) {
  if (!p || !Array.isArray(p.emitters)) throw new Error('Not a Ridgeline plan file');
  S.emitters = S.emitters.filter(e => e.source !== 'plan');
  for (const e of p.emitters) { const em = Object.assign({}, BASE_EM, e, { id: 'em' + (S.nextId++), source: 'plan' }); S.emitters.push(em); }
  if (p.settings) { for (const k of ['model', 'res', 'kf', 'clutter', 'step']) if (p.settings[k] != null) $(k).value = p.settings[k]; }
  if (p.display) { Object.assign(S.disp, p.display); syncDisplayInputs(); }
  if (p.view) Object.assign(S.view, p.view);
  if (p.reported) S.reported = p.reported;
  if (p.export) { for (const k of ['title', 'unit', 'cls', 'caveat']) if (p.export[k] != null) $(k).value = p.export[k]; applyBanners(); }
  S.selId = null; renderList(); renderEditor(); markStale(); baseDirty = true; draw(); updateEmpty();
}
let persistT = 0;
function persist() { clearTimeout(persistT); persistT = setTimeout(() => { try { localStorage.setItem('ridgeline.plan', JSON.stringify(planJson())); } catch (e) { } }, 400); }
function restore() { try { const s = localStorage.getItem('ridgeline.plan'); if (s) applyPlan(JSON.parse(s)); } catch (e) { } }
function syncDisplayInputs() {
  const d = S.disp;
  $('vmin').value = d.vmin; $('vmax').value = d.vmax; $('contour').value = d.contour; $('bands').value = d.bands; $('smooth').value = d.smooth; if (S._bmUI) S._bmUI(); $('alpha').value = d.alpha; $('relief').value = d.relief;
  $('gridOn').checked = d.grid; $('labelsOn').checked = d.labels;
  $('modeSel').value = d.mode;
  $('linkGood').value = d.linkGood; $('linkPoor').value = d.linkPoor; $('jsDisrupt').value = d.jsDisrupt; $('jsDeny').value = d.jsDeny; $('jamBasis').value = d.jamBasis; $('wantWrap').hidden = d.jamBasis === 'footprint';
  $('emconOpts').hidden = d.mode !== 'sig';
  $('dfOpts').hidden = d.mode !== 'df';
  for (const k of ['dfPower', 'dfGain', 'dfHeight', 'dfMargin', 'dfAngle', 'dfFreq']) $(k).value = d[k];
  $('lobShow').checked = d.lobs; $('lobMissed').checked = d.lobMissed; $('meshShow').checked = d.mesh; $('meshBroken').checked = d.meshBroken; $('meshMin').value = d.meshMin;
  for (const k of ['sigSens', 'sigHeight', 'sigGain', 'sigRadius', 'sigDet']) $(k).value = d[k];
  $('linkOpts').hidden = d.mode !== 'link'; $('jamOpts').hidden = d.mode !== 'jam'; $('layerWrap').hidden = d.mode === 'jam' || d.mode === 'df';
  $('sigOpts').hidden = d.mode !== 'signal';
}

/* ------------------------------------------------------------------ live feed (Ridgeline relay -> Lattice) */
const LIVE = { es: null, url: '', on: false, lastRun: 0, moved: false };
function liveBase() { return $('liveUrl').value.trim().replace(/\/+$/, ''); }
function liveConnect() {
  if (LIVE.es) { liveDisconnect(); return; }
  const url = liveBase(); if (!/^https?:\/\//.test(url)) { toast('Enter the relay address, for example http://localhost:8765'); return; }
  LIVE.url = url; LIVE.q = $('liveKey').value ? '?key=' + encodeURIComponent($('liveKey').value) : '';
  let es;
  try { es = new EventSource(url + '/stream' + LIVE.q); } catch (e) { toast('Could not open the live feed: ' + e.message); return; }
  LIVE.es = es; $('btnLive').textContent = 'Disconnect'; $('liveInfo').textContent = 'Connecting to ' + url + '…';
  es.onopen = () => { LIVE.on = true; $('liveDot').classList.add('on'); $('liveInfo').textContent = 'Connected to ' + url; publishSoon(); };
  es.onerror = () => { LIVE.on = false; $('liveDot').classList.remove('on'); $('liveInfo').textContent = 'Relay not reachable at ' + url + '. Retrying. Check that ridgeline_relay.py is running.'; };
  es.addEventListener('status', e => { try { const s = JSON.parse(e.data); $('liveInfo').textContent = 'Connected to ' + url + '. Source: ' + s.source + (s.detail ? ' (' + s.detail + ')' : ''); } catch (x) { } });
  es.addEventListener('track', e => { try { liveTrack(JSON.parse(e.data)); } catch (x) { console.warn(x); } });
  es.addEventListener('remove', e => { try { const m = JSON.parse(e.data); const em = S.emitters.find(x => x.uid === m.uid && x.source !== 'plan'); if (em) removeEm(em.id); } catch (x) { } });
}
function liveDisconnect() {
  if (LIVE.es) LIVE.es.close(); LIVE.es = null; LIVE.on = false;
  $('liveDot').classList.remove('on'); $('btnLive').textContent = 'Connect'; $('liveInfo').textContent = 'Disconnected';
}
function templateForFreq(f) { if (!f) return 0; if (f < 88) return 0; if (f < 600) return 2; return 3; }
function liveTrack(m) {
  if (m.origin && m.origin === S.clientId) return;
  if (typeof m.lat !== 'number' || typeof m.lon !== 'number') return;
  let em = S.emitters.find(e => e.uid === m.uid && e.source !== 'plan');
  const isNew = !em;
  if (!em) {
    em = newEmitter(templateForFreq(m.freqMHz));
    em.uid = m.uid; em.source = m.source || 'live'; em.trail = [];
    em.name = m.name ? uniqueName(m.name) : em.name;
  }
  if (m.params) for (const k of NUM_FIELDS.concat(['antType', 'color', 'enabled', 'altRef', 'rxAltRef'])) if (m.params[k] != null) em[k] = m.params[k];
  if (m.name && !isNew) em.name = m.name;
  if (m.freqMHz) em.freqMHz = m.freqMHz;
  if (typeof m.altM === 'number' && isFinite(m.altM)) { em.altRef = m.altRef === 'msl' ? 'msl' : 'agl'; em.txHeight = Math.max(m.altRef === 'msl' ? -500 : 0, m.altM); delete em.placeAgl; }
  const moved = em.lat == null || E.distM(em.lat, em.lon, m.lat, m.lon) > 5;
  em.lat = m.lat; em.lon = m.lon; em.lastSeen = Date.now(); em.disposition = m.disposition; em.rssi = m.rssiDbm;
  if (moved) { em.trail = em.trail || []; em.trail.push([m.lat, m.lon]); if (em.trail.length > 80) em.trail.shift(); LIVE.moved = true; }
  liveListSoon(); draw(); updateEmpty(); if (S.profile && (S.profile.from === em.id || S.profile.to === em.id)) scheduleProfile();
}
let liveListT = 0;
function liveListSoon() { if (liveListT) return; liveListT = setTimeout(() => { liveListT = 0; renderList(); const n = S.emitters.filter(e => e.source !== 'plan').length; $('liveCount').textContent = n ? n + ' live' : ''; if (selEm() && selEm().source !== 'plan') { /* keep editor fresh without stealing focus */ if (!$('editor').contains(document.activeElement)) renderEditor(); } }, 500); }
setInterval(() => {
  if (!LIVE.on) return;
  liveListSoon(); draw();
  if ($('autoRun').checked && LIVE.moved && Date.now() - LIVE.lastRun > 15000 && !running) {
    LIVE.moved = false; LIVE.lastRun = Date.now(); runCoverage(true);
  }
}, 2000);
let pubT = 0;
function publishSoon() {
  if (!$('publish').checked || !LIVE.on) return;
  clearTimeout(pubT);
  pubT = setTimeout(() => {
    const items = S.emitters.filter(e => e.source === 'plan' && e.lat != null).map(e => {
      const params = {}; for (const k of NUM_FIELDS.concat(['antType', 'color', 'altRef', 'rxAltRef'])) params[k] = e[k];
      return { uid: 'plan-' + S.clientId + '-' + e.id, name: e.name, lat: e.lat, lon: e.lon, freqMHz: e.freqMHz, params };
    });
    fetch(LIVE.url + '/update' + (LIVE.q || ''), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ origin: S.clientId, source: 'shared plan', items }) })
      .catch(() => toast('Could not share emitters with the relay'));
  }, 800);
}

/*VIEW3D*/

/* ------------------------------------------------------------------ wiring */
function wire() {
  $('tplSel').innerHTML = TEMPLATES.map((t, i) => '<option value="' + i + '">' + t.label + '</option>').join('');
  $('btnAdd').onclick = () => { const em = newEmitter(+$('tplSel').value); em._placing = true; select(em.id); setTool('place'); updateEmpty(); persist(); };
  const fi = $('fileIn'), di = $('dirIn');
  $('btnFiles').onclick = $('btnFiles2').onclick = () => fi.click();
  $('btnFolder').onclick = () => di.click();
  fi.onchange = () => { loadFiles(fi.files); fi.value = ''; };
  di.onchange = () => { loadFiles(di.files); di.value = ''; };
  $('btnDemo').onclick = $('btnDemo2').onclick = loadDemo;
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || e.target === document.documentElement) drop.classList.remove('over'); }));
  document.addEventListener('drop', async e => {
    drop.classList.remove('over');
    const files = [];
    const items = e.dataTransfer.items;
    if (items && items.length && items[0].webkitGetAsEntry) {
      const walk = ent => new Promise(res => {
        if (ent.isFile) ent.file(f => { files.push(f); res(); }, () => res());
        else if (ent.isDirectory) { const rd = ent.createReader(); const all = []; const read = () => rd.readEntries(es => { if (!es.length) Promise.all(all.map(walk)).then(res); else { all.push(...es); read(); } }, () => res()); read(); }
        else res();
      });
      await Promise.all(Array.from(items).map(i => i.webkitGetAsEntry()).filter(Boolean).map(walk));
    } else files.push(...e.dataTransfer.files);
    if (files.some(f => /\.json$/i.test(f.name))) { const f = files.find(f => /\.json$/i.test(f.name)); try { applyPlan(JSON.parse(await f.text())); toast('Plan opened'); } catch (x) { toast(x.message); } return; }
    loadFiles(files);
  });
  $('btnRun').onclick = () => S.disp.mode === 'sig' ? runSignature(false) : S.disp.mode === 'df' ? runDF(false) : runCoverage(false);
  $('btnDF').onclick = () => runDF(false);
  $('lobShow').onchange = () => { S.disp.lobs = $('lobShow').checked; lobCardKey = ''; draw(); persist(); };
  $('lobMissed').onchange = () => { S.disp.lobMissed = $('lobMissed').checked; lobCardKey = ''; draw(); persist(); };
  $('meshShow').onchange = () => { S.disp.mesh = $('meshShow').checked; meshCardKey = ''; draw(); persist(); };
  $('meshBroken').onchange = () => { S.disp.meshBroken = $('meshBroken').checked; meshCardKey = ''; draw(); persist(); };
  $('meshMin').addEventListener('input', () => { const v = parseFloat($('meshMin').value); if (isFinite(v)) { S.disp.meshMin = v; draw(); persist(); } });
  $('meshToggle').onclick = () => { const c = $('meshCard').classList.toggle('collapsed'); $('meshToggle').setAttribute('aria-expanded', String(!c)); };
  $('lobToggle').onclick = () => { const c = $('lobCard').classList.toggle('collapsed'); $('lobToggle').setAttribute('aria-expanded', String(!c)); };
  $('repClear').onclick = () => { S.reported = {}; lobInputsKey = ''; lobCardKey = ''; draw(); persist(); };
  for (const k of ['dfPower', 'dfGain', 'dfMargin', 'dfAngle', 'dfHeight', 'dfFreq']) $(k).addEventListener('input', () => {
    const v = parseFloat($(k).value); if (!isFinite(v)) return;
    S.disp[k] = v; ovCache = null; contourCache = null; persist();
    if ((k === 'dfHeight' || k === 'dfFreq') && S.df) { S.dfStale = S.df.h !== S.disp.dfHeight || S.df.f !== S.disp.dfFreq; catCache = null; $('dfInfo').textContent = S.dfStale ? 'Changed. Compute DF coverage again to use the new ENY frequency or antenna height.' : 'Up to date.'; }
    draw();
  });
  $('btnSig').onclick = () => runSignature(false);
  const sigIn = (id, k, recompute) => $(id).addEventListener('input', () => {
    const v = parseFloat($(id).value); if (!isFinite(v)) return;
    S.disp[k] = v; ovCache = null; contourCache = null; persist();
    if (recompute && S.sig) {
      const changed = S.sig.h !== S.disp.sigHeight || S.sig.R !== S.disp.sigRadius;
      if (changed !== !!S.sigStale) { S.sigStale = changed; catCache = null; }
      $('sigInfo').textContent = changed ? 'Changed. Compute the signature again to use the new antenna height or distance.' : 'Up to date. Enemy antenna ' + S.sig.h + ' m, out to ' + S.sig.R + ' km.';
    }
    draw();
  });
  sigIn('sigSens', 'sigSens'); sigIn('sigGain', 'sigGain'); sigIn('sigDet', 'sigDet'); sigIn('sigHeight', 'sigHeight', 'h'); sigIn('sigRadius', 'sigRadius', 'R');
  $('btnFit').onclick = fitScale;
  $('layerSel').onchange = e => { S.disp.layer = e.target.value; ovCache = null; contourCache = null; draw(); };
  $('modeSel').onchange = () => {
    S.disp.mode = $('modeSel').value; syncDisplayInputs(); ovCache = null; contourCache = null; draw(); persist();
    if (S.disp.mode === 'sig' && !S.sig && S.emitters.some(e => e.enabled && e.lat != null && isOurs(e))) runSignature(false);
    if (S.disp.mode === 'df' && !S.df) { if (S.emitters.some(e => e.enabled && e.lat != null && isSensor(e))) runDF(false); else toast('Add a sensor: pick the DF / intercept team template, or set an emitter\'s Role to Sensor.', 7000); }
    if (V3.on) { V3.meshKey = ''; draw(); }
  };
  const catIn = (id, k) => $(id).addEventListener('input', () => { const v = parseFloat($(id).value); if (isFinite(v)) { S.disp[k] = v; ovCache = null; contourCache = null; draw(); persist(); } });
  catIn('linkGood', 'linkGood'); catIn('linkPoor', 'linkPoor'); catIn('jsDisrupt', 'jsDisrupt'); catIn('jsDeny', 'jsDeny');
  $('jamSel').onchange = () => { S.disp.jammer = $('jamSel').value; ovCache = null; contourCache = null; draw(); persist(); };
  $('jamBasis').onchange = () => { S.disp.jamBasis = $('jamBasis').value; $('wantWrap').hidden = S.disp.jamBasis === 'footprint'; ovCache = null; contourCache = null; draw(); persist(); };
  $('wantSel').onchange = () => { S.disp.wanted = $('wantSel').value; ovCache = null; contourCache = null; draw(); persist(); };
  const dnum = (id, k) => $(id).addEventListener('input', () => { const v = parseFloat($(id).value); if (isFinite(v)) { S.disp[k] = v; ovCache = null; contourCache = null; draw(); persist(); } });
  dnum('vmin', 'vmin'); dnum('vmax', 'vmax'); dnum('contour', 'contour'); dnum('bands', 'bands'); dnum('alpha', 'alpha'); dnum('smooth', 'smooth');
  $('relief').addEventListener('input', () => { S.disp.relief = parseFloat($('relief').value); baseDirty = true; draw(); persist(); });
  $('gridOn').onchange = () => { S.disp.grid = $('gridOn').checked; draw(); persist(); };
  $('labelsOn').onchange = () => { S.disp.labels = $('labelsOn').checked; draw(); persist(); };
  ['model', 'res', 'kf', 'clutter', 'step'].forEach(id => $(id).addEventListener('change', () => { markStale(); persist(); scheduleProfile(); }));
  ['cls', 'caveat'].forEach(id => $(id).addEventListener('input', () => { applyBanners(); persist(); }));
  ['title', 'unit'].forEach(id => $(id).addEventListener('input', persist));
  $('btnKmz').onclick = () => exportKMZ().catch(e => toast('KMZ export failed: ' + e.message, 6000));
  $('btnSlide').onclick = () => exportSlide().catch(e => toast('Slide export failed: ' + e.message, 6000));
  $('btnSavePlan').onclick = () => download(new Blob([JSON.stringify(planJson(), null, 2)], { type: 'application/json' }), safeName($('title').value) + '_plan.json');
  $('btnOpenPlan').onclick = () => $('planIn').click();
  $('planIn').onchange = async () => { const f = $('planIn').files[0]; if (!f) return; try { applyPlan(JSON.parse(await f.text())); toast('Plan opened'); } catch (e) { toast('Could not open plan: ' + e.message); } $('planIn').value = ''; };
  $('btnLive').onclick = liveConnect;
  const bmUI = () => {
    $('basemap').value = S.disp.basemap || 'relief';
    $('bmGoogle').hidden = S.disp.basemap !== 'google'; $('bmCustom').hidden = S.disp.basemap !== 'custom';
    $('customUrl').value = S.disp.customUrl || '';
    $('reliefLabel').textContent = imageryOn('screen') ? 'Terrain shading over imagery' : 'Terrain relief';
    showAttribution();
  };
  const bmChanged = () => { TILES.warned = false; TILES.errors = 0; baseDirty = true; bmUI(); draw(); persist(); if (bmCur().google) ensureGoogleSession(); };
  $('basemap').onchange = () => { S.disp.basemap = $('basemap').value; bmChanged(); };
  $('customUrl').onchange = () => { S.disp.customUrl = $('customUrl').value.trim(); bmChanged(); };
  $('gkey').onchange = () => { TILES.gKey = $('gkey').value.trim(); TILES.gSession = null; bmChanged(); };
  S._bmUI = bmUI;
  document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = () => setView3d(b.dataset.v === '3d'));
  document.querySelectorAll('#bar3d [data-view]').forEach(b => b.onclick = () => { V3.orbit = false; $('btnOrbit').classList.remove('on'); viewPreset(b.dataset.view); });
  $('btnOrbit').onclick = () => { V3.orbit = !V3.orbit; $('btnOrbit').classList.toggle('on', V3.orbit); draw3d(); };
  $('exag').addEventListener('input', () => { V3.exag = parseFloat($('exag').value); $('exagVal').textContent = V3.exag.toFixed(1) + '×'; if (V3.mesh) updateNormals(); draw3d(); });
  $('publish').onchange = publishSoon;
  window.addEventListener('resize', () => { resize(); if (S.profile) drawProfile(); draw3d(); });
}

function setSide(collapsed) {
  document.body.classList.toggle('side-collapsed', collapsed);
  $('sideToggle').setAttribute('aria-expanded', String(!collapsed));
  try { localStorage.setItem('ridgeline.side', collapsed ? '1' : '0'); } catch (e) { }
  if (!collapsed) setTimeout(() => $('sideToggle').focus(), 200); else $('sideOpen').focus();
}
$('sideToggle').onclick = () => setSide(true);
document.querySelector('aside .rail').onclick = () => setSide(false);
try { if (localStorage.getItem('ridgeline.side') === '1') document.body.classList.add('side-collapsed'); } catch (e) { }
wire();
restore();
{ const pl = S.emitters.filter(e => e.lat != null); if (pl.length >= 2) { S.lastPlacedId = pl[pl.length - 1].id; S.profile = { from: pl[pl.length - 2].id, to: pl[pl.length - 1].id }; } else if (pl.length) S.lastPlacedId = pl[0].id; }
setTimeout(updateProfile, 0);
S._bmUI();
applyBanners();
resize();
renderList();
updateEmpty();
if (/^https?:/.test(location.protocol) && location.port) { // served by the relay: connect automatically
  $('liveUrl').value = location.origin; $('secLive').open = true;
  const k = new URLSearchParams(location.search).get('key'); if (k) $('liveKey').value = k;
  liveConnect();
}
window.Ridgeline = { radiusHandle: em => { const r = document.getElementById('map').getBoundingClientRect(), h = radiusHandle(em, curVP()); return [h[0] + r.left, h[1] + r.top]; }, S, V3, setView3d, viewPreset, runCoverage, loadDemo, exportKMZ, exportSlide, newEmitter, fitView, select, renderList, draw, liveTrack };
})();
