import * as THREE from 'three';
import { TOP, TABLE, ROOM, HALL, DOOR, WIN, LAMP, MIRROR, VASE, PEND, CUP, CANDLE } from './layout.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---------- builders ----------
export function surf(fn, nu, nv, closeU = false) {
  const p = [], uv = [], idx = [], v = V3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    fn(i / nu, j / nv, v); p.push(v.x, v.y, v.z); uv.push(i / nu, j / nv);
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (closeU) {                                    // weld normals along the seam
    const n = g.attributes.normal;
    for (let j = 0; j <= nv; j++) {
      const a = j * w, b = a + nu;
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}

// profile: [r, y] control points; smooth curve through them, sharp where a point is doubled
export function lathe(profile, seg = 72, dens = 6) {
  const runs = [[]];
  profile.forEach((p, i) => {
    runs[runs.length - 1].push(new THREE.Vector2(p[0], p[1]));
    if (i && i < profile.length - 1 && p[2]) runs.push([new THREE.Vector2(p[0], p[1])]);
  });
  const gs = runs.filter(r => r.length > 1).map(r => {
    const pts = r.length === 2 ? Array.from({ length: 7 }, (_, i) => r[0].clone().lerp(r[1], i / 6))
      : new THREE.SplineCurve(r).getPoints((r.length - 1) * dens);
    pts.forEach(p => { p.x = Math.max(p.x, 0); });
    return surf((u, v, o) => {
      const k = Math.min(pts.length - 1, Math.round(v * (pts.length - 1))), a = -u * Math.PI * 2;
      o.set(pts[k].x * Math.cos(a), pts[k].y, pts[k].x * Math.sin(a));
    }, seg, pts.length - 1, true);
  });
  gs.forEach(g => {                                 // poles have no usable normal
    const n = g.attributes.normal, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 1e-6) {
      const s = Math.sign(n.getY((i + 73) % p.count)) || 1; n.setXYZ(i, 0, s, 0);
    }
  });
  return merge(gs);
}

export function sweep(points, rad, nT = 60, nR = 14, cap = true) {
  const c = new THREE.CatmullRomCurve3(points), f = c.computeFrenetFrames(nT, false), pt = V3();
  const g = surf((u, v, o) => {
    const k = Math.round(v * nT), r = rad(v), a = u * Math.PI * 2;
    const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
    c.getPointAt(k / nT, pt);
    o.copy(pt).addScaledVector(f.normals[k], Math.cos(a) * rx).addScaledVector(f.binormals[k], Math.sin(a) * ry);
  }, nR, nT, true);
  return g;
}

export function box(x0, y0, z0, x1, y1, z1, r = 0.002, step = 0.06, skip = {}) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], gs = [];
  r = Math.min(r, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01);
  const ax = i => {
    const a = lo[i], b = hi[i], n = Math.max(1, Math.round((b - a - 2 * r) / step)), o = [a, a + r * .42, a + r];
    for (let k = 1; k < n; k++) o.push(a + r + (b - a - 2 * r) * k / n);
    o.push(b - r, b - r * .42, b); return o;
  };
  const A = [ax(0), ax(1), ax(2)];
  for (let i = 0; i < 3; i++) for (const s of [0, 1]) {
    if (skip['xyz'[i] + s]) continue;
    const u = (i + 1) % 3, v = (i + 2) % 3, U = A[u], W = A[v], p = [], n = [], uv = [], idx = [];
    for (const b of W) for (const a of U) {
      const q = [0, 0, 0]; q[i] = s ? hi[i] : lo[i]; q[u] = a; q[v] = b;
      const c = q.map((t, k) => Math.min(hi[k] - r, Math.max(lo[k] + r, t))), d = q.map((t, k) => t - c[k]);
      const l = Math.hypot(...d) || 1;
      p.push(...c.map((t, k) => t + d[k] / l * r)); n.push(...d.map(t => t / l));
      uv.push(...(i === 0 ? [q[2], q[1]] : i === 1 ? [q[0], q[2]] : [q[0], q[1]]));
    }
    const w = U.length;
    for (let b = 0; b < W.length - 1; b++) for (let a = 0; a < w - 1; a++) {
      const k = b * w + a;
      s ? idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w) : idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); gs.push(g);
  }
  return merge(gs);
}

