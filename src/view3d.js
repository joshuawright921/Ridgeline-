/* ------------------------------------------------------------------ 3D terrain view (WebGL, no libraries) */
const V3 = { on: false, gl: null, prog: null, mesh: null, texKey: '', meshKey: '', area: null,
  yaw: -25, pitch: 38, dist: 40, target: [0, 0, 0], exag: 2, orbit: false, anim: null, dirty: true, raf: 0, size: 1 };
const cv3 = $('map3d'), ov3 = $('map3dOv');

function m4persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), r = new Float32Array(16); r[0] = t / asp; r[5] = t; r[10] = (f + n) / (n - f); r[11] = -1; r[14] = 2 * f * n / (n - f); return r; }
function m4look(e, c, u) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
function m4mul(a, b) { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; }

const VS = 'attribute vec3 aPos;attribute vec3 aNor;attribute vec2 aUV;attribute float aShade;uniform mat4 uMVP;uniform float uExag;uniform vec3 uEye;' +
  'varying vec2 vUV;varying vec3 vN;varying float vShade;varying float vDist;' +
  'void main(){vec3 p=vec3(aPos.x,aPos.y*uExag,aPos.z);gl_Position=uMVP*vec4(p,1.0);vUV=aUV;vN=aNor;vShade=aShade;vDist=length(p-uEye);}';
const FS = 'precision mediump float;uniform sampler2D uTex;uniform vec3 uLight;uniform vec2 uFog;uniform vec3 uFogC;' +
  'varying vec2 vUV;varying vec3 vN;varying float vShade;varying float vDist;' +
  'void main(){float l=clamp(dot(normalize(vN),uLight),0.0,1.0);vec3 c;' +
  'if(vShade>1.5){c=texture2D(uTex,vUV).rgb*(0.80+0.30*l);}' +
  'else{c=mix(vec3(0.10,0.13,0.16),vec3(0.24,0.28,0.31),vShade)*(0.75+0.35*l);' +
  'float s=fract(vShade*9.0);c*=0.94+0.06*step(0.5,s);}' +
  'float f=smoothstep(uFog.x,uFog.y,vDist);c=mix(c,uFogC,f*0.6);gl_FragColor=vec4(c,1.0);}';

function gl3() {
  if (V3.gl) return V3.gl;
  const opts = { antialias: true, preserveDrawingBuffer: true, alpha: true };
  const gl = cv3.getContext('webgl2', opts) || cv3.getContext('webgl', opts);
  if (!gl) return null;
  V3.isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  V3.prog = p; V3.gl = gl;
  V3.uint = V3.isGL2 || !!gl.getExtension('OES_element_index_uint');
  V3.aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  V3.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  return gl;
}

function area3d() {
  const sg = S.disp.mode === 'sig' && S.sig ? S.sig.grid : S.disp.mode === 'df' && S.df ? S.df.grid : null;
  if (sg || S.res) { const g = sg || S.res.grid; return { north: g.north, south: g.south, east: g.east, west: g.west }; }
  const vp = curVP();
  let a = { north: vp.latAt(0), south: vp.latAt(H), west: vp.lonAt(0), east: vp.lonAt(W) };
  const tb = S.terrain.bounds();
  if (tb) a = { north: Math.min(a.north, tb.north), south: Math.max(a.south, tb.south), west: Math.max(a.west, tb.west), east: Math.min(a.east, tb.east) };
  if (a.north <= a.south || a.east <= a.west) a = { north: vp.latAt(0), south: vp.latAt(H), west: vp.lonAt(0), east: vp.lonAt(W) };
  return a;
}

