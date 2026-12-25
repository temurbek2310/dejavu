// Offline light baker: path traces three light groups (window, hall lamp, candle)
// into one RGB lightmap plus per-vertex irradiance, using the real scene geometry.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import os from 'node:os'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { buildStatic, buildRects, rectGeometry, buildDoor } from '../src/geometry.js';
import { outerGeo, innerGeo, waterGeo } from '../src/glass.js';
import { TOP, ROOM, WIN, LAMP, CANDLE, GLASS, HALL } from '../src/layout.js';

const Q = +(process.env.Q || 1), SPT = Math.round(144 * Q), SPV = Math.round(200 * Q), PHOTONS = Math.round(16e6 * Q);

// ---------- compact BVH ----------
function makeBVH(P, I) {
  const n = I.length / 3, idx = new Uint32Array(n), C = new Float32Array(n * 3), B = new Float32Array(n * 6);
  for (let t = 0; t < n; t++) { idx[t] = t; for (let k = 0; k < 3; k++) { const a = P[I[t * 3] * 3 + k], b = P[I[t * 3 + 1] * 3 + k], c = P[I[t * 3 + 2] * 3 + k]; B[t * 6 + k] = Math.min(a, b, c) - 1e-6; B[t * 6 + 3 + k] = Math.max(a, b, c) + 1e-6; C[t * 3 + k] = (a + b + c) / 3; } }
  const bb = [], meta = [];
  const build = (s, e) => {
    const id = meta.length / 2; meta.push(0, 0); const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = s; i < e; i++) { const t = idx[i]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], B[t * 6 + k]); b[k + 3] = Math.max(b[k + 3], B[t * 6 + 3 + k]); c[k] = Math.min(c[k], C[t * 3 + k]); c[k + 3] = Math.max(c[k + 3], C[t * 3 + k]); } }
    for (let k = 0; k < 6; k++) bb[id * 6 + k] = b[k];
    if (e - s <= 4) { meta[id * 2] = -s - 1; meta[id * 2 + 1] = e - s; return id; }
    let best = 1e18, bk = -1, bs = 0; const NB = 14;
    for (let k = 0; k < 3; k++) {
      const ex = c[k + 3] - c[k]; if (ex < 1e-9) continue;
      const cnt = new Array(NB).fill(0), bx = Array.from({ length: NB }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
      for (let i = s; i < e; i++) { const t = idx[i], q = Math.min(NB - 1, (C[t * 3 + k] - c[k]) / ex * NB | 0); cnt[q]++; const z = bx[q]; for (let j = 0; j < 3; j++) { z[j] = Math.min(z[j], B[t * 6 + j]); z[j + 3] = Math.max(z[j + 3], B[t * 6 + 3 + j]); } }
      const area = z => { const x = z[3] - z[0], y = z[4] - z[1], w = z[5] - z[2]; return x < 0 ? 0 : x * y + y * w + w * x; };
      const R = []; let a = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], m = 0;
      for (let q = NB - 1; q > 0; q--) { for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], bx[q][j]); a[j + 3] = Math.max(a[j + 3], bx[q][j + 3]); } m += cnt[q]; R[q] = area(a) * m; }
      a = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; m = 0;
      for (let q = 0; q < NB - 1; q++) { for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], bx[q][j]); a[j + 3] = Math.max(a[j + 3], bx[q][j + 3]); } m += cnt[q]; const cost = area(a) * m + R[q + 1]; if (m && m < e - s && cost < best) { best = cost; bk = k; bs = c[k] + ex * (q + 1) / NB; } }
    }
    let mid;
    if (bk < 0) mid = (s + e) >> 1;
    else { let i = s, j = e - 1; while (i <= j) { if (C[idx[i] * 3 + bk] < bs) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t; } } mid = i; if (mid === s || mid === e) mid = (s + e) >> 1; }
    build(s, mid); const r = build(mid, e); meta[id * 2] = r; meta[id * 2 + 1] = 0; return id;
  };
  build(0, n);
  const V = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) { const t = idx[i]; for (let k = 0; k < 3; k++) { const a = P[I[t * 3] * 3 + k]; V[i * 9 + k] = a; V[i * 9 + 3 + k] = P[I[t * 3 + 1] * 3 + k] - a; V[i * 9 + 6 + k] = P[I[t * 3 + 2] * 3 + k] - a; } }
  return { bb: new Float32Array(bb), meta: new Int32Array(meta), V, idx };
}
const share = o => { for (const k in o) if (ArrayBuffer.isView(o[k])) { const s = new SharedArrayBuffer(o[k].byteLength), a = new o[k].constructor(s); a.set(o[k]); o[k] = a; } return o; };
const st = new Int32Array(96); let hT, hI, hU, hV;
function trace(b, ox, oy, oz, dx, dy, dz, tmax, any) {
  const { bb, meta, V } = b, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 0; st[sp++] = 0; hT = tmax; hI = -1;
  while (sp) {
    const id = st[--sp], o = id * 6;
    let a = (bb[o] - ox) * ix, c = (bb[o + 3] - ox) * ix, lo = a < c ? a : c, hi = a < c ? c : a;
    a = (bb[o + 1] - oy) * iy; c = (bb[o + 4] - oy) * iy; if (a < c) { if (a > lo) lo = a; if (c < hi) hi = c; } else { if (c > lo) lo = c; if (a < hi) hi = a; }
    a = (bb[o + 2] - oz) * iz; c = (bb[o + 5] - oz) * iz; if (a < c) { if (a > lo) lo = a; if (c < hi) hi = c; } else { if (c > lo) lo = c; if (a < hi) hi = a; }
    if (!(hi >= lo) || hi < 0 || lo > hT) continue;
    const m = meta[id * 2];
    if (m < 0) {
      for (let i = -m - 1, e = i + meta[id * 2 + 1]; i < e; i++) {
        const q = i * 9, e1x = V[q + 3], e1y = V[q + 4], e1z = V[q + 5], e2x = V[q + 6], e2y = V[q + 7], e2z = V[q + 8];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-14 && det < 1e-14) continue; const inv = 1 / det, tx = ox - V[q], ty = oy - V[q + 1], tz = oz - V[q + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-6 && t < hT) { hT = t; hI = i; hU = u; hV = v; if (any) return true; }
      }
    } else { st[sp++] = m; st[sp++] = id + 1; }
  }
  return hI >= 0;
}