export function merge(gs) {
  const P = [], N = [], U = [], I = []; let o = 0;
  for (const g of gs) {
    for (const x of g.attributes.position.array) P.push(x); for (const x of g.attributes.normal.array) N.push(x); for (const x of g.attributes.uv.array) U.push(x);
    for (const i of g.index.array) I.push(i + o); o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); return g;
}
const move = (g, x, y, z) => g.translate(x, y, z);

// picture-frame moulding with mitred corners; prof: [inset, height] from outer edge
function moulding(x0, y0, x1, y1, z, prof, dir = 1, sides = 'btlr', step = 0.03) {
  const gs = [], C = { b: [[x0, y0], [x1, y0], [1, 1], [-1, 1]], t: [[x1, y1], [x0, y1], [-1, -1], [1, -1]], l: [[x0, y1], [x0, y0], [1, -1], [1, 1]], r: [[x1, y0], [x1, y1], [-1, 1], [-1, -1]] };
  for (const s of sides) {
    const [a, b, da, db] = C[s], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / step);
    for (let k = 0; k < prof.length - 1; k++) {     // each facet keeps its own crisp edge
      const [p, q] = [prof[k], prof[k + 1]];
      const g = surf((u, v, o) => {
        const d = p[0] + (q[0] - p[0]) * v, h = p[1] + (q[1] - p[1]) * v;
        const ax = a[0] + da[0] * d, ay = a[1] + da[1] * d, bx = b[0] + db[0] * d, by = b[1] + db[1] * d;
        o.set(ax + (bx - ax) * u, ay + (by - ay) * u, z + h * dir);
      }, n, 1);
      const P = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < P.count; i++) uv.setXY(i, uv.getX(i) * L, k * .01 + uv.getY(i) * .01);
      if (dir < 0) flip(g);
      gs.push(g);
    }
  }
  return merge(gs);
}
function flip(g) {
  const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  const n = g.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] *= -1; return g;
}

// ---------- tulips ----------
function petal(az, open, len, wid, seed, layer) {
  return (u, v, o) => {
    const s = u * 2 - 1, t = Math.pow(v, 0.92);
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.90 * Math.pow(t, 0.80))), 0.62) * (1 - 0.22 * ss(.75, 1, t));
    const belly = 0.0035 + 0.0215 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5);
    let r = belly + open * (0.030 * t * t * t + 0.008 * t) - (1 - open) * 0.012 * ss(.45, 1, t) + layer * 0.0022 * ss(0, .3, t);
    let y = len * (t - open * 0.17 * t * t * t);
    const a = s * w / Math.max(0.011, r * 0.9 + 0.004);
    r += -0.0032 * s * s * ss(.1, .6, t) + 0.0012 * Math.sin(s * 5 + seed * 7 + t * 6) * t * t;
    y += (-0.004 * s * s + 0.0016 * Math.sin(s * 9 + seed * 3)) * t * t + 0.004 * (1 - Math.abs(s)) * ss(.8, 1, t);
    r += 0.0008 * Math.exp(-s * s * 60) * (1 - t);   // mid-rib
    o.set(Math.cos(az + a) * r, y, Math.sin(az + a) * r);
  };
}
function bloom(pos, dir, open, len, seed, gone = -1) {
  const gs = [], q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize());
  for (let i = 0; i < 6; i++) {
    if (i === gone) continue;
    const inner = i % 2, az = i * Math.PI / 3 + seed;
    const g = surf(petal(az, open * (inner ? .82 : 1.05), len * (inner ? 1 : .96), 0.0225, seed + i, inner ? 0 : 1), 18, 26);
    gs.push(g);
  }
  const g = merge(gs); g.applyQuaternion(q); g.translate(pos.x, pos.y, pos.z);
  const pi = lathe([[0, 0], [.0032, .001], [.0036, .010], [.003, .018], [.0045, .021], [.003, .0235], [0, .024]], 16, 3);
  pi.applyQuaternion(q); pi.translate(pos.x, pos.y, pos.z);
  return [g, pi];
}
function leaf(pts, w, twist) {
  const c = new THREE.CatmullRomCurve3(pts), T = V3(), P = V3(), side = V3(), up = V3();
  return surf((u, v, o) => {
    const s = u * 2 - 1; c.getPointAt(v, P); c.getTangentAt(v, T);
    side.set(Math.cos(twist + v * 1.1), 0, Math.sin(twist + v * 1.1)); side.addScaledVector(T, -side.dot(T)).normalize();
    up.crossVectors(T, side);
    const ww = w * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * v)), .8) * (1 - .15 * v);
    o.copy(P).addScaledVector(side, s * ww).addScaledVector(up, (s * s * .55 + .06 * Math.sin(v * 14 + s * 2)) * ww);
  }, 14, 44);
}
export const LOOSE = { from: [-0.302, 1.176, 0.315], to: [-0.285, TOP + 0.0012, 0.372] };
export function loosePetal() {                    // lies in xz, about 5 cm long
  return surf((u, v, o) => {
    const s = u * 2 - 1, w = 0.0185 * Math.pow(Math.sin(Math.PI * (0.07 + 0.93 * Math.pow(v, .8))), .62);
    const z = (v - .5) * .052;
    o.set(s * w, 0.0085 * s * s * (0.35 + .65 * Math.sin(v * 3.1)) + 0.010 * Math.pow(Math.abs(v - .45) * 1.8, 2) + .0008 * Math.sin(s * 8 + v * 5), z);
  }, 18, 26);
}

