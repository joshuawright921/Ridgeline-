/* RF Propagation engine — terrain (DTED/HGT), MGRS, Deygout diffraction, rendering helpers, KMZ writer.
   Runs in browser main thread, Web Workers, and Node (for tests). No dependencies. */
(function (root) {
  'use strict';
  const E = {};
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const RE = 6371008.8;

  /* ------------------------------------------------------------------ terrain */
  function readAscii(u8, off, len) { let s = ''; for (let i = 0; i < len; i++) s += String.fromCharCode(u8[off + i]); return s; }
  function parseDMSH(s) { // DDDMMSSH (UHL) e.g. "1050000W"
    s = s.trim();
    const h = s.slice(-1).toUpperCase();
    const body = s.slice(0, -1);
    const deg = parseInt(body.slice(0, body.length - 4), 10);
    const min = parseInt(body.slice(-4, -2), 10);
    const sec = parseFloat(body.slice(-2));
    let v = deg + min / 60 + sec / 3600;
    if (h === 'S' || h === 'W') v = -v;
    return v;
  }
  function fillVoids(data, nLat, nLon, voidVal) {
    const idx = [];
    for (let c = 0; c < nLon; c++) {
      let last = null;
      for (let r = 0; r < nLat; r++) {
        const k = c * nLat + r;
        if (data[k] === voidVal) { idx.push(k); data[k] = last === null ? 0 : last; }
        else last = data[k];
      }
    }
    return idx;
  }

  E.parseDTED = function (buf, name) {
    const u8 = new Uint8Array(buf);
    let off = -1;
    for (let i = 0; i < Math.min(u8.length - 4, 8000); i++) {
      if (u8[i] === 85 && u8[i + 1] === 72 && u8[i + 2] === 76 && u8[i + 3] === 49) { off = i; break; } // "UHL1"
    }
    if (off < 0) throw new Error((name || 'file') + ': not a DTED file (no UHL header)');
    const lon0 = parseDMSH(readAscii(u8, off + 4, 8));
    const lat0 = parseDMSH(readAscii(u8, off + 12, 8));
    const dLonS = parseInt(readAscii(u8, off + 20, 4), 10) / 10; // arc-seconds
    const dLatS = parseInt(readAscii(u8, off + 24, 4), 10) / 10;
    const nLon = parseInt(readAscii(u8, off + 47, 4), 10);
    const nLat = parseInt(readAscii(u8, off + 51, 4), 10);
    if (!(nLon > 1 && nLat > 1)) throw new Error((name || 'file') + ': bad DTED dimensions');
    const dataOff = off + 80 + 648 + 2700;
    const recLen = 12 + 2 * nLat;
    const data = new Int16Array(nLat * nLon);
    for (let c = 0; c < nLon; c++) {
      const ro = dataOff + c * recLen;
      if (ro + recLen > u8.length) throw new Error((name || 'file') + ': truncated DTED');
      if (u8[ro] !== 0xAA) throw new Error((name || 'file') + ': bad DTED record sentinel at column ' + c);
      const col = (u8[ro + 4] << 8) | u8[ro + 5];
      const base = (col < nLon ? col : c) * nLat;
      let p = ro + 8;
      for (let r = 0; r < nLat; r++, p += 2) {
        const raw = (u8[p] << 8) | u8[p + 1];
        data[base + r] = (raw & 0x8000) ? -(raw & 0x7FFF) : raw; // signed magnitude
      }
    }
    const vi = fillVoids(data, nLat, nLon, -32767);
    const level = dLatS >= 30 ? 0 : dLatS >= 3 ? 1 : 2;
    return { name: name || 'DTED', latS: lat0, lonW: lon0, nLat, nLon, dLat: dLatS / 3600, dLon: dLonS / 3600, data, voids: vi.length, voidIdx: vi.length ? Int32Array.from(vi) : null, kind: 'DTED' + level };
  };

  E.parseHGT = function (buf, name) {
    const m = /([NS])(\d{1,2})([EW])(\d{1,3})/i.exec(name || '');
    if (!m) throw new Error((name || 'file') + ': HGT filename must look like N38W105.hgt');
    const lat0 = (m[1].toUpperCase() === 'S' ? -1 : 1) * parseInt(m[2], 10);
    const lon0 = (m[3].toUpperCase() === 'W' ? -1 : 1) * parseInt(m[4], 10);
    const n = Math.round(Math.sqrt(buf.byteLength / 2));
    if (n * n * 2 !== buf.byteLength) throw new Error(name + ': unexpected HGT size');
    const dv = new DataView(buf);
    const data = new Int16Array(n * n);
    for (let row = 0; row < n; row++) {       // row 0 = north
      const r = n - 1 - row;
      for (let c = 0; c < n; c++) data[c * n + r] = dv.getInt16((row * n + c) * 2, false);
    }
    const vi = fillVoids(data, n, n, -32768);
    return { name, latS: lat0, lonW: lon0, nLat: n, nLon: n, dLat: 1 / (n - 1), dLon: 1 / (n - 1), data, voids: vi.length, voidIdx: vi.length ? Int32Array.from(vi) : null, kind: n > 2000 ? 'SRTM 1"' : 'SRTM 3"' };
  };

  E.parseTerrainFile = function (buf, name) {
    if (/\.hgt$/i.test(name)) return E.parseHGT(buf, name);
    return E.parseDTED(buf, name);
  };

  class Terrain {
    constructor(tiles) { this.tiles = new Map(); this.cells = new Map(); this.list = []; (tiles || []).forEach(t => this.add(t)); }
    key(lat, lon) { return (Math.floor(lat + 1e-9) + 90) * 1000 + (Math.floor(lon + 1e-9) + 180); }
    tileKey(t) { return this.key(t.latS + t.dLat * 0.5, t.lonW + t.dLon * 0.5); }
    /* Every 1-degree cell can hold several tiles (e.g. DTED2 and DTED1). The finest one is used;
       a tile of the same resolution replaces the earlier one. Voids in a finer tile are filled from a coarser one. */
    add(t) {
      const k = this.tileKey(t);
      let arr = (this.cells.get(k) || []).filter(x => Math.abs(x.dLat - t.dLat) > 1e-9);
      arr.push(t); arr.sort((a, b) => a.dLat - b.dLat);
      this.cells.set(k, arr);
      for (let i = 0; i < arr.length - 1; i++) Terrain.fillFromCoarser(arr[i], arr.slice(i + 1));
      this._reindex();
    }
    remove(t) {
      const k = this.tileKey(t);
      const arr = (this.cells.get(k) || []).filter(x => x !== t);
      if (arr.length) this.cells.set(k, arr); else this.cells.delete(k);
      this._reindex();
    }
    _reindex() {
      this.tiles = new Map(); this.list = [];
      for (const [k, arr] of this.cells) { this.tiles.set(k, arr[0]); this.list.push(arr[0]); }
      this._last = null;
    }
    get all() { const out = []; for (const arr of this.cells.values()) out.push(...arr); return out; }
    static sampleTile(t, lat, lon) {
      let r = (lat - t.latS) / t.dLat, c = (lon - t.lonW) / t.dLon;
      r = Math.max(0, Math.min(t.nLat - 1.000001, r)); c = Math.max(0, Math.min(t.nLon - 1.000001, c));
      const r0 = r | 0, c0 = c | 0, fr = r - r0, fc = c - c0, d = t.data, i00 = c0 * t.nLat + r0, i10 = i00 + t.nLat;
      const a = d[i00] + (d[i00 + 1] - d[i00]) * fr, b = d[i10] + (d[i10 + 1] - d[i10]) * fr;
      return a + (b - a) * fc;
    }
    static fillFromCoarser(fine, coarser) {
      if (!fine.voidIdx || !fine.voidIdx.length) return;
      const src = coarser.find(c => !c.voidIdx || c.voidIdx.length < fine.voidIdx.length * 50) || coarser[0];
      if (!src || fine._voidSrc === src) return;
      for (const k of fine.voidIdx) {
        const c = Math.floor(k / fine.nLat), r = k - c * fine.nLat;
        fine.data[k] = Math.round(Terrain.sampleTile(src, fine.latS + r * fine.dLat, fine.lonW + c * fine.dLon));
      }
      fine._voidSrc = src; fine.voidsFilledFrom = src.kind;
    }
    get empty() { return this.list.length === 0; }
    bounds() {
      if (!this.list.length) return null;
      let s = 90, n = -90, w = 180, e = -180;
      for (const t of this.list) {
        s = Math.min(s, t.latS); n = Math.max(n, t.latS + (t.nLat - 1) * t.dLat);
        w = Math.min(w, t.lonW); e = Math.max(e, t.lonW + (t.nLon - 1) * t.dLon);
      }
      return { south: s, north: n, west: w, east: e };
    }
    minSpacingM() {
      let m = Infinity;
      for (const t of this.list) m = Math.min(m, t.dLat * 111320);
      return isFinite(m) ? m : 90;
    }
    has(lat, lon) { return this.tiles.has(this.key(lat, lon)); }
    elev(lat, lon) {
      let t = this._last;
      if (!t || lat < t.latS || lon < t.lonW || lat > t._n || lon > t._e) {
        t = this.tiles.get(this.key(lat, lon));
        if (!t) return 0;
        if (t._n === undefined) { t._n = t.latS + (t.nLat - 1) * t.dLat; t._e = t.lonW + (t.nLon - 1) * t.dLon; }
        this._last = t;
      }
      let r = (lat - t.latS) / t.dLat, c = (lon - t.lonW) / t.dLon;
      const nL = t.nLat;
      if (r < 0) r = 0; else if (r > nL - 1.000001) r = nL - 1.000001;
      if (c < 0) c = 0; else if (c > t.nLon - 1.000001) c = t.nLon - 1.000001;
      const r0 = r | 0, c0 = c | 0, fr = r - r0, fc = c - c0;
      const d = t.data, i00 = c0 * nL + r0, i10 = i00 + nL;
      const a = d[i00] + (d[i00 + 1] - d[i00]) * fr;
      const b = d[i10] + (d[i10 + 1] - d[i10]) * fr;
      return a + (b - a) * fc;
    }
  }
  E.Terrain = Terrain;

  /* Synthetic demo terrain (clearly labelled) — ridges + valleys, deterministic */
  E.makeDemoTile = function (latS, lonW, n) {
    n = n || 1201;
    const data = new Int16Array(n * n);
    function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function vnoise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    for (let c = 0; c < n; c++) for (let r = 0; r < n; r++) {
      const x = c / n * 6, y = r / n * 6;
      let h = 0, amp = 1, f = 1;
      for (let o = 0; o < 5; o++) { const nv = vnoise(x * f + 17, y * f + 31); h += amp * (o < 2 ? nv : 1 - Math.abs(nv * 2 - 1)); amp *= o < 2 ? 0.5 : 0.32; f *= 2.03; }
      const west = 1 - c / n; // mountains rise to the west, like the Front Range
      const elev = 1650 + h * 520 + Math.pow(Math.max(0, west - 0.45), 1.6) * 2600;
      data[c * n + r] = Math.round(elev);
    }
    return { name: 'DEMO (synthetic) ' + latS + ',' + lonW, latS, lonW, nLat: n, nLon: n, dLat: 1 / (n - 1), dLon: 1 / (n - 1), data, voids: 0, kind: 'DEMO' };
  };

  /* ------------------------------------------------------------------ geodesy */
  E.distM = function (lat1, lon1, lat2, lon2) {
    const p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = (lon2 - lon1) * D2R;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * RE * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  E.bearing = function (lat1, lon1, lat2, lon2) {
    const p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
    const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (Math.atan2(y, x) * R2D + 360) % 360;
  };
  E.destination = function (lat, lon, brgDeg, dM) {
    const d = dM / RE, b = brgDeg * D2R, p1 = lat * D2R, l1 = lon * D2R;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [p2 * R2D, ((l2 * R2D + 540) % 360) - 180];
  };

  /* ------------------------------------------------------------------ UTM / MGRS (WGS84) */
  const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), EP2 = E2 / (1 - E2), K0 = 0.9996;
  E.utmZone = function (lat, lon) {
    let z = Math.floor((lon + 180) / 6) + 1;
    if (lon === 180) z = 60;
    if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
    if (lat >= 72 && lat < 84) {
      if (lon >= 0 && lon < 9) z = 31; else if (lon >= 9 && lon < 21) z = 33;
      else if (lon >= 21 && lon < 33) z = 35; else if (lon >= 33 && lon < 42) z = 37;
    }
    return z;
  };
  E.llToUtm = function (lat, lon, forceZone) {
    const zone = forceZone || E.utmZone(lat, lon);
    const lon0 = ((zone - 1) * 6 - 180 + 3) * D2R;
    const phi = lat * D2R, lam = lon * D2R;
    const sin = Math.sin(phi), cos = Math.cos(phi), tan = Math.tan(phi);
    const N = A / Math.sqrt(1 - E2 * sin * sin), T = tan * tan, C = EP2 * cos * cos, Aa = cos * (lam - lon0);
    const e4 = E2 * E2, e6 = e4 * E2;
    const M = A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
      + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
    const easting = K0 * N * (Aa + (1 - T + C) * Aa ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * Aa ** 5 / 120) + 500000;
    let northing = K0 * (M + N * tan * (Aa * Aa / 2 + (5 - T + 9 * C + 4 * C * C) * Aa ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * Aa ** 6 / 720));
    if (lat < 0) northing += 10000000;
    return { zone, easting, northing, south: lat < 0 };
  };
  E.utmToLl = function (zone, easting, northing, south) {
    const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const x = easting - 500000, y = south ? northing - 10000000 : northing;
    const lon0 = ((zone - 1) * 6 - 180 + 3) * D2R;
    const e4 = E2 * E2, e6 = e4 * E2;
    const mu = (y / K0) / (A * (1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1);
    const N1 = A / Math.sqrt(1 - E2 * s * s), T1 = t * t, C1 = EP2 * c * c, R1 = A * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5), D = x / (N1 * K0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return [lat * R2D, lon * R2D];
  };
  const BANDS = 'CDEFGHJKLMNPQRSTUVWX';
  const COLSETS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'];
  const ROWS = 'ABCDEFGHJKLMNPQRSTUV';
  const MIN_N = { C: 1100000, D: 2000000, E: 2800000, F: 3700000, G: 4600000, H: 5500000, J: 6400000, K: 7300000, L: 8200000, M: 9100000,
    N: 0, P: 800000, Q: 1700000, R: 2600000, S: 3500000, T: 4400000, U: 5300000, V: 6200000, W: 7000000, X: 7900000 };
  E.latBand = function (lat) { return BANDS[Math.min(19, Math.max(0, Math.floor((lat + 80) / 8)))]; };
  E.toMGRS = function (lat, lon, digits) {
    digits = digits || 5;
    if (lat < -80 || lat > 84) return 'outside MGRS-UTM';
    const u = E.llToUtm(lat, lon);
    const set = (u.zone - 1) % 3;
    const col = COLSETS[set][Math.floor(u.easting / 100000) - 1];
    const rowOff = (u.zone % 2 === 0) ? 5 : 0;
    const row = ROWS[(Math.floor(u.northing / 100000) + rowOff) % 20];
    const p = Math.pow(10, 5 - digits);
    const e = String(Math.floor((u.easting % 100000) / p)).padStart(digits, '0');
    const n = String(Math.floor((u.northing % 100000) / p)).padStart(digits, '0');
    return u.zone + E.latBand(lat) + ' ' + col + row + ' ' + e + ' ' + n;
  };
  E.parseMGRS = function (s) {
    const m = /^\s*(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])\s*([A-HJ-NP-V])\s*(\d*)\s*(\d*)\s*$/i.exec(s || '');
    if (!m) return null;
    const zone = parseInt(m[1], 10), band = m[2].toUpperCase(), cl = m[3].toUpperCase(), rl = m[4].toUpperCase();
    let digs = (m[5] + m[6]);
    if (digs.length % 2) return null;
    const h = digs.length / 2, prec = Math.pow(10, 5 - h);
    const eR = h ? parseInt(digs.slice(0, h), 10) * prec : 0, nR = h ? parseInt(digs.slice(h), 10) * prec : 0;
    const set = (zone - 1) % 3;
    const ci = COLSETS[set].indexOf(cl);
    if (ci < 0) return null;
    const rowOff = (zone % 2 === 0) ? 5 : 0;
    let ri = ROWS.indexOf(rl) - rowOff; if (ri < 0) ri += 20;
    const easting = (ci + 1) * 100000 + eR + prec / 2 * (h < 5 ? 1 : 0);
    let northing = ri * 100000 + nR + prec / 2 * (h < 5 ? 1 : 0);
    while (northing < MIN_N[band]) northing += 2000000;
    const south = band < 'N';
    return E.utmToLl(zone, easting, northing, south);
  };
  E.parseLocation = function (s) {
    s = (s || '').trim();
    const g = E.parseMGRS(s);
    if (g) return g;
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*([NS])?\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*([EW])?\s*$/i.exec(s);
    if (m) {
      let la = parseFloat(m[1]), lo = parseFloat(m[3]);
      if (m[2] && m[2].toUpperCase() === 'S') la = -Math.abs(la);
      if (m[4] && m[4].toUpperCase() === 'W') lo = -Math.abs(lo);
      if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) return [la, lo];
    }
    return null;
  };

  /* ------------------------------------------------------------------ propagation */
  E.fsplDb = function (dM, fMHz) { return 20 * Math.log10(Math.max(dM, 1) / 1000) + 20 * Math.log10(fMHz) + 32.44; };
  E.knifeEdge = function (v) { return v <= -0.78 ? 0 : 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) * (v - 0.1) + 1) + v - 0.1); }; // ITU-R P.526

  function deygout(z, dist, i0, i1, h0, h1, lam, depth, out) {
    if (i1 - i0 < 2) return 0;
    const D = dist[i1] - dist[i0], d0 = dist[i0];
    let best = -1e9, bi = -1, bestH = -1e9;
    for (let i = i0 + 1; i < i1; i++) {
      const d1 = dist[i] - d0, d2 = D - d1;
      const h = z[i] - (h0 + (h1 - h0) * d1 / D);
      const v = h * Math.sqrt(2 * D / (lam * d1 * d2));
      if (v > best) { best = v; bi = i; bestH = h; }
    }
    if (out) { out.v = best; out.h = bestH; out.i = bi; }
    if (best <= -0.78) return 0;
    let L = E.knifeEdge(best);
    if (depth > 0 && bestH > 0) { // secondary edges only when the principal edge actually blocks the ray
      L += deygout(z, dist, i0, bi, h0, z[bi], lam, depth - 1, null);
      L += deygout(z, dist, bi, i1, z[bi], h1, lam, depth - 1, null);
    }
    return L;
  }

  /* Bullington: single equivalent knife edge at the intersection of the steepest tx/rx horizon rays. */
  function bullington(z, dist, n, h0, h1, lam, out) {
    const D = dist[n - 1];
    let st = -1e9, sr = -1e9, maxH = -1e9, mi = -1;
    for (let i = 1; i < n - 1; i++) {
      const di = dist[i];
      const a = (z[i] - h0) / di, b = (z[i] - h1) / (D - di);
      if (a > st) st = a; if (b > sr) sr = b;
      const h = z[i] - (h0 + (h1 - h0) * di / D);
      if (h > maxH) { maxH = h; mi = i; }
    }
    const sLos = (h1 - h0) / D;
    let v;
    if (st < sLos) { // LOS: use most-intrusive point
      const d1 = dist[mi], d2 = D - d1;
      v = maxH * Math.sqrt(2 * D / (lam * d1 * d2));
    } else {
      const db = (h1 - h0 + sr * D) / (st + sr);
      const d1 = Math.min(Math.max(db, 1), D - 1);
      const hb = h0 + st * d1 - (h0 + (h1 - h0) * d1 / D);
      v = hb * Math.sqrt(2 * D / (lam * d1 * (D - d1)));
    }
    if (out) { out.v = v; out.h = maxH; out.i = mi; }
    return E.knifeEdge(v);
  }

  /* Point-to-point path analysis. Returns losses and (optionally) the profile. */
  /* hTx and hRx are metres above ground level by default. refs = { tx: 'msl', rx: 'msl' } makes either one
     an altitude above mean sea level instead (aircraft and UAS holding an altitude). An MSL end that would be
     below the terrain is put on the ground and flagged (res.txBelow / res.rxBelow). */
  E.pathLoss = function (terrain, lat1, lon1, lat2, lon2, hTx, hRx, fMHz, set, bufs, wantProfile, refs) {
    const D = Math.max(1, E.distM(lat1, lon1, lat2, lon2));
    const step = set.stepM || 90, maxS = set.maxSamples || 400;
    const n = Math.max(3, Math.min(maxS, Math.ceil(D / step) + 1));
    let z = bufs && bufs.z, dist = bufs && bufs.d, ground = bufs && bufs.g;
    if (!z || z.length < n) { z = new Float64Array(n); dist = new Float64Array(n); ground = new Float64Array(n); if (bufs) { bufs.z = z; bufs.d = dist; bufs.g = ground; } }
    const kR = 2 * (set.kFactor || 4 / 3) * RE;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const g = terrain.elev(lat1 + (lat2 - lat1) * f, lon1 + (lon2 - lon1) * f);
      const di = D * f;
      ground[i] = g; dist[i] = di;
      z[i] = g + di * (D - di) / kR; // earth bulge
    }
    const txMSL = !!(refs && refs.tx === 'msl'), rxMSL = !!(refs && refs.rx === 'msl');
    const g0 = ground[0], g1 = ground[n - 1];
    const h0 = txMSL ? Math.max(hTx, g0) : g0 + hTx, h1 = rxMSL ? Math.max(hRx, g1) : g1 + hRx;
    const lam = 299.792458 / fMHz;
    const fspl = E.fsplDb(D, fMHz);
    const info = { v: -1e9, h: -1e9, i: -1 };
    let diff = 0;
    if (set.model === 'bullington') diff = bullington(z, dist, n, h0, h1, lam, info);
    else if (set.model !== 'fspl') diff = deygout(z, dist, 0, n - 1, h0, h1, lam, set.edges == null ? 2 : set.edges, info);
    else deygout(z, dist, 0, n - 1, h0, h1, lam, 0, info);
    const clutter = (set.clutterDbPerKm || 0) * D / 1000;
    const res = { d: D, fspl, diff, clutter, total: fspl + diff + clutter, los: info.h <= 0, v: info.v,
      aglTx: h0 - g0, aglRx: h1 - g1, txBelow: txMSL && hTx < g0, rxBelow: rxMSL && hRx < g1 };
    if (wantProfile) {
      res.profile = { n, dist: Array.from(dist.subarray(0, n)), ground: Array.from(ground.subarray(0, n)), bulged: Array.from(z.subarray(0, n)), h0, h1, lam, obstruction: info.i };
    }
    return res;
  };

  E.patternLossDb = function (em, brg) {
    if (em.antType !== 'dir') return 0;
    let d = Math.abs(((brg - (em.az || 0)) % 360 + 540) % 360 - 180);
    const bw = Math.max(1, em.bw || 60);
    return Math.min(12 * (d / bw) ** 2, em.fbr == null ? 20 : em.fbr);
  };
  E.eirpDbm = function (em) { return 10 * Math.log10(Math.max(em.powerW, 1e-6) * 1000) + (em.txGain || 0) - (em.txLoss || 0); };

  E.rxLevel = function (em, lossDb, brg) {
    return E.eirpDbm(em) - E.patternLossDb(em, brg) - lossDb - (em.miscLoss || 0) + (em.rxGain || 0) - (em.rxLoss || 0);
  };

  /* Grid definition covering all emitters */
  E.makeGrid = function (emitters, resM, maxCells) {
    let s = 90, n = -90, w = 180, e = -180;
    for (const em of emitters) {
      const r = em.radiusKm * 1000;
      const dLat = r / 111320, dLon = r / (111320 * Math.cos(em.lat * D2R));
      s = Math.min(s, em.lat - dLat); n = Math.max(n, em.lat + dLat);
      w = Math.min(w, em.lon - dLon); e = Math.max(e, em.lon + dLon);
    }
    const midLat = (s + n) / 2;
    let res = resM;
    const cells = () => ((n - s) * 111320 / res) * ((e - w) * 111320 * Math.cos(midLat * D2R) / res);
    maxCells = maxCells || 2.5e6;
    let coarsened = false;
    while (cells() > maxCells) { res *= 1.25; coarsened = true; }
    const dLat = res / 111320, dLon = res / (111320 * Math.cos(midLat * D2R));
    const ny = Math.ceil((n - s) / dLat), nx = Math.ceil((e - w) / dLon);
    return { north: s + ny * dLat, south: s, west: w, east: w + nx * dLon, dLat, dLon, nx, ny, resM: res, coarsened };
  };

  /* Compute rows [r0,r1) of grid for one emitter. Returns dBm (NaN outside radius) and LOS flags. */
  E.computeRows = function (terrain, grid, em, set, r0, r1) {
    const nx = grid.nx, rows = r1 - r0;
    const out = new Float32Array(nx * rows), los = new Uint8Array(nx * rows);
    const R = em.radiusKm * 1000, bufs = {};
    const refs = { tx: em.altRef === 'msl' ? 'msl' : 'agl', rx: em.rxAltRef === 'msl' ? 'msl' : 'agl' };
    const cosL = Math.cos(em.lat * D2R);
    for (let j = r0; j < r1; j++) {
      const lat = grid.north - (j + 0.5) * grid.dLat;
      for (let i = 0; i < nx; i++) {
        const lon = grid.west + (i + 0.5) * grid.dLon;
        const k = (j - r0) * nx + i;
        const dy = (lat - em.lat) * 111320, dx = (lon - em.lon) * 111320 * cosL;
        if (dx * dx + dy * dy > R * R) { out[k] = NaN; continue; }
        const p = E.pathLoss(terrain, em.lat, em.lon, lat, lon, em.txHeight, em.rxHeight, em.freqMHz, set, bufs, false, refs);
        if (p.rxBelow) { out[k] = NaN; continue; } // an aircraft at this MSL altitude would be inside the terrain here
        const brg = E.bearing(em.lat, em.lon, lat, lon);
        out[k] = E.rxLevel(em, p.total, brg);
        los[k] = p.los ? 1 : 0;
      }
    }
    return { out, los };
  };

  /* ------------------------------------------------------------------ DF: lines of bearing to a fix */
  /* Local flat plane (metres) around a reference point; fine for the tens of km DF works over. */
  E.toLocal = function (lat0, lon0, lat, lon) { return [(lon - lon0) * 111320 * Math.cos(lat0 * D2R), (lat - lat0) * 111320]; };
  E.fromLocal = function (lat0, lon0, x, y) { return [lat0 + y / 111320, lon0 + x / (111320 * Math.cos(lat0 * D2R))]; };
  /* Weighted least-squares position from bearings.
     lobs: [{x, y, brg (deg true), sd (deg, 1-sigma)}] in local metres. Returns estimate, covariance and 95% ellipse. */
  E.lobFix = function (lobs, guess) {
    if (lobs.length < 2) return null;
    let ex = guess ? guess[0] : 0, ey = guess ? guess[1] : 0, have = !!guess;
    let res = null;
    for (let it = 0; it < (have ? 3 : 4); it++) {
      let a = 0, b = 0, c = 0, bx = 0, by = 0;
      for (const L of lobs) {
        const t = L.brg * D2R, nx = Math.cos(t), ny = -Math.sin(t);
        const r = have ? Math.max(200, Math.hypot(ex - L.x, ey - L.y)) : 10000;
        const s = r * Math.max(0.05, L.sd) * D2R, w = 1 / (s * s);
        a += w * nx * nx; b += w * nx * ny; c += w * ny * ny;
        const d = nx * L.x + ny * L.y; bx += w * nx * d; by += w * ny * d;
      }
      const det = a * c - b * b;
      if (!(det > 1e-30) || det / ((a + c) * (a + c)) < 1e-6) return null; // bearings (nearly) parallel
      ex = (c * bx - b * by) / det; ey = (a * by - b * bx) / det; have = true;
      res = { x: ex, y: ey, cov: [c / det, -b / det, a / det] };
    }
    // 95% ellipse (chi-square 2 dof: 2.4477 sigma)
    const [sxx, sxy, syy] = res.cov, m = (sxx + syy) / 2, q = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
    const l1 = m + q, l2 = Math.max(0, m - q);
    res.a = 2.4477 * Math.sqrt(l1); res.b = 2.4477 * Math.sqrt(l2);
    res.phi = 0.5 * Math.atan2(2 * sxy, sxx - syy); // major axis angle from +x (east), radians
    let best = 0;
    for (let i = 0; i < lobs.length; i++) for (let j = i + 1; j < lobs.length; j++) { let d = Math.abs(lobs[i].brg - lobs[j].brg) % 180; if (d > 90) d = 180 - d; best = Math.max(best, d); }
    res.crossing = best;
    // where each LOB passes closest to the estimate (residual), for reported bearings
    res.resid = lobs.map(L => { const t = L.brg * D2R; return (res.x - L.x) * Math.cos(t) - (res.y - L.y) * Math.sin(t); });
    return res;
  };
  E.ellipsePts = function (lat0, lon0, f, n) {
    const out = []; n = n || 72;
    for (let i = 0; i <= n; i++) {
      const t = i / n * 2 * Math.PI, u = f.a * Math.cos(t), v = f.b * Math.sin(t);
      out.push(E.fromLocal(lat0, lon0, f.x + u * Math.cos(f.phi) - v * Math.sin(f.phi), f.y + u * Math.sin(f.phi) + v * Math.cos(f.phi)));
    }
    return out;
  };

  /* ------------------------------------------------------------------ mesh network graph */
  /* n nodes, edges [[i, j], ...] (undirected, links that are up).
     Returns connected groups, single points of failure (articulation points), critical links (bridges),
     and the worst-case hop count (diameter) of each group. */
  E.meshGraph = function (n, edges) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([a, b], k) => { adj[a].push([b, k]); adj[b].push([a, k]); });
    // groups
    const comp = new Int32Array(n).fill(-1), groups = [];
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0) continue;
      const g = [], st = [s]; comp[s] = groups.length;
      while (st.length) { const u = st.pop(); g.push(u); for (const [v] of adj[u]) if (comp[v] < 0) { comp[v] = groups.length; st.push(v); } }
      groups.push(g.sort((x, y) => x - y));
    }
    // articulation points and bridges (Tarjan, iterative)
    const disc = new Int32Array(n).fill(-1), low = new Int32Array(n), cut = new Uint8Array(n), bridges = [];
    let t = 0;
    for (let r = 0; r < n; r++) {
      if (disc[r] >= 0) continue;
      let rootKids = 0;
      const st = [[r, -1, 0]]; disc[r] = low[r] = t++;
      while (st.length) {
        const fr = st[st.length - 1], u = fr[0], pe = fr[1];
        if (fr[2] < adj[u].length) {
          const [v, k] = adj[u][fr[2]++];
          if (k === pe) continue;
          if (disc[v] < 0) { disc[v] = low[v] = t++; if (u === r) rootKids++; st.push([v, k, 0]); }
          else low[u] = Math.min(low[u], disc[v]);
        } else {
          st.pop();
          if (st.length) {
            const p = st[st.length - 1][0];
            low[p] = Math.min(low[p], low[u]);
            if (low[u] > disc[p]) bridges.push(pe);
            if (p !== r && low[u] >= disc[p]) cut[p] = 1;
          }
        }
      }
      if (rootKids > 1) cut[r] = 1;
    }
    // hops: BFS from every node (meshes are small)
    const diam = groups.map(g => {
      let best = 0;
      for (const s of g) {
        const d = new Int32Array(n).fill(-1), q = [s]; d[s] = 0;
        for (let h = 0; h < q.length; h++) { const u = q[h]; for (const [v] of adj[u]) if (d[v] < 0) { d[v] = d[u] + 1; q.push(v); if (d[v] > best) best = d[v]; } }
      }
      return best;
    });
    return { groups, comp, cut: [...cut].map((c, i) => c ? i : -1).filter(i => i >= 0), bridges, diam, degree: adj.map(a => a.length) };
  };

  /* ------------------------------------------------------------------ rendering helpers */
  // Signal ramp, weak -> strong: red (weak, bad) through yellow to green (strong, good).
  E.RAMP = [
    [0.00, [168, 24, 48]], [0.14, [214, 44, 52]], [0.30, [238, 112, 52]], [0.46, [246, 186, 64]],
    [0.60, [214, 214, 80]], [0.74, [132, 198, 86]], [0.88, [52, 168, 98]], [1.00, [16, 122, 86]]
  ];
  E.rampColor = function (t) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const R = E.RAMP;
    for (let i = 1; i < R.length; i++) if (t <= R[i][0]) {
      const a = R[i - 1], b = R[i], f = (t - a[0]) / (b[0] - a[0]);
      return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
    }
    return R[R.length - 1][1];
  };
  const LUT = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) { const c = E.rampColor(i / 255); LUT[i * 3] = c[0]; LUT[i * 3 + 1] = c[1]; LUT[i * 3 + 2] = c[2]; }

  // Bilinear sample of a grid value field (NaN-aware). x,y in cell units (cell centres at i+0.5).
  function sampleField(v, nx, ny, x, y) {
    x -= 0.5; y -= 0.5;
    if (x < -0.5 || y < -0.5 || x > nx - 0.5 || y > ny - 0.5) return NaN;
    let x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const x1 = Math.min(nx - 1, x0 + 1), y1 = Math.min(ny - 1, y0 + 1);
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    const a = v[y0 * nx + x0], b = v[y0 * nx + x1], c = v[y1 * nx + x0], d = v[y1 * nx + x1];
    let s = 0, w = 0;
    const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
    if (a === a) { s += a * wa; w += wa; } if (b === b) { s += b * wb; w += wb; }
    if (c === c) { s += c * wc; w += wc; } if (d === d) { s += d * wd; w += wd; }
    return w > 0.35 ? s / w : NaN;
  }
  E.sampleField = sampleField;

  /* Paint a dBm field into RGBA at arbitrary output size (smooth upsampling, feathered threshold edge). */
  E.paintSignal = function (field, nx, ny, W, H, o) {
    const px = new Uint8ClampedArray(W * H * 4);
    const vmin = o.vmin, vmax = o.vmax, span = Math.max(1, vmax - vmin), thr = o.threshold, feather = o.feather == null ? 3 : o.feather;
    const alpha = o.alpha == null ? 0.78 : o.alpha;
    const bands = o.bandDb || 0;
    for (let y = 0; y < H; y++) {
      const gy = (y + 0.5) / H * ny;
      for (let x = 0; x < W; x++) {
        const v = sampleField(field, nx, ny, (x + 0.5) / W * nx, gy);
        const k = (y * W + x) * 4;
        if (!(v === v) || v < thr) continue;
        let q = v;
        if (bands > 0) q = vmin + Math.floor((v - vmin) / bands) * bands + bands / 2;
        const t = (q - vmin) / span, li = Math.max(0, Math.min(255, Math.round(t * 255))) * 3;
        const fa = feather > 0 ? Math.min(1, (v - thr) / feather) : 1;
        px[k] = LUT[li]; px[k + 1] = LUT[li + 1]; px[k + 2] = LUT[li + 2];
        px[k + 3] = Math.round(255 * alpha * (0.35 + 0.65 * fa));
      }
    }
    return px;
  };
  E.paintLOS = function (field, los, nx, ny, W, H, alpha) {
    const px = new Uint8ClampedArray(W * H * 4);
    alpha = alpha == null ? 0.6 : alpha;
    for (let y = 0; y < H; y++) {
      const j = Math.min(ny - 1, Math.floor((y + 0.5) / H * ny));
      for (let x = 0; x < W; x++) {
        const i = Math.min(nx - 1, Math.floor((x + 0.5) / W * nx));
        const k = (y * W + x) * 4, v = field[j * nx + i];
        if (!(v === v)) continue;
        if (los[j * nx + i]) { px[k] = 64; px[k + 1] = 196; px[k + 2] = 170; px[k + 3] = 255 * alpha; }
        else { px[k] = 40; px[k + 1] = 30; px[k + 2] = 60; px[k + 3] = 255 * alpha * 0.55; }
      }
    }
    return px;
  };

  /* NaN-aware separable box blur, two passes (~Gaussian). Keeps the NaN mask of the input. */
  E.smoothField = function (f, nx, ny, r) {
    if (!r) return f;
    let a = Float32Array.from(f), b = new Float32Array(f.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < ny; j++) { // horizontal
        const o = j * nx;
        for (let i = 0; i < nx; i++) {
          let s = 0, c = 0;
          for (let k = Math.max(0, i - r), e = Math.min(nx - 1, i + r); k <= e; k++) { const v = a[o + k]; if (v === v) { s += v; c++; } }
          b[o + i] = c ? s / c : NaN;
        }
      }
      for (let i = 0; i < nx; i++) { // vertical
        for (let j = 0; j < ny; j++) {
          let s = 0, c = 0;
          for (let k = Math.max(0, j - r), e = Math.min(ny - 1, j + r); k <= e; k++) { const v = b[k * nx + i]; if (v === v) { s += v; c++; } }
          a[j * nx + i] = c ? s / c : NaN;
        }
      }
    }
    for (let k = 0; k < f.length; k++) if (!(f[k] === f[k])) a[k] = NaN;
    return a;
  };

  /* Marching squares iso-segments on the grid. Returns flat array [x0,y0,x1,y1,...] in cell units. */
  E.isoSegments = function (v, nx, ny, level) {
    const segs = [];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = v[j * nx + i], b = v[j * nx + i + 1], c = v[(j + 1) * nx + i + 1], d = v[(j + 1) * nx + i];
      if (!(a === a && b === b && c === c && d === d)) continue;
      const idx = (a >= level ? 8 : 0) | (b >= level ? 4 : 0) | (c >= level ? 2 : 0) | (d >= level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const x = i + 0.5, y = j + 0.5;
      const T = [x + (level - a) / (b - a), y], Rr = [x + 1, y + (level - b) / (c - b)],
        B = [x + (level - d) / (c - d), y + 1], L = [x, y + (level - a) / (d - a)];
      const add = (p, q) => segs.push(p[0], p[1], q[0], q[1]);
      switch (idx) {
        case 1: case 14: add(L, B); break;
        case 2: case 13: add(B, Rr); break;
        case 3: case 12: add(L, Rr); break;
        case 4: case 11: add(T, Rr); break;
        case 6: case 9: add(T, B); break;
        case 7: case 8: add(L, T); break;
        case 5: add(L, T); add(B, Rr); break;
        case 10: add(T, Rr); add(L, B); break;
      }
    }
    return segs;
  };

  /* ------------------------------------------------------------------ KML / KMZ */
  const xmlEsc = s => String(s == null ? '' : s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  E.xmlEsc = xmlEsc;

  E.buildKML = function (o) {
    const L = [];
    L.push('<?xml version="1.0" encoding="UTF-8"?>');
    L.push('<kml xmlns="http://www.opengis.net/kml/2.2">');
    L.push('<Document>');
    L.push('<name>' + xmlEsc(o.title) + '</name>');
    L.push('<description><![CDATA[' + (o.description || '') + ']]></description>');
    L.push('<Style id="emitter"><IconStyle><scale>1.2</scale><Icon><href>files/emitter.png</href></Icon><hotSpot x="0.5" y="0.5" xunits="fraction" yunits="fraction"/></IconStyle><LabelStyle><scale>0.9</scale></LabelStyle></Style>');
    L.push('<Style id="ring"><LineStyle><color>b3ffffff</color><width>1.5</width></LineStyle><PolyStyle><fill>0</fill></PolyStyle></Style>');
    if (o.legendHref) {
      L.push('<ScreenOverlay><name>Legend</name><Icon><href>' + o.legendHref + '</href></Icon>' +
        '<overlayXY x="0" y="0" xunits="fraction" yunits="fraction"/><screenXY x="12" y="40" xunits="pixels" yunits="pixels"/>' +
        '<size x="0" y="0" xunits="pixels" yunits="pixels"/></ScreenOverlay>');
    }
    L.push('<Folder><name>Emitters</name><open>1</open>');
    for (const em of o.emitters) {
      L.push('<Placemark><name>' + xmlEsc(em.name) + '</name><styleUrl>#emitter</styleUrl>');
      L.push('<description><![CDATA[' + em.html + ']]></description>');
      L.push('<Point><altitudeMode>clampToGround</altitudeMode><coordinates>' + em.lon.toFixed(7) + ',' + em.lat.toFixed(7) + ',0</coordinates></Point></Placemark>');
    }
    L.push('</Folder>');
    if (o.rings && o.rings.length) {
      L.push('<Folder><name>Analysis radius</name><visibility>0</visibility>');
      for (const r of o.rings) {
        L.push('<Placemark><name>' + xmlEsc(r.name) + '</name><visibility>0</visibility><styleUrl>#ring</styleUrl><LineString><tessellate>1</tessellate><coordinates>' +
          r.coords.map(c => c[1].toFixed(6) + ',' + c[0].toFixed(6) + ',0').join(' ') + '</coordinates></LineString></Placemark>');
      }
      L.push('</Folder>');
    }
    if (o.lines && o.lines.length) {
      L.push('<Folder><name>' + xmlEsc(o.linesName || 'Lines of bearing') + '</name><open>1</open>');
      o.lines.forEach((ln, i) => {
        L.push('<Placemark><name>' + xmlEsc(ln.name) + '</name>' + (ln.html ? '<description><![CDATA[' + ln.html + ']]></description>' : '') +
          '<Style><LineStyle><color>' + (ln.color || 'ffffffff') + '</color><width>' + (ln.width || 2) + '</width></LineStyle>' +
          (ln.fill ? '<PolyStyle><color>' + ln.fill + '</color></PolyStyle>' : '') + '</Style>' +
          (ln.polygon ? '<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>' : '<LineString><tessellate>1</tessellate><coordinates>') +
          ln.coords.map(c => c[1].toFixed(6) + ',' + c[0].toFixed(6) + ',0').join(' ') +
          (ln.polygon ? '</coordinates></LinearRing></outerBoundaryIs></Polygon>' : '</coordinates></LineString>') + '</Placemark>');
      });
      L.push('</Folder>');
    }
    L.push('<Folder><name>Coverage</name><open>1</open>');
    for (const ov of o.overlays) {
      L.push('<GroundOverlay><name>' + xmlEsc(ov.name) + '</name><visibility>' + (ov.visible ? 1 : 0) + '</visibility>' +
        (ov.description ? '<description><![CDATA[' + ov.description + ']]></description>' : '') +
        '<drawOrder>' + (ov.drawOrder || 1) + '</drawOrder><Icon><href>' + ov.href + '</href></Icon>' +
        '<LatLonBox><north>' + ov.north.toFixed(7) + '</north><south>' + ov.south.toFixed(7) + '</south><east>' + ov.east.toFixed(7) +
        '</east><west>' + ov.west.toFixed(7) + '</west></LatLonBox></GroundOverlay>');
    }
    L.push('</Folder>');
    L.push('</Document></kml>');
    return L.join('\n');
  };

  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  E.crc32 = function (u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  /* Minimal ZIP (store) writer. files: [{name, data:Uint8Array}] -> Uint8Array */
  E.zip = function (files, date) {
    date = date || new Date();
    const dosT = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const dosD = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const enc = new TextEncoder();
    const parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = f.data, crc = E.crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosT, true); h.setUint16(12, dosD, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosT, true); c.setUint16(14, dosD, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    let cdSize = 0; central.forEach(p => cdSize += p.length);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    let total = 0; all.forEach(p => total += p.length);
    const out = new Uint8Array(total); let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  };

  E.circle = function (lat, lon, rM, n) {
    const pts = []; n = n || 96;
    for (let i = 0; i <= n; i++) pts.push(E.destination(lat, lon, i / n * 360, rM));
    return pts;
  };

  root.RFEngine = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof self !== 'undefined' ? self : this);