let seed = 1; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const PX = ROOM.x0 - .16, PZ0 = WIN.z0 - .03, PZ1 = WIN.z1 + .03, PY0 = WIN.y0 - .03, PY1 = WIN.y1 + .03, PA = (PZ1 - PZ0) * (PY1 - PY0);
const sky = dy => .22 + .78 * smooth(-.15, .55, dy);  // dim ground, brighter sky; dy is direction toward the sky

const E = [0, 0, 0];
function direct(S, x, y, z, nx, ny, nz, u, v, top) {
  E[0] = E[1] = E[2] = 0;
  const vis = (dx, dy, dz, d) => {
    if (top && Math.hypot(x - GLASS.x, z - GLASS.z) < .5 && trace(S.glass, x, y + 2e-4, z, dx, dy, dz, d, true)) return 0;
    return trace(S.bvh, x, y, z, dx, dy, dz, d - 2e-3, true) ? 0 : 1;
  };
  let dx = PX - x, dy = PY0 + (PY1 - PY0) * v - y, dz = PZ0 + (PZ1 - PZ0) * u - z, d = Math.hypot(dx, dy, dz); dx /= d; dy /= d; dz /= d;
  let c = dx * nx + dy * ny + dz * nz;
  if (c > 0 && dx < 0 && x > ROOM.x0 - .13 && vis(dx, dy, dz, d)) E[0] = c * -dx * PA / (d * d) * sky(dy);
  const a = rnd() * 6.2832, q = rnd() * 2 - 1, s = Math.sqrt(1 - q * q);
  dx = LAMP.x + LAMP.r * .8 * s * Math.cos(a) - x; dy = LAMP.y + LAMP.r * .8 * q - y; dz = LAMP.z + LAMP.r * .8 * s * Math.sin(a) - z; d = Math.hypot(dx, dy, dz); dx /= d; dy /= d; dz /= d;
  c = dx * nx + dy * ny + dz * nz; if (c > 0 && vis(dx, dy, dz, d)) E[1] = c / (d * d);
  dx = CANDLE.x + (rnd() - .5) * .006 - x; dy = CANDLE.flame + .004 + (rnd() - .5) * .016 - y; dz = CANDLE.z + (rnd() - .5) * .006 - z; d = Math.hypot(dx, dy, dz); dx /= d; dy /= d; dz /= d;
  c = dx * nx + dy * ny + dz * nz; if (c > 0 && vis(dx, dy, dz, d)) E[2] = Math.min(c / (d * d), 4e3);
}
const D = [0, 0, 0];
function cosDir(nx, ny, nz, u, v) {
  const r = Math.sqrt(u), a = 6.283185307 * v, s = nz >= 0 ? 1 : -1, k = -1 / (s + nz), b = nx * ny * k, lx = r * Math.cos(a), ly = r * Math.sin(a), lz = Math.sqrt(Math.max(0, 1 - u));
  D[0] = (1 + s * nx * nx * k) * lx + b * ly + nx * lz; D[1] = s * b * lx + (s + ny * ny * k) * ly + ny * lz; D[2] = -s * nx * lx - ny * ly + nz * lz;
}
// out: direct rgb, indirect rgb. Indirect is averaged in six buckets and the brightest is dropped, which removes fireflies
const BK = new Float64Array(18);
function gather(S, px, py, pz, nx, ny, nz, N, thin, jit, top, out) {
  out.fill(0); BK.fill(0); const s1 = rnd(), s2 = rnd(), s3 = rnd(), s4 = rnd();
  for (let i = 0; i < N; i++) {
    const g = thin && rnd() < thin ? -1 : 1, NX = nx * g, NY = ny * g, NZ = nz * g;
    let x = px + NX * 2e-4, y = py + NY * 2e-4, z = pz + NZ * 2e-4;
    if (jit) { const a = rnd() - .5, b = rnd() - .5; x += jit[0] * a + jit[3] * b; y += jit[1] * a + jit[4] * b; z += jit[2] * a + jit[5] * b; }
    const u = (s1 + i * .7548776662) % 1, v = (s2 + i * .5698402910) % 1;
    direct(S, x, y, z, NX, NY, NZ, u, v, top); out[0] += E[0]; out[1] += E[1]; out[2] += E[2];
    cosDir(NX, NY, NZ, (s3 + i * .7548776662) % 1, (s4 + i * .5698402910) % 1);
    let dx = D[0], dy = D[1], dz = D[2], w = 1; const bk = (i % 6) * 3;
    for (let b = 0; b < 4; b++) {
      if (!trace(S.bvh, x, y, z, dx, dy, dz, 50, false)) break;
      const t = S.bvh.idx[hI], o = hI * 9, V = S.bvh.V; let ax = V[o + 4] * V[o + 8] - V[o + 5] * V[o + 7], ay = V[o + 5] * V[o + 6] - V[o + 3] * V[o + 8], az = V[o + 3] * V[o + 7] - V[o + 4] * V[o + 6]; const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
      if (ax * dx + ay * dy + az * dz > 0) { ax = -ax; ay = -ay; az = -az; }
      x += dx * hT + ax * 3e-4; y += dy * hT + ay * 3e-4; z += dz * hT + az * 3e-4;
      w *= S.alb[t]; direct(S, x, y, z, ax, ay, az, rnd(), rnd(), false);
      // irradiance E at the hit gives radiance albedo*E/pi; cosine sampling multiplies by pi
      BK[bk] += Math.min(1, w * E[0]); BK[bk + 1] += Math.min(z > 4.3 ? 4 : .5, w * E[1]); BK[bk + 2] += Math.min(40, w * E[2]);
      if (b > 1) { if (rnd() > .7) break; w /= .7; }
      cosDir(ax, ay, az, rnd(), rnd()); dx = D[0]; dy = D[1]; dz = D[2];
    }
  }
  for (let k = 0; k < 3; k++) { out[k] /= N; let s = 0, m = 0; for (let b = 0; b < 6; b++) { const q = BK[b * 3 + k]; s += q; if (q > m) m = q; } const rest = (s - m) / 5; out[k + 3] = (rest * 5 + Math.min(m, rest * 1.7)) / N; }
}