export function marbleGeo(r) { return new THREE.SphereGeometry(r, 40, 28); }

// ---------- everything that never moves ----------
export function buildStatic() {
  const out = [];
  const add = (name, mat, g, albedo, o = {}) => out.push({ name, mat, g, albedo, ...o });
  const { x0, x1, z0, z1 } = TABLE;

  // sideboard
  const e = 0.006;
  add('boardEdge', 'wood', box(x0, TOP - .032, z0, x1, TOP, z1, e, .03, { y1: 1 }), .16);
  const rim = [];                                    // the rounded lip that the skipped top face carried
  rim.push(surf((u, v, o) => { const a = v * Math.PI / 2; o.set(x0 + e + (x1 - x0 - 2 * e) * u, TOP - e + Math.sin(a) * e, z1 - e + Math.cos(a) * e); }, 60, 5));
  add('boardLip', 'wood', rim[0], .16);
  add('body', 'wood', box(x0 + .03, .16, z0, x1 - .03, TOP - .032, z1 - .025, .003, .05), .16);
  const dw = (x1 - x0 - .06 - .05) / 3;
  for (let i = 0; i < 3; i++) {
    const a = x0 + .045 + i * (dw + .01);
    add('drawer' + i, 'wood', box(a, TOP - .19, z1 - .03, a + dw, TOP - .046, z1 - .014, .003, .03), .16);
    const kn = lathe([[0, 0], [.006, 0], [.0045, .006], [.005, .010], [.011, .015], [.0125, .020], [.010, .0245], [0, .026]], 28, 4);
    kn.rotateX(Math.PI / 2); add('knob' + i, 'brass', move(kn, a + dw / 2, TOP - .118, z1 - .014), .5);
  }
  for (const lx of [x0 + .07, x1 - .07]) for (const lz of [.06, z1 - .09])
    add('leg', 'wood', move(lathe([[.012, 0], [.016, .05], [.021, .16]], 16, 4), lx, 0, lz), .16);

  // mirror
  const m = MIRROR, fw = m.frame;
  add('frame', 'gold', moulding(m.x0, m.y0 + .001, m.x1, m.y1, .012, [[0, 0], [0, .030], [.004, .036], [.009, .034], [.012, .030], [.020, .033], [.026, .038], [.029, .037], [.031, .034], [fw, .031]], 1, 'btlr', .02), .45);
  add('mirrorBack', 'void', box(m.x0 + .01, m.y0 + .01, .008, m.x1 - .01, m.y1 - .01, m.z - .003, .001, .2), .02);

  // vase and tulips
  const [vx, vz] = VASE;
  add('vase', 'glaze', move(lathe([[0, .004], [.026, .004], [.030, 0], [.036, .002], [.047, .030], [.053, .062], [.050, .096], [.035, .130], [.0195, .156], [.0160, .180], [.0185, .200], [.0235, .2075], [.0245, .2100], [.0215, .2095], [.0160, .200], [.0130, .180], [.015, .150]], 84, 7), vx, TOP, vz), .12);
  const Y = TOP + .20;
  const stems = [
    [[vx, Y - .05, vz], [vx + .008, Y + .03, vz + .006], [vx + .055, Y + .115, vz + .035], [vx + .118, Y + .150, vz + .078]],
    [[vx - .004, Y - .05, vz], [vx - .012, Y + .06, vz - .004], [vx - .022, Y + .15, vz - .008], [vx - .018, Y + .215, vz + .002]],
    [[vx, Y - .05, vz + .004], [vx - .03, Y + .03, vz + .02], [vx - .098, Y + .085, vz + .045], [vx - .158, Y + .060, vz + .070]]];
  const opens = [.62, .10, .34], lens = [.056, .058, .054];
  stems.forEach((s, i) => {
    const pts = s.map(p => V3(...p)), c = new THREE.CatmullRomCurve3(pts), end = c.getPointAt(1), d = c.getTangentAt(1);
    if (i === 0) d.lerp(V3(.35, .9, .3), .45);
    add('stem' + i, 'stem', sweep(pts, t => .0030 + .0006 * (1 - t), 44, 12), .22);
    const [b, p] = bloom(end, d, opens[i], lens[i], [.35, 1.1, .2][i], i === 0 ? 0 : -1);
    add('bloom' + i, 'petal', b, .32, { thin: .45, flower: i }); add('pistil' + i, 'pistil', p, .4);
  });
  add('leafA', 'leaf', leaf([V3(vx, Y - .03, vz), V3(vx + .022, Y + .05, vz + .022), V3(vx + .060, Y + .115, vz + .010), V3(vx + .128, Y + .108, vz - .018)], .0165, .9), .2, { thin: .35 });
  add('leafB', 'leaf', leaf([V3(vx, Y - .03, vz), V3(vx - .022, Y + .05, vz - .010), V3(vx - .056, Y + .13, vz - .024), V3(vx - .070, Y + .20, vz - .034)], .0150, 2.6), .2, { thin: .35 });
  add('leafC', 'leaf', leaf([V3(vx, Y - .03, vz), V3(vx - .008, Y + .02, vz + .026), V3(vx - .020, Y + .045, vz + .066), V3(vx - .026, Y + .005, vz + .102)], .0140, 0), .2, { thin: .35 });

  // pendulum stand
  const P = PEND;
  add('pBase', 'ebony', move(lathe([[0, 0], [.040, 0, 1], [.0405, .003], [.038, .0065], [.0395, .010], [.037, .0145], [.028, .0165], [0, .0168]], 72, 5), P.x, TOP, P.z), .05);
  const k = P.hook;
  add('pArch', 'brass', sweep([V3(-.024, .012, -.014), V3(-.026, .09, -.014), V3(-.026, .19, -.013), V3(-.021, .244, -.010), V3(-.010, .268, -.005), V3(0, k + .004, 0), V3(.0035, k - .003, .001)].map(p => p.add(V3(P.x, TOP, P.z))), t => .00235 - .0009 * ss(.7, 1, t), 90, 14), .5);
  add('pCollar', 'brass', move(lathe([[0, 0], [.0075, 0], [.0070, .003], [.0045, .005], [.0040, .010], [0, .011]], 28, 4), P.x - .024, TOP + .0165, P.z - .014), .5);

  // cup, saucer, spoon
  const [cx, cz] = CUP;
  add('saucer', 'china', move(lathe([[0, .0042], [.021, .0042], [.024, .0008], [.0265, 0], [.0285, .0012], [.040, .0062], [.058, .0118], [.0715, .0172], [.0738, .0186], [.0732, .0200], [.0705, .0192], [.056, .0140], [.040, .0092], [.0285, .0072], [.025, .0078], [.022, .0068], [0, .0066]], 96, 5), cx, TOP, cz), .78);
  const cy = TOP + .0068;
  add('cup', 'china', move(lathe([[0, .0030], [.0165, .0030], [.0180, 0], [.0202, .0002], [.0208, .0042], [.0275, .0105], [.0355, .0240], [.0392, .0400], [.0412, .0560], [.0420, .0605], [.0412, .0618], [.0398, .0600], [.0374, .0400], [.0336, .0250], [.0262, .0130], [.0180, .0080], [0, .0070]], 96, 6), cx, cy, cz), .8);
  const hp = [[.0385, .0490], [.0480, .0545], [.0590, .0520], [.0625, .0410], [.0560, .0290], [.0450, .0215], [.0345, .0205]];
  const ang = -.62;                                   // handle turned toward the viewer's right hand
  add('handle', 'china', move(sweep(hp.map(p => V3(p[0] * Math.cos(ang), p[1], -p[0] * Math.sin(ang))), t => [.0021 + .0012 * Math.pow(Math.abs(t - .5) * 2, 3), .0036 + .0022 * Math.pow(Math.abs(t - .5) * 2, 3)], 48, 16), cx, cy, cz), .8);
  add('tea', 'tea', move(surf((u, v, o) => { const r = v * .0388, a = -u * Math.PI * 2; o.set(Math.cos(a) * r, .0508 + .0009 * ss(.92, 1, v), Math.sin(a) * r); }, 48, 14, true), cx, cy, cz), .06);
  const spoon = surf((u, v, o) => {                   // bowl at v=0, handle tip at v=1
    const s = u * 2 - 1, L = .118, z = v * L, b = z / .036;
    let w = b < 1 ? .0108 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(b - .48) / .52, 2.4))) : 0;
    const nk = .0021 + .0030 * ss(.55, 1, v) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, v - .93) / .07, 2)));
    w = Math.max(w, nk * ss(.0, .02, v));
    const dish = b < 1 ? -.0048 * (1 - s * s) * Math.max(0, 1 - Math.pow((b - .48) / .52, 2)) : .0009 * (1 - s * s);
    o.set(s * w, dish + .0075 * ss(.25, .42, v) * (1 - .55 * v) + .0012, z);
  }, 14, 90);
  const under = flip(spoon.clone()); under.translate(0, -.0011, 0);
  const sp = merge([spoon, under]); sp.rotateX(-.075); sp.rotateY(1.22);
  add('spoon', 'silver', move(sp, cx - .066, TOP + .0125, cz + .035), .5);

  // chamberstick and candle
  const C = CANDLE;
  add('stick', 'brass', move(lathe([[0, .0015], [.036, .0015], [.040, 0], [.047, .002], [.0585, .0125], [.0605, .0165], [.0592, .0180], [.0570, .0160], [.046, .0055], [.030, .0040], [.0165, .0052], [.0128, .0110], [.0132, .0180], [.0122, .0270], [.0135, .0315], [.0170, .0330], [.0172, .0345], [.0130, .0345], [.0108, .0335], [.0106, .020]], 84, 6), C.x, TOP, C.z), .5);
  const ring = new THREE.TorusGeometry(.0135, .0022, 14, 44); ring.rotateX(.12);
  add('ring', 'brass', merge([move(ring, C.x + .0725, TOP + .0215, C.z)]), .5);
  const H = .097;
  const wax = surf((u, v, o) => {
    const a = -u * Math.PI * 2, n = Math.sin(a * 3 + 1) * .5 + Math.sin(a * 5 + 2.2) * .3;
    let r, y;
    if (v < .72) { const t = v / .72; y = t * (H - .002 + n * .0012); r = .0104 + .0004 * Math.sin(t * 9 + a * 2) * .5;
      for (const [da, le, am] of [[.9, .62, .0022], [2.6, .30, .0016], [4.4, .78, .0020]]) { let d = Math.atan2(Math.sin(a + da), Math.cos(a + da)); const top = 1 - t; const nd = ss(le + .05, le - .02, top); r += am * Math.exp(-d * d * 16) * nd * (.55 + .8 * Math.exp(-Math.pow((top - le + .06) / .05, 2))); }
    } else { const t = (v - .72) / .28; r = .0104 * (1 - t) + 1e-6; y = H + n * .0012 * (1 - t) - .0042 * ss(.08, .5, t) + .0012 * Math.sin(Math.min(1, t * 6) * Math.PI) - .002 * (1 - ss(0, .12, t)); }
    o.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }, 72, 90, true);
  add('wax', 'wax', move(wax, C.x, TOP + .0335, C.z), .75);
  add('wick', 'wick', sweep([V3(0, 0, 0), V3(.0003, .006, 0), V3(.0014, .0105, .0004), V3(.0034, .0130, .0008)].map(p => p.add(V3(C.x, TOP + .0335 + H - .0045, C.z))), t => .00075 * (1 - .3 * t), 20, 8), .03);

  // joinery of the room
  const pw = 'paintWhite';
  const sk = (a, b, c, d, e2, f) => add('skirt', pw, box(a, b, c, d, e2, f, .004, .08), .72);
  sk(ROOM.x0, 0, 0, ROOM.x1, .15, .016); sk(ROOM.x0, 0, 0, ROOM.x0 + .016, .15, ROOM.z1); sk(ROOM.x1 - .016, 0, 0, ROOM.x1, .15, ROOM.z1);
  sk(ROOM.x0, 0, ROOM.z1 - .016, DOOR.x0 - .1, .15, ROOM.z1); sk(DOOR.x1 + .1, 0, ROOM.z1 - .016, ROOM.x1, .15, ROOM.z1);
  const cas = [[0, 0], [0, .024], [.008, .028], [.016, .022], [.070, .016], [.080, .020], [.092, .012], [.1015, -.003]];
  add('casing', pw, moulding(DOOR.x0 - .1, -.1, DOOR.x1 + .1, DOOR.y1 + .1, ROOM.z1, cas, -1, 'tlr', .05), .72);
  add('jambL', pw, box(DOOR.x0 - .02, 0, ROOM.z1 - .002, DOOR.x0, DOOR.y1, HALL.z0 + .002, .001, .08), .72);
  add('jambR', pw, box(DOOR.x1, 0, ROOM.z1 - .002, DOOR.x1 + .02, DOOR.y1, HALL.z0 + .002, .001, .08), .72);
  add('jambT', pw, box(DOOR.x0 - .02, DOOR.y1, ROOM.z1 - .002, DOOR.x1 + .02, DOOR.y1 + .02, HALL.z0 + .002, .001, .08), .72);

  // window: casing, sill, bars
  const w = WIN, X = ROOM.x0;
  const wc = moulding(-w.z1 - .1, w.y0 - .1, -w.z0 + .1, w.y1 + .1, 0, cas, 1, 'btlr', .05); wc.rotateY(Math.PI / 2);
  add('winCasing', pw, move(wc, X, 0, 0), .72);
  add('sill', pw, box(X - .14, w.y0 - .03, w.z0 - .12, X + .06, w.y0, w.z1 + .12, .006, .05), .72);
  add('revL', pw, box(X - .14, w.y0, w.z0 - .02, X, w.y1, w.z0, .001, .06), .72);
  add('revR', pw, box(X - .14, w.y0, w.z1, X, w.y1, w.z1 + .02, .001, .06), .72);
  add('revT', pw, box(X - .14, w.y1, w.z0 - .02, X, w.y1 + .02, w.z1 + .02, .001, .06), .72);
  const mid = (w.z0 + w.z1) / 2, bx0 = X - .11, bx1 = X - .07;
  add('mullion', pw, box(bx0, w.y0, mid - .028, bx1, w.y1, mid + .028, .004, .06), .72);
  for (const [a, b] of [[w.z0, mid - .028], [mid + .028, w.z1]]) {
    add('stile', pw, box(bx0, w.y0, a, bx1, w.y1, a + .035, .004, .06), .72); add('stile', pw, box(bx0, w.y0, b - .035, bx1, w.y1, b, .004, .06), .72);
    for (let i = 0; i < 4; i++) { const y = w.y0 + .02 + i * (w.y1 - w.y0 - .04) / 3; add('bar', pw, box(bx0 + .004, y - .011, a, bx1 - .004, y + .011, b, .003, .05), .72); }
  }

  // chair by the back wall, seen only in the mirror
  const ch = [], sx = .43, sz = .40, cr = (pts, r) => ch.push(sweep(pts.map(p => V3(...p)), typeof r === 'function' ? r : () => r, 24, 10));
  cr([[0, 0, 0], [0, .22, 0], [0, .46, 0]], .015); cr([[sx, 0, 0], [sx, .22, 0], [sx, .46, 0]], .015);
  cr([[0, 0, sz + .03], [0, .45, sz], [.005, .72, sz + .02], [.02, .96, sz + .07]], .014); cr([[sx, 0, sz + .03], [sx, .45, sz], [sx - .005, .72, sz + .02], [sx - .02, .96, sz + .07]], .014);
  for (const y of [.14, .27]) { cr([[0, y, 0], [sx / 2, y, 0], [sx, y, 0]], .008); cr([[0, y, 0], [0, y, sz / 2], [0, y, sz + .015]], .008); cr([[sx, y, 0], [sx, y, sz / 2], [sx, y, sz + .015]], .008); }
  for (const [y, dz] of [[.62, .012], [.76, .028], [.90, .054]]) cr([[.01, y, sz + dz], [sx / 2, y + .012, sz + dz + .02], [sx - .01, y, sz + dz]], () => [.024, .006]);
  ch.push(box(-.02, .445, -.02, sx + .02, .472, sz + .015, .010, .05));
  const chair = merge(ch); chair.rotateY(-.32); add('chair', 'ebony', move(chair, -1.94, 0, 3.42), .06);

  // hall
  sk(HALL.x0, 0, HALL.z1 - .016, HALL.x1, .15, HALL.z1);
  add('lampCord', 'ebony', sweep([V3(LAMP.x, LAMP.y + LAMP.r, LAMP.z), V3(LAMP.x, 2.4, LAMP.z), V3(LAMP.x, HALL.y1, LAMP.z)], () => .004, 8, 8), .05, { noOcc: true });
  return out;
}