function buildMesh() {
  const gl = gl3(), a = V3.area;
  const lat0 = (a.north + a.south) / 2, lon0 = (a.east + a.west) / 2, kx = 111.32 * Math.cos(lat0 * D2R), ky = 111.32;
  const wKm = (a.east - a.west) * kx, hKm = (a.north - a.south) * ky;
  const maxN = V3.uint ? 400 : 180;
  const nx = Math.max(2, Math.round(wKm >= hKm ? maxN : maxN * wKm / hKm)), ny = Math.max(2, Math.round(hKm >= wKm ? maxN : maxN * hKm / wKm));
  const hs = new Float32Array(nx * ny);
  let mn = Infinity, mx = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const lat = a.north - (a.north - a.south) * j / (ny - 1), lon = a.west + (a.east - a.west) * i / (nx - 1);
    const h = S.terrain.elev(lat, lon) / 1000; hs[j * nx + i] = h; if (h < mn) mn = h; if (h > mx) mx = h;
  }
  if (!isFinite(mn)) { mn = 0; mx = 0; }
  const base = mn - Math.max(0.05, (mx - mn) * 0.25) - Math.max(wKm, hKm) * 0.012;
  const nTop = nx * ny, nWall = 2 * (2 * nx + 2 * ny);
  const pos = new Float32Array((nTop + nWall) * 3), uv = new Float32Array((nTop + nWall) * 2), shade = new Float32Array(nTop + nWall), nor = new Float32Array((nTop + nWall) * 3);
  const X = i => -wKm / 2 + wKm * i / (nx - 1), Z = j => -hKm / 2 + hKm * j / (ny - 1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    pos[k * 3] = X(i); pos[k * 3 + 1] = hs[k] - mn; pos[k * 3 + 2] = Z(j);
    uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (ny - 1); shade[k] = 2;
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
  // walls (skirt)
  let w = nTop;
  const edge = (list, nrm) => {
    const start = w;
    for (const k of list) {
      for (const top of [1, 0]) {
        pos[w * 3] = pos[k * 3]; pos[w * 3 + 1] = top ? pos[k * 3 + 1] : base - mn; pos[w * 3 + 2] = pos[k * 3 + 2];
        uv[w * 2] = uv[k * 2]; uv[w * 2 + 1] = uv[k * 2 + 1];
        shade[w] = top ? Math.min(1, 0.35 + (hs[k] - base) / Math.max(0.01, mx - base) * 0.65) : 0;
        nor[w * 3] = nrm[0]; nor[w * 3 + 1] = nrm[1]; nor[w * 3 + 2] = nrm[2]; w++;
      }
    }
    for (let q = 0; q < list.length - 1; q++) { const t0 = start + q * 2, t1 = t0 + 2; idx.push(t0, t0 + 1, t1, t1, t0 + 1, t1 + 1); }
  };
  const rowN = [], rowS = [], colW = [], colE = [];
  for (let i = 0; i < nx; i++) { rowN.push(i); rowS.push((ny - 1) * nx + i); }
  for (let j = 0; j < ny; j++) { colW.push(j * nx); colE.push(j * nx + nx - 1); }
  edge(rowN, [0, 0, -1]); edge(rowS, [0, 0, 1]); edge(colW, [-1, 0, 0]); edge(colE, [1, 0, 0]);
  const m = V3.mesh || {};
  if (m.bufs) m.bufs.forEach(b => gl.deleteBuffer(b));
  const mk = (data, target) => { const b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const bPos = mk(pos), bUV = mk(uv), bSh = mk(shade), bNor = mk(nor);
  const big = (nTop + nWall) > 65535;
  const bIdx = mk(big ? new Uint32Array(idx) : new Uint16Array(idx), gl.ELEMENT_ARRAY_BUFFER);
  V3.mesh = { bufs: [bPos, bUV, bSh, bNor, bIdx], bPos, bUV, bSh, bNor, bIdx, count: idx.length, big, pos, nor, nx, ny, nTop, hs, mn, mx, base, wKm, hKm, lat0, lon0, kx, ky };
  updateNormals();
}
function updateNormals() {
  const gl = V3.gl, m = V3.mesh, { nx, ny, pos, nor, wKm, hKm } = m, e = V3.exag;
  const dx = wKm / (nx - 1), dz = hKm / (ny - 1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const hl = pos[(j * nx + Math.max(0, i - 1)) * 3 + 1], hr = pos[(j * nx + Math.min(nx - 1, i + 1)) * 3 + 1];
    const hu = pos[(Math.max(0, j - 1) * nx + i) * 3 + 1], hd = pos[(Math.min(ny - 1, j + 1) * nx + i) * 3 + 1];
    const gx = (hr - hl) * e / (2 * dx), gz = (hd - hu) * e / (2 * dz), l = Math.hypot(gx, 1, gz);
    nor[k * 3] = -gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -gz / l;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, m.bNor); gl.bufferData(gl.ARRAY_BUFFER, nor, gl.STATIC_DRAW);
}
function buildTexture() {
  const gl = gl3(), a = V3.area, m = V3.mesh;
  const maxT = Math.min(V3.maxTex || 4096, 4096);
  const asp = m.wKm / m.hKm;
  const tw = Math.round(asp >= 1 ? maxT : maxT * asp), th = Math.round(asp >= 1 ? maxT / asp : maxT);
  const mpp = m.wKm * 1000 / tw;
  const vp = mkVP(tw, th, (a.north + a.south) / 2, (a.east + a.west) / 2, mpp); vp.export = true;
  const c = document.createElement('canvas'); c.width = tw; c.height = th;
  const g = c.getContext('2d');
  const sc = Math.max(1, tw / 1500);
  const gray = imageryOn('screen'), bk = [V3.meshKey, S.disp.relief, gray, tw].join('|');
  if (!V3.baseCache || V3.baseCache.key !== bk) V3.baseCache = { key: bk, canvas: renderBase(mkVP(Math.round(tw / 2), Math.round(th / 2), vp.lat, vp.lon, mpp * 2), 1, S.disp.relief, gray) };
  drawScene(g, vp, { base: V3.baseCache.canvas, scale: sc, noEmitters: true, noScaleBar: true, noProfile: true, pr: 1, maxTiles: 400 });
  // emitter footprints on the ground
  for (const em of S.emitters) {
    if (em.lat == null || !em.enabled) continue;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(vp.x(em.lon), vp.y(em.lat), 7 * sc, 0, 7); g.fill();
  }
  if (!V3.tex) V3.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, V3.tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const pot = (tw & (tw - 1)) === 0 && (th & (th - 1)) === 0;
  if (V3.isGL2 || pot) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (V3.aniso) gl.texParameterf(gl.TEXTURE_2D, V3.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(V3.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}
function texKey() { const d = S.disp; return [TILES.ver, S.sig ? S.sig.ver : 0, S.df ? S.df.ver : 0, d.dfPower, d.dfGain, d.dfMargin, d.dfAngle, d.sigSens, d.sigGain, d.sigDet, d.jamBasis, d.linkGood, d.linkPoor, d.jsDisrupt, d.jsDeny, d.jammer, d.wanted, d.basemap, d.customUrl, S.res ? S.res.ver : 0, S.terrainVer, d.layer, d.mode, d.vmin, d.vmax, d.alpha, d.bands, d.smooth, d.contour, d.relief, d.grid, S.emitters.map(e => e.enabled + ',' + fmt(e.lat, 4) + ',' + fmt(e.lon, 4)).join(';')].join('|'); }
function meshKey() { return [S.disp.mode === 'sig' && S.sig ? 'sig' + S.sig.ver : '', S.disp.mode === 'df' && S.df ? 'df' + S.df.ver : '', S.res ? S.res.ver : 'v', S.terrainVer, S.res ? '' : [S.view.lat.toFixed(3), S.view.lon.toFixed(3), Math.round(S.view.mpp)].join(',')].join('|'); }
function ensure3d(force) {
  if (!gl3()) return false;
  const mk = meshKey();
  if (force || mk !== V3.meshKey || !V3.mesh) { V3.area = area3d(); buildMesh(); V3.meshKey = mk; V3.texKey = ''; }
  const tk = texKey();
  if (tk !== V3.texKey) { buildTexture(); V3.texKey = tk; }
  return true;
}
function camera(w, h) {
  const m = V3.mesh, yaw = V3.yaw * D2R, p = clamp(V3.pitch, 3, 89.5) * D2R, d = V3.dist, T = V3.target;
  const eye = [T[0] - d * Math.sin(yaw) * Math.cos(p), T[1] + d * Math.sin(p), T[2] + d * Math.cos(yaw) * Math.cos(p)];
  const up = V3.pitch > 88 ? [Math.sin(yaw), 0, -Math.cos(yaw)] : [0, 1, 0];
  const size = Math.max(m.wKm, m.hKm);
  const proj = m4persp(36 * D2R, w / h, Math.max(0.01, d * 0.02), d * 4 + size * 3);
  const mvp = m4mul(proj, m4look(eye, T, up));
  return { eye, mvp, size };
}
function render3d(w, h) {
  const gl = V3.gl, m = V3.mesh; if (!gl || !m) return null;
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CW);
  gl.disable(gl.CULL_FACE);
  gl.useProgram(V3.prog);
  const cam = camera(w, h);
  const P = V3.prog, att = (n, b, s) => { const l = gl.getAttribLocation(P, n); if (l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 0, 0); };
  att('aPos', m.bPos, 3); att('aNor', m.bNor, 3); att('aUV', m.bUV, 2); att('aShade', m.bSh, 1);
  gl.uniformMatrix4fv(gl.getUniformLocation(P, 'uMVP'), false, cam.mvp);
  gl.uniform1f(gl.getUniformLocation(P, 'uExag'), V3.exag);
  gl.uniform3fv(gl.getUniformLocation(P, 'uEye'), cam.eye);
  const L = [-0.55, 0.72, -0.42], ll = Math.hypot(...L);
  gl.uniform3fv(gl.getUniformLocation(P, 'uLight'), L.map(v => v / ll));
  gl.uniform2f(gl.getUniformLocation(P, 'uFog'), V3.dist * 0.9, V3.dist * 0.9 + cam.size * 2.2);
  gl.uniform3f(gl.getUniformLocation(P, 'uFogC'), 0.105, 0.137, 0.172);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, V3.tex); gl.uniform1i(gl.getUniformLocation(P, 'uTex'), 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.bIdx);
  gl.drawElements(gl.TRIANGLES, m.count, m.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  return cam;
}
function project(cam, w, h, x, y, z) {
  const M = cam.mvp, X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Wc = M[3] * x + M[7] * y + M[11] * z + M[15];
  if (Wc <= 0.001) return null;
  return [(X / Wc * 0.5 + 0.5) * w, (1 - (Y / Wc * 0.5 + 0.5)) * h, Wc];
}
function emWorld(em) {
  const m = V3.mesh;
  const x = (em.lon - m.lon0) * m.kx, z = -(em.lat - m.lat0) * m.ky;
  const g = S.terrain.elev(em.lat, em.lon) / 1000 - m.mn;
  return [x, g, z];
}
function drawOverlay3d(g, cam, w, h, sc) {
  const m = V3.mesh, font = getComputedStyle(document.body).fontFamily, e = V3.exag;
  const pin = Math.max(m.wKm, m.hKm) * 0.035;
  { // lines of bearing draped on the terrain
    const P = (la, lo) => { const x = (lo - m.lon0) * m.kx, z = -(la - m.lat0) * m.ky, yv = (S.terrain.elev(la, lo) / 1000 - m.mn) * e + 0.004 * Math.max(m.wKm, m.hKm) / 40; const q = project(cam, w, h, x, yv, z); return q ? [q[0], q[1]] : null; };
    drawLOBsWith(g, P, sc, 40);
    drawMeshWith(g, em => { const p = emWorld(em), q = project(cam, w, h, p[0], p[1] * e + Math.max(pin, Math.max(0, aglOf(em)) / 1000 * e), p[2]); return q ? [q[0], q[1]] : null; }, sc);
  }
  const list = S.emitters.filter(em => em.lat != null).map(em => {
    const p = emWorld(em);
    const inside = em.lat <= V3.area.north && em.lat >= V3.area.south && em.lon >= V3.area.west && em.lon <= V3.area.east;
    const gnd = project(cam, w, h, p[0], p[1] * e, p[2]);
    const top = project(cam, w, h, p[0], p[1] * e + Math.max(pin, Math.max(0, aglOf(em)) / 1000 * e), p[2]);
    return { em, gnd, top, inside };
  }).filter(o => o.gnd && o.top && o.inside).sort((a, b) => b.top[2] - a.top[2]);
  for (const { em, gnd, top } of list) {
    const stale = isStale(em);
    g.save(); g.globalAlpha = em.enabled ? (stale ? 0.5 : 1) : 0.45;
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4 * sc; g.beginPath(); g.moveTo(gnd[0], gnd[1]); g.lineTo(top[0], top[1]); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 2 * sc; g.beginPath(); g.moveTo(gnd[0], gnd[1]); g.lineTo(top[0], top[1]); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(gnd[0], gnd[1], 4 * sc, 2 * sc, 0, 0, 7); g.fill();
    const x = top[0], y = top[1];
    drawMarker(g, em, x, y, sc);
    if (em.id === S.selId && !g.exportMode) { g.strokeStyle = '#E3A93B'; g.lineWidth = 2.5 * sc; g.beginPath(); g.arc(x, y, 19 * sc, 0, 7); g.stroke(); }
    if (S.disp.labels) {
      g.font = '600 ' + Math.round(13 * sc) + 'px ' + font; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,22,28,.85)'; g.lineWidth = 3.5 * sc; g.fillStyle = '#fff';
      g.strokeText(em.name, x + 20 * sc, y - 2 * sc); g.fillText(em.name, x + 20 * sc, y - 2 * sc);
      g.font = '400 ' + Math.round(11.5 * sc) + 'px ' + font; g.fillStyle = 'rgba(230,235,240,.92)';
      const sub = emSubLabel(em, true);
      g.strokeText(sub, x + 20 * sc, y + 12 * sc); g.fillText(sub, x + 20 * sc, y + 12 * sc);
    }
    g.restore();
  }
  // compass
  const cx = w - 50 * sc, cy = (g.exportMode ? 50 : 68) * sc, R = 20 * sc;
  g.save(); g.translate(cx, cy);
  g.fillStyle = 'rgba(20,26,33,.7)'; g.beginPath(); g.arc(0, 0, R + 16 * sc, 0, 7); g.fill();
  g.rotate(-V3.yaw * D2R);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -R); g.lineTo(7 * sc, 2 * sc); g.lineTo(0, -3 * sc); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(0, -R); g.lineTo(-7 * sc, 2 * sc); g.lineTo(0, -3 * sc); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(0, R); g.lineTo(5 * sc, 0); g.lineTo(-5 * sc, 0); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = '600 ' + Math.round(12 * sc) + 'px ' + font; g.textAlign = 'center'; g.fillText('N', 0, -R - 3 * sc);
  g.restore();
  // exaggeration note
  g.save(); g.font = '400 ' + Math.round(12 * sc) + 'px ' + font; g.fillStyle = 'rgba(230,235,240,.75)'; g.textAlign = 'right';
  g.fillText('Vertical exaggeration ' + fmt(V3.exag, 1) + '×', w - 16 * sc, h - (g.exportMode ? 14 : 44) * sc); g.restore();
}
function frame3d() {
  V3.raf = 0;
  if (!V3.on) return;
  let again = false;
  if (V3.anim) {
    const t = clamp((performance.now() - V3.anim.t0) / V3.anim.ms, 0, 1), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const A = V3.anim.from, B = V3.anim.to;
    let dy = ((B.yaw - A.yaw) % 360 + 540) % 360 - 180;
    V3.yaw = A.yaw + dy * k; V3.pitch = A.pitch + (B.pitch - A.pitch) * k; V3.dist = A.dist + (B.dist - A.dist) * k;
    V3.target = A.target.map((v, i) => v + (B.target[i] - v) * k);
    if (t >= 1) V3.anim = null; else again = true;
  }
  if (V3.orbit) { V3.yaw = (V3.yaw + 0.12) % 360; again = true; }
  const w = Math.round(W * DPR), h = Math.round(H * DPR);
  if (cv3.width !== w || cv3.height !== h) { cv3.width = w; cv3.height = h; ov3.width = w; ov3.height = h; }
  const cam = render3d(w, h);
  const g = ov3.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
  if (cam) { g.setTransform(DPR, 0, 0, DPR, 0, 0); drawOverlay3d(g, Object.assign({}, cam), W, H, 1); }
  drawLegend($('legCanvas'), 1);
  if (again) V3.raf = requestAnimationFrame(frame3d);
}
function draw3d() { if (V3.on && !V3.raf) V3.raf = requestAnimationFrame(frame3d); }
function viewPreset(name, instant) {
  const m = V3.mesh; if (!m) return;
  const size = Math.max(m.wKm, m.hKm), midH = ((m.mx - m.mn) / 2) * V3.exag;
  let to;
  if (name === 'top') to = { yaw: 0, pitch: 89.5, dist: size * 1.45, target: [0, midH, 0] };
  else if (name === 'oblique') to = { yaw: -25, pitch: 38, dist: size * 1.4, target: [0, midH, size * 0.04] };
  else if (name === 'low') to = { yaw: 20, pitch: 14, dist: size * 1.05, target: [0, midH, 0] };
  else if (name === 'emitter') {
    const em = pickProfileEm(); if (!em) { toast('Place an emitter first'); return; }
    const p = emWorld(em);
    const az = em.antType === 'dir' ? em.az : (Math.atan2(-p[0], p[2]) / D2R + 180 + 360) % 360; // look toward the area centre
    const look = size * 0.3, fx = Math.sin(az * D2R), fz = -Math.cos(az * D2R);
    to = { yaw: az, pitch: 22, dist: look * 1.35, target: [p[0] + fx * look * 0.55, p[1] * V3.exag, p[2] + fz * look * 0.55] };
  }
  if (!to) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (instant || reduce) { Object.assign(V3, to); V3.anim = null; }
  else V3.anim = { t0: performance.now(), ms: 900, from: { yaw: V3.yaw, pitch: V3.pitch, dist: V3.dist, target: V3.target.slice() }, to };
  draw3d();
}
function setView3d(on) {
  if (on) {
    try { if (!ensure3d(true)) { toast('3D needs WebGL, which this browser has turned off'); return; } }
    catch (e) { toast('3D view failed to start: ' + e.message, 6000); return; }
    V3.on = true;
    if (!V3.shown) { V3.shown = true; viewPreset('oblique', true); viewPreset('oblique', true); }
    if (S.tool !== 'pan') setTool('pan');
  } else V3.on = false;
  document.body.classList.toggle('is3d', V3.on);
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', (b.dataset.v === '3d') === V3.on));
  $('readoutText').innerHTML = V3.on ? '<span>3D view. Drag to rotate and tilt, right-drag or Shift-drag to pan, scroll to zoom. Edit emitters in 2D.</span>' : '<span>Move the cursor over the map</span>';
  if (V3.on) draw3d(); else draw();
}
function refresh3d() { if (!V3.on) return; try { ensure3d(false); } catch (e) { console.warn(e); } draw3d(); }