function photons(S, grp, count, tex, W, r) {         // caustics of the water glass on the table top
  const IOR = [1, 1.5, 1.333], hc = TOP + GLASS.h / 2, R = Math.hypot(GLASS.h / 2, GLASS.r1) * 1.02;
  const area = (r.lu / r.w) * (r.lv / r.h);
  for (let i = 0; i < count; i++) {
    let x, y, z, fl;
    if (grp === 0) { x = PX; y = PY0 + (PY1 - PY0) * rnd(); z = PZ0 + (PZ1 - PZ0) * rnd(); fl = PA; }
    else { x = CANDLE.x + (rnd() - .5) * .006; y = CANDLE.flame + .004 + (rnd() - .5) * .016; z = CANDLE.z + (rnd() - .5) * .006; fl = 1; }
    let dx = GLASS.x - x, dy = hc - y, dz = GLASS.z - z; const d = Math.hypot(dx, dy, dz), cm = Math.sqrt(1 - (R / d) ** 2), om = 6.2832 * (1 - cm);
    dx /= d; dy /= d; dz /= d; const ct = 1 - rnd() * (1 - cm), sn = Math.sqrt(1 - ct * ct), a = rnd() * 6.2832;
    let ux = dz, uz = -dx, ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; const vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux;
    let X = dx * ct + (ux * Math.cos(a) + vx * Math.sin(a)) * sn, Y = dy * ct + vy * Math.sin(a) * sn, Z = dz * ct + (uz * Math.cos(a) + vz * Math.sin(a)) * sn;
    if (!trace(S.glass, x, y, z, X, Y, Z, 20, false)) continue;
    if (trace(S.bvh, x, y, z, X, Y, Z, hT - 1e-3, true)) continue;
    if (grp === 0) fl *= X * sky(-Y); fl *= om / count;
    let ok = true;
    for (let b = 0; b < 14; b++) {
      if (!trace(S.glass, x, y, z, X, Y, Z, 5, false)) break;
      const t = S.glass.idx[hI], u = hU, v = hV, I = S.gI, N = S.gN, w = 1 - u - v, h = hT; let n = [0, 0, 0];
      for (let k = 0; k < 3; k++) n[k] = N[I[t * 3] * 3 + k] * w + N[I[t * 3 + 1] * 3 + k] * u + N[I[t * 3 + 2] * 3 + k] * v;
      const l = Math.hypot(...n); n = n.map(q => q / l); x += X * h; y += Y * h; z += Z * h;
      const skin = S.gM[t]; let c = X * n[0] + Y * n[1] + Z * n[2]; const against = c < 0; // travelling against the outward normal
      const wet = y < TOP + GLASS.water + 1e-4; let n1, n2;
      if (skin === 0) { n1 = against ? 0 : 1; n2 = 1 - n1; } else if (skin === 1) { const f = wet ? 2 : 0; n1 = against ? f : 1; n2 = against ? 1 : f; } else { n1 = against ? 0 : 2; n2 = 2 - n1; }
      if (c > 0) { n = n.map(q => -q); c = -c; } const e = IOR[n1] / IOR[n2], k = 1 - e * e * (1 - c * c);
      let R0 = ((IOR[n1] - IOR[n2]) / (IOR[n1] + IOR[n2])) ** 2; const cc = e > 1 ? Math.sqrt(Math.max(0, k)) : -c, F = k < 0 ? 1 : R0 + (1 - R0) * (1 - cc) ** 5;
      if (rnd() < F) { X -= 2 * c * n[0]; Y -= 2 * c * n[1]; Z -= 2 * c * n[2]; } else { const q = -e * c - Math.sqrt(k); X = e * X + q * n[0]; Y = e * Y + q * n[1]; Z = e * Z + q * n[2]; }
      const m = Math.hypot(X, Y, Z); X /= m; Y /= m; Z /= m; x += X * 2e-6; y += Y * 2e-6; z += Z * 2e-6; if (b === 13) ok = false;
    }
    if (!ok || Y >= 0) continue; const h = (TOP - y) / Y; if (h < -1e-3) continue; const hh = Math.max(h, 0);
    if (hh > .02 && trace(S.bvh, x, y, z, X, Y, Z, hh - 1e-3, true)) continue;
    const tx = (x + X * hh - r.o[0]) / r.lu * r.w - .5, ty = (z + Z * hh - r.o[2]) / r.lv * r.h - .5, i0 = Math.floor(tx), j0 = Math.floor(ty), fx = tx - i0, fy = ty - j0;
    for (const [q, p, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const I = i0 + q, J = j0 + p; if (I >= 0 && J >= 0 && I < r.w && J < r.h) tex[((J * r.w) + I) * 3 + grp] += fl * k / area; }
  }
}

if (!isMainThread) {
  const S = workerData, out = new Float64Array(6);
  parentPort.on('message', m => {
    if (m === 'end') process.exit(0);
    seed = m.seed * 7919 + 13;
    if (m.kind === 'v') for (let i = m.a; i < m.b; i++) { gather(S, S.vp[i * 3], S.vp[i * 3 + 1], S.vp[i * 3 + 2], S.vn[i * 3], S.vn[i * 3 + 1], S.vn[i * 3 + 2], SPV, S.vt[i], null, false, out); for (let k = 0; k < 3; k++) S.vo[i * 3 + k] = out[k] + out[k + 3]; }
    if (m.kind === 't') {
      const r = S.rects[m.r], ju = r.U.map(q => q / r.w), jv = r.V.map(q => q / r.h), jit = [...ju, ...jv];
      for (let i = 0; i < r.w; i++) {
        const u = (i + .5) / r.w, v = (m.j + .5) / r.h; if (r.hole && u * r.lu > r.hole[0] && u * r.lu < r.hole[2] && v * r.lv > r.hole[1] && v * r.lv < r.hole[3]) continue;
        gather(S, r.o[0] + r.U[0] * u + r.V[0] * v, r.o[1] + r.U[1] * u + r.V[1] * v, r.o[2] + r.U[2] * u + r.V[2] * v, ...r.n, SPT, 0, jit, r.name === 'top', out);
        const p = ((r.y + m.j) * S.W + r.x + i) * 3; for (let k = 0; k < 3; k++) { S.td[p + k] = out[k]; S.ti[p + k] = out[k + 3]; }
      }
    }
    if (m.kind === 'p') { const r = S.rects.find(q => q.name === 'top'), t = new Float32Array(r.w * r.h * 3); photons(S, m.g, m.n, t, S.W, r); parentPort.postMessage({ caustic: t, f: 1 / m.of }); return; }
    parentPort.postMessage(0);
  });
} else {
  const t0 = Date.now(), stat = buildStatic(), { rects, W, H } = buildRects(), P = [], I = [], alb = [], vp = [], vn = [], vt = [];
  const occ = (g, a) => { const o = P.length / 3; for (const q of g.attributes.position.array) P.push(q); for (const q of g.index.array) I.push(q + o); for (let i = 0; i < g.index.count / 3; i++) alb.push(a); };
  for (const s of stat) { if (!s.noOcc) occ(s.g, s.albedo); const p = s.g.attributes.position.array, n = s.g.attributes.normal.array; for (const q of p) vp.push(q); for (const q of n) vn.push(q); for (let i = 0; i < p.length / 3; i++) vt.push(s.thin || 0); }
  const door = buildDoor(); // baked shut for the window and candle; it never shades the hall lamp here
  const dp = door.attributes.position; const doorStart = vp.length / 3; for (const q of dp.array) vp.push(q); for (const q of door.attributes.normal.array) vn.push(q); for (let i = 0; i < dp.count; i++) vt.push(0);
  for (const r of rects) occ(rectGeometry(r, W, H), r.albedo);
  const gs = [outerGeo(), innerGeo(), waterGeo()], gP = [], gN = [], gI = [], gM = []; gs.forEach((g, k) => { const o = gP.length / 3; gP.push(...g.attributes.position.array); gN.push(...g.attributes.normal.array); for (const i of g.index.array) gI.push(i + o); for (let i = 0; i < g.index.count / 3; i++) gM.push(k); });
  const nv = vp.length / 3;
  const S = share({ alb: Float32Array.from(alb), vp: Float32Array.from(vp), vn: Float32Array.from(vn), vt: Float32Array.from(vt), vo: new Float32Array(nv * 3), td: new Float32Array(W * H * 3), ti: new Float32Array(W * H * 3), gN: Float32Array.from(gN), gI: Uint32Array.from(gI), gM: Uint8Array.from(gM) });
  S.bvh = share(makeBVH(P, I)); S.glass = share(makeBVH(gP, gI)); S.rects = rects; S.W = W; S.H = H;
  console.log('scene', nv, 'verts', I.length / 3, 'tris; setup', Date.now() - t0, 'ms');
  const jobs = []; let sd = 1; const T = Math.max(1, os.cpus().length - 1), PN = T * 2;
  for (const g of [0, 2]) for (let i = 0; i < PN; i++) jobs.push({ kind: 'p', g, n: Math.round(PHOTONS / PN), of: PN, seed: sd++ });
  rects.forEach((r, k) => { for (let j = 0; j < r.h; j++) jobs.push({ kind: 't', r: k, j, seed: sd++ }); });
  for (let a = 0; a < nv; a += 400) jobs.push({ kind: 'v', a, b: Math.min(nv, a + 400), seed: sd++ });
  const top = rects.find(r => r.name === 'top'), ca = new Float32Array(top.w * top.h * 3); let next = 0, done = 0;
  await new Promise(res => { for (let i = 0; i < T; i++) { const w = new Worker(new URL(import.meta.url), { workerData: S }); const go = () => next < jobs.length ? w.postMessage(jobs[next++]) : w.postMessage('end'); w.on('message', m => { if (m.caustic) for (let i = 0; i < ca.length; i++) ca[i] += m.caustic[i] * m.f; if (++done % 400 === 0) console.log(done + '/' + jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + 's'); if (done === jobs.length) res(); go(); }); w.on('error', e => { console.error(e); process.exit(1); }); go(); } });

  const lm = new Float32Array(W * H * 3);
  for (const r of rects) {                             // smooth only the indirect part, then add direct and caustics
    const inHole = (i, j) => { if (!r.hole) return false; const u = (i + .5) / r.w * r.lu, v = (j + .5) / r.h * r.lv; return u > r.hole[0] && u < r.hole[2] && v > r.hole[1] && v < r.hole[3]; };
    let src = S.ti; for (let pass = 0; pass < 3; pass++) { const dst = new Float32Array(W * H * 3);
      for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) for (let k = 0; k < 3; k++) { const c = src[((r.y + j) * W + r.x + i) * 3 + k]; let a = 0, w = 0;
        for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const x = i + p, y = j + q; if (x < 0 || y < 0 || x >= r.w || y >= r.h || inHole(x, y)) continue; const s = src[((r.y + y) * W + r.x + x) * 3 + k], d = (s - c) / (c * .35 + 1e-4), g = Math.exp(-(p * p + q * q) / 4 - d * d); a += s * g; w += g; } dst[((r.y + j) * W + r.x + i) * 3 + k] = w ? a / w : 0; } src = dst; }
    for (let j = -2; j < r.h + 2; j++) for (let i = -2; i < r.w + 2; i++) { const x = Math.min(r.w - 1, Math.max(0, i)), y = Math.min(r.h - 1, Math.max(0, j)), s = ((r.y + y) * W + r.x + x) * 3, d = ((r.y + j) * W + r.x + i) * 3; for (let k = 0; k < 3; k++) lm[d + k] = S.td[s + k] + src[s + k] + (r === top ? ca[(y * r.w + x) * 3 + k] : 0); }
  }
  const half = v => { if (!(v > 0)) return 0; v = Math.min(v, 65000); let e = Math.floor(Math.log2(v)); if (e < -14) return Math.round(v / 2 ** -24); let m = Math.round((v / 2 ** e - 1) * 1024); if (m === 1024) { m = 0; e++; } return (e + 15) << 10 | m; };
  const a = new Uint16Array(4 + W * H * 3 + nv * 3); a[0] = W; a[1] = H; a[2] = nv & 65535; a[3] = nv >> 16; for (let i = 0; i < lm.length; i++) a[4 + i] = half(lm[i]); for (let i = 0; i < nv * 3; i++) a[4 + lm.length + i] = half(S.vo[i]);
  // store as two byte planes: compresses better
  const by = new Uint8Array(a.buffer), pl = new Uint8Array(by.length); for (let i = 0; i < a.length; i++) { pl[i] = by[i * 2]; pl[a.length + i] = by[i * 2 + 1]; }
  const z = zlib.gzipSync(pl, { level: 9 }); fs.writeFileSync('src/light.bin.gz', z);
  // quick look
  const M = [9, 60, .12]; for (let k = 0; k < 3; k++) { const px = Buffer.alloc(W * H); for (let i = 0; i < W * H; i++) px[i] = Math.min(255, 255 * Math.pow(Math.min(1, lm[i * 3 + k] * [1.6, 12, .05][k]), .4545)); if (process.env.LOOK) fs.writeFileSync(`tools/lm${k}.pgm`, Buffer.concat([Buffer.from(`P5\n${W} ${H}\n255\n`), px])); }
  console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's', (z.length / 1e6).toFixed(2) + ' MB', W, H); process.exit(0);
}