export function buildDoor() {                        // closed position, hinge on the right edge
  const D = DOOR, z = HALL.z0 - .045, gs = [box(D.x0 + .003, .006, z, D.x1 - .003, D.y1 - .003, z + .04, .002, .06)];
  const pn = [[0, 0], [.004, .009], [.012, .010], [.020, .003], [.030, .001], [.055, .007], [.060, .007]];
  const px = [[D.x0 + .11, D.x0 + .385], [D.x1 - .385, D.x1 - .11]];
  for (const [a, b] of px) for (const [c, d] of [[.22, .82], [1.02, 1.92]]) gs.push(moulding(a, c, b, d, z, pn, -1, 'btlr', .05));
  return merge(gs);
}
export function buildDoorKnob() {
  const g = lathe([[0, 0], [.024, 0], [.024, .004], [.010, .007], [.009, .030], [.022, .042], [.027, .054], [.022, .066], [0, .070]], 36, 5);
  g.rotateX(-Math.PI / 2); g.translate(DOOR.x0 + .055, 1.0, HALL.z0 - .045); return g;
}

// ---------- flat surfaces that carry a light texture ----------
// each: origin + u*U + v*V, normal, pixels, optional hole [u0,v0,u1,v1] in metres along U and V
export function buildRects() {
  const R = ROOM, H = HALL, T = TABLE, e = 0.006, L = [];
  const r = (name, mat, o, U, V, n, mm, albedo, hole) => {
    const lu = Math.hypot(...U), lv = Math.hypot(...V);
    L.push({ name, mat, o, U, V, n, w: Math.ceil(lu / mm), h: Math.ceil(lv / mm), lu, lv, albedo, hole });
  };
  r('top', 'woodTop', [T.x0, TOP, T.z0], [T.x1 - T.x0, 0, 0], [0, 0, T.z1 - e - T.z0], [0, 1, 0], .0024, .16);
  r('wallM', 'plaster', [R.x0, 0, 0], [R.x1 - R.x0, 0, 0], [0, R.y1, 0], [0, 0, 1], .0085, .42);
  r('wallB', 'plaster', [R.x0, 0, R.z1], [R.x1 - R.x0, 0, 0], [0, R.y1, 0], [0, 0, -1], .025, .42, [DOOR.x0 - R.x0, 0, DOOR.x1 - R.x0, DOOR.y1]);
  r('wallL', 'plaster', [R.x0, 0, 0], [0, 0, R.z1], [0, R.y1, 0], [1, 0, 0], .025, .42, [WIN.z0, WIN.y0, WIN.z1, WIN.y1]);
  r('wallR', 'plaster', [R.x1, 0, 0], [0, 0, R.z1], [0, R.y1, 0], [-1, 0, 0], .05, .42);
  r('floor', 'floor', [R.x0, 0, 0], [R.x1 - R.x0, 0, 0], [0, 0, H.z0], [0, 1, 0], .025, .20);
  r('ceil', 'ceiling', [R.x0, R.y1, 0], [R.x1 - R.x0, 0, 0], [0, 0, R.z1], [0, -1, 0], .05, .75);
  r('hFloor', 'floor', [H.x0, 0, H.z0], [H.x1 - H.x0, 0, 0], [0, 0, H.z1 - H.z0], [0, 1, 0], .05, .20);
  r('hCeil', 'ceiling', [H.x0, H.y1, H.z0], [H.x1 - H.x0, 0, 0], [0, 0, H.z1 - H.z0], [0, -1, 0], .06, .75);
  r('hEnd', 'plaster', [H.x0, 0, H.z1], [H.x1 - H.x0, 0, 0], [0, H.y1, 0], [0, 0, -1], .05, .42);
  r('hL', 'plaster', [H.x0, 0, H.z0], [0, 0, H.z1 - H.z0], [0, H.y1, 0], [1, 0, 0], .06, .42);
  r('hR', 'plaster', [H.x1, 0, H.z0], [0, 0, H.z1 - H.z0], [0, H.y1, 0], [-1, 0, 0], .06, .42);
  r('hBack', 'plaster', [H.x0, 0, H.z0], [H.x1 - H.x0, 0, 0], [0, H.y1, 0], [0, 0, 1], .06, .42, [DOOR.x0 - H.x0, 0, DOOR.x1 - H.x0, DOOR.y1]);
  // shelf packing
  const W = 1024; let x = 0, y = 0, row = 0;
  for (const s of [...L].sort((a, b) => b.h - a.h)) {
    if (x + s.w + 4 > W) { x = 0; y += row; row = 0; }
    s.x = x + 2; s.y = y + 2; x += s.w + 4; row = Math.max(row, s.h + 4);
  }
  const Hh = Math.ceil((y + row) / 4) * 4;
  return { rects: L, W, H: Hh };
}
export function rectGeometry(s, W, H) {
  const P = [], N = [], U = [], U1 = [], I = [];
  const quad = (a, b, c, d) => {
    const k = P.length / 3;
    for (const [u, v] of [[a, b], [c, b], [c, d], [a, d]]) {
      const fu = u / s.lu, fv = v / s.lv;
      for (let i = 0; i < 3; i++) P.push(s.o[i] + s.U[i] * fu + s.V[i] * fv);
      N.push(...s.n); U.push(u, v); U1.push((s.x + fu * s.w) / W, (s.y + fv * s.h) / H);
    }
    const x = new THREE.Vector3().crossVectors(new THREE.Vector3(...s.U), new THREE.Vector3(...s.V)).dot(new THREE.Vector3(...s.n)) > 0;
    x ? I.push(k, k + 1, k + 2, k, k + 2, k + 3) : I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  };
  if (s.hole) {
    const [a, b, c, d] = s.hole;
    quad(0, 0, a, s.lv); quad(c, 0, s.lu, s.lv); quad(a, d, c, s.lv); if (b > 0) quad(a, 0, c, b);
  } else quad(0, 0, s.lu, s.lv);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(U1, 2));
  g.setIndex(I); return g;
}