// interaction
let d3 = null;
cv3.addEventListener('contextmenu', e => e.preventDefault());
cv3.addEventListener('pointerdown', ev => {
  cv3.setPointerCapture(ev.pointerId); V3.anim = null;
  d3 = { x: ev.clientX, y: ev.clientY, pan: ev.button === 2 || ev.shiftKey || ev.button === 1 };
});
cv3.addEventListener('pointermove', ev => {
  if (!d3) return;
  const dx = ev.clientX - d3.x, dy = ev.clientY - d3.y; d3.x = ev.clientX; d3.y = ev.clientY;
  if (d3.pan) {
    const k = V3.dist * 0.0018, y = V3.yaw * D2R;
    const rx = Math.cos(y), rz = Math.sin(y), fx = Math.sin(y), fz = -Math.cos(y);
    V3.target[0] -= (dx * rx - dy * fx) * k; V3.target[2] -= (dx * rz - dy * fz) * k;
  } else { V3.yaw = (V3.yaw + dx * 0.35) % 360; V3.pitch = clamp(V3.pitch + dy * 0.25, 3, 89.5); }
  draw3d();
});
cv3.addEventListener('pointerup', () => { d3 = null; });
cv3.addEventListener('wheel', ev => { ev.preventDefault(); V3.anim = null; V3.dist = clamp(V3.dist * Math.exp(ev.deltaY * 0.0012), 0.2, 2000); draw3d(); }, { passive: false });
cv3.addEventListener('dblclick', () => viewPreset('oblique'));
