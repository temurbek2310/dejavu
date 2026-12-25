// The one who comes through the door. Everything is modelled in one standing pose, in metres, facing -z;
// the vertex code in WHO bends the neck, breathes, and lets hair and cloth move.
import * as THREE from 'three';
import { surf, sweep, merge } from './geometry.js';
import { patch } from './shaders.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const g2 = (x, y, a, b) => Math.exp(-(x * x) / (a * a) - (y * y) / (b * b)), mix = (a, b, t) => a + (b - a) * t;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, rr = (a, b) => a + rnd() * (b - a);
const YC = 1.868, EYE = [.0305, .004];

// darkens hollows: compares each vertex with its neighbours, near and further out
function hollow(g, scale, k, floor = .15, rounds = 5) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, n = P.count, map = new Map(), id = new Int32Array(n);
  for (let i = 0; i < n; i++) { const q = `${Math.round(P.getX(i) * 2e5)},${Math.round(P.getY(i) * 2e5)},${Math.round(P.getZ(i) * 2e5)}`; let j = map.get(q); if (j === undefined) { j = i; map.set(q, i); } id[i] = j; }
  let c = new Float32Array(n), w = new Float32Array(n); const at = (i, a) => a === 0 ? P.getX(i) : a === 1 ? P.getY(i) : P.getZ(i);
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[I[t + e]], b = id[I[t + (e + 1) % 3]]; if (a === b) continue; const dx = at(b, 0) - at(a, 0), dy = at(b, 1) - at(a, 1), dz = at(b, 2) - at(a, 2), l = Math.hypot(dx, dy, dz) || 1; c[a] += (dx * N.getX(a) + dy * N.getY(a) + dz * N.getZ(a)) / l; c[b] -= (dx * N.getX(b) + dy * N.getY(b) + dz * N.getZ(b)) / l; w[a]++; w[b]++; }
  for (let i = 0; i < n; i++) if (w[i]) c[i] /= w[i];
  const sum = c.slice(); for (let r = 0; r < rounds; r++) { const d = new Float32Array(n), q = new Float32Array(n); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[I[t + e]], b = id[I[t + (e + 1) % 3]]; d[a] += c[b]; d[b] += c[a]; q[a]++; q[b]++; } for (let i = 0; i < n; i++) c[i] = q[i] ? .4 * c[i] + .6 * d[i] / q[i] : 0; for (let i = 0; i < n; i++) sum[i] += c[i]; }
  const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const o = Math.max(floor, Math.min(1.12, 1 - k * sum[id[i]] / scale)); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = o; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const shade = (g, f) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), P = g.attributes.position; for (let i = 0; i < n; i++) { const o = f(P.getX(i), P.getY(i), P.getZ(i), i); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = o; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

function head() {
  const uv = [], g = surf((u, v, o) => {
    const w = u - .5, a = -Math.PI * 2 * (w * .42 + w * w * w * 4 * .58), q = v - .5, p = Math.PI * (.5 + q * .72 + q * q * q * 4 * .28), sp = Math.sin(p); let Y = -Math.cos(p) * .112; const low = ss(.02, -.112, Y);
    let X = Math.sin(a) * sp * mix(.071, .054, low * low), z = -Math.cos(a) * sp * mix(.090, .080, low); const f = ss(.05, .55, Math.cos(a)), ax = Math.abs(X), sd = Math.sign(X); let d = 0;
    // brow, temples, cheekbones, hollow cheeks, jaw
    d += .0050 * g2(ax - .027, Y - .0215, .021, .0085) - .004 * g2(ax - .058, Y - .012, .012, .024) + .0062 * g2(ax - .046, Y + .022, .014, .011) - .0105 * g2(ax - .037, Y + .056, .014, .022) + .0035 * g2(ax - .034, Y + .092, .014, .012) + .0075 * g2(X, Y + .103, .014, .010) - .0030 * g2(X, Y + .088, .016, .006);
    // sockets, then lids that swell over the eyeball, then the opening itself
    const ex = ax - EYE[0], ey = Y - EYE[1] - .0012 * (ex / .012), e2 = (ex * ex) / (.0116 * .0116) + (ey * ey) / (.0068 * .0068);
    d -= .0165 * g2(ex + .001, ey - .001, .0165, .0125); d += .0052 * g2(ex, ey, .0145, .0105); d += .0014 * Math.exp(-Math.pow((Math.sqrt(e2) - 1.22) / .20, 2)) - .0012 * Math.exp(-Math.pow((Math.sqrt(e2) - 1.75) / .22, 2)); d -= .0105 * ss(1.10, .82, e2);
    d -= .0022 * g2(ax - .024 - (-.012 - Y) * .55, Y + .016, .0045, .007);                                    // the bag beneath
    // nose
    const nt = ss(.022, -.034, Y), under = ss(-.0465, -.0375, Y); d += (.0030 + .0190 * nt * nt) * under * g2(X, 0, mix(.0058, .0088, nt), 1) * ss(.034, .012, Y); d += .0062 * g2(ax - .0098, Y + .0365, .0046, .0052); d -= .0075 * g2(ax - .0052, Y + .0435, .0028, .0024); d -= .0020 * g2(ax - .0150, Y + .036, .0026, .008);
    // the mouth hangs open
    const mx = X * (1 + .05 * sd), my = Y + .0705, half = .0185 - .0045 * ss(0, .017, my) , m2 = (mx * mx) / (half * half) + (my * my) / (.0152 * .0152), mr = Math.sqrt(m2); d += .0042 * Math.exp(-Math.pow((mr - 1.20) / .17, 2)) * (1 - .35 * ss(.010, .018, ax)); d -= .0014 * Math.exp(-Math.pow((mr - 1.55) / .14, 2)); d -= .030 * ss(1.06, .74, mr); d -= .0012 * g2(X, Y + .050, .0026, .006);
    d -= .0022 * g2(ax - (.0165 + (-.040 - Y) * .42), Y + .055, .0030, .017);                               // folds from nose to mouth
    d += .0007 * Math.sin(X * 210 + Y * 60) * Math.sin(Y * 260 - X * 90) * .5;
    z -= d * f; X += .35 * d * f * sd * ss(.02, .05, ax); Y -= .010 * ss(-.055, -.10, Y) * f; uv.push(X * 10, Y * 10); o.set(X, YC + Y, z);
  }, 250, 250, true);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hollow(g, 1, .62, .10, 7); return g;
}
function eyes() { return [-1, 1].map(s => { const g = new THREE.SphereGeometry(.0128, 40, 30); g.translate(s * EYE[0], YC + EYE[1], -.0612); return g; }); }
function teeth() {
  const gs = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const a = (i - 3.5) * .27 + rr(-.03, .03), w = (r ? .0021 : .0027) * (i > 1 && i < 6 ? 1.08 : .9), h = (r ? .0042 : .0058) * rr(.85, 1.12), g = surf((u, v, o) => { const q = -u * Math.PI * 2, p = v * Math.PI, sg = x => Math.sign(x) * Math.pow(Math.abs(x), .55); o.set(sg(Math.cos(q)) * Math.sin(p) * w, -Math.cos(p) * h, sg(Math.sin(q)) * Math.sin(p) * .0016); }, 12, 8, true); g.rotateZ(rr(-.10, .10)); g.translate(0, 0, -.0165); g.rotateY(-a); g.translate(0, YC + (r ? -.0905 : -.0575), -.0560); gs.push(g); } return merge(gs);
}
function neck() {
  const g = surf((u, v, o) => { const a = -u * Math.PI * 2, y = mix(1.545, 1.790, v), t = v, fr = Math.max(0, -Math.sin(a)), r = mix(.036, .040, ss(.5, 1, t)) + .115 * Math.pow(1 - ss(-.12, .46, t), 2.2); const cord = .0042 * (Math.exp(-Math.pow((Math.abs(Math.cos(a)) - mix(.30, .75, t)) / .13, 2))) * fr * ss(.15, .4, t), bone = .0060 * Math.exp(-Math.pow((y - 1.588 - .020 * Math.abs(Math.cos(a))) / .008, 2)) * ss(.12, .4, Math.abs(Math.cos(a))) * fr, pit = -.007 * Math.exp(-Math.pow(Math.cos(a) / .16, 2) - Math.pow((y - 1.592) / .012, 2)) * fr; const k = r + cord + bone + pit; o.set(Math.cos(a) * k * mix(1.12, .92, ss(.6, 1, t)), y, Math.sin(a) * k * .82 - .004 + .026 * ss(.55, .95, t)); }, 110, 70, true); return hollow(g, 1, .55, .2, 6);
}
function hands() {
  const skin = [], nail = []; for (const s of [-1, 1]) {
    const X = s * .180, px = (k, y, z) => V(X + s * k, y, z);
    skin.push(surf((u, v, o) => { const a = -u * Math.PI * 2, t = v, rd = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 1 - t / .16), 2))), y = mix(.668, .815, t) + .010 * (1 - rd) * Math.cos(a) * Math.cos(a), w = mix(.0350, .0175, ss(.10, .66, t)) * mix(.90, 1, rd), th = mix(.0112, .0145, ss(.1, .9, t)) * rd; let x = Math.cos(a) * w, z = Math.sin(a) * th; const back = Math.max(0, Math.sin(a)); for (let i = 0; i < 4; i++) z += .0024 * back * Math.exp(-Math.pow((x - (i - 1.5) * .0150 * (1 - .55 * t)) / .0030, 2)) * ss(.95, .2, t); o.set(X + x, y, -.032 + z + .004 * t); }, 60, 40, true));
    for (let i = 0; i < 4; i++) { const k = (i - 1.5) * .0158 * -1, L = [.094, .106, .100, .080][i] * 1.12, sp = (i - 1.5) * -.0045 + rr(-.002, .002), cu = [.020, .012, .016, .026][i], y0 = .690 - Math.abs(i - 1.3) * .004; const pts = [px(k * .82, y0 + .040, -.030), px(k + sp * .4, y0 - L * .28, -.036), px(k + sp * .8, y0 - L * .62, -.034 + cu * .15), px(k + sp, y0 - L, -.030 + cu)]; skin.push(sweep(pts, t => (.0080 - .0034 * t) * (1 + .20 * Math.exp(-Math.pow((t - .40) / .055, 2)) + .16 * Math.exp(-Math.pow((t - .73) / .05, 2)) - .06 * Math.sin(t * 9)) * Math.sqrt(Math.max(.001, 1 - Math.pow(Math.max(0, (t - .93) / .072), 2))), 44, 14)); const n = new THREE.SphereGeometry(1, 14, 10); n.scale(.0034, .0098, .0016); n.rotateX(-.32 - cu * 9); n.translate(X + s * (k + sp), y0 - L - .001, -.0352 + cu); nail.push(n); }
    skin.push(sweep([px(-.006, .792, -.030), px(-.034, .728, -.046), px(-.034, .690, -.054), px(-.028, .652, -.056)], t => (.0098 - .0035 * t) * (1 + .15 * Math.exp(-Math.pow((t - .62) / .07, 2))) * Math.sqrt(Math.max(.001, 1 - Math.pow(Math.max(0, (t - .92) / .082), 2))), 32, 14));
  } return { skin: hollow(merge(skin), 1, .5, .2, 4), nail: shade(merge(nail), () => 1) };
}
// ---- nightgown
const prof = [[0, .255, .205], [.35, .212, .172], [.8, .172, .140], [1.12, .146, .112], [1.34, .138, .108], [1.46, .150, .106], [1.55, .156, .094], [1.60, .140, .078], [1.632, .098, .062]];
const at = y => { let i = 0; while (i < prof.length - 2 && y > prof[i + 1][0]) i++; const a = prof[i], b = prof[i + 1], t = ss(0, 1, (y - a[0]) / (b[0] - a[0])); return [mix(a[1], b[1], t), mix(a[2], b[2], t)]; };
function gown() {
  const body = surf((u, v, o) => { const a = -u * Math.PI * 2, front = Math.max(0, -Math.sin(a)), top = 1.632 - .038 * front * front; let y = mix(.02, top, 1 - Math.pow(1 - v, .92)); const [rx, rz] = at(y), k = ss(1.40, .55, y), yoke = 1.405, gat = ss(yoke, yoke - .02, y) * (1 - .55 * ss(1.3, .5, y)), wr = Math.sin(a * 3 + y * 11 + 2 * Math.sin(y * 7)) * Math.sin(y * 23 + a * 2);
    const f = 1 + .085 * k * Math.sin(a * 9 + 1.3 * Math.sin(y * 2.3) + .6 * Math.sin(a * 2)) + .055 * k * Math.sin(a * 5 + y * 1.7) + .030 * gat * Math.sin(a * 34 + Math.sin(a * 7) * 2 + y * 2.2) + .012 * wr * ss(1.6, 1.2, y) + .030 * Math.exp(-Math.pow((y - yoke) / .007, 2)) + .02 * ss(1.40, 1.44, y) * (1 - ss(1.55, 1.6, y)) * Math.sin(a * 26) * front;
    o.set(Math.cos(a) * rx * f, y - .02 * k * Math.sin(a * 9) * ss(.2, 0, y), Math.sin(a) * rz * f); }, 330, 190, true);
  const ruff = (cx, cz, y, r0x, r0z, w, n, droop, seg) => surf((u, v, o) => { const a = -u * Math.PI * 2, q = v * w, wv = Math.sin(a * n + Math.sin(a * 3) * 1.5) * v; o.set(cx + Math.cos(a) * (r0x + q * .75 + .006 * wv), y - droop * q * (1 + .1 * wv) + .005 * wv, cz + Math.sin(a) * (r0z + q * .75 + .006 * wv)); }, seg, 8, true);
  const neckY = surf((u, v, o) => { const a = -u * Math.PI * 2, front = Math.max(0, -Math.sin(a)), y = 1.632 - .038 * front * front, w = v * .030, wv = Math.sin(a * 30 + Math.sin(a * 4)) * v; o.set(Math.cos(a) * (.096 + w * .9 + .004 * wv), y + .004 - w * .55 + .004 * wv, Math.sin(a) * (.060 + w * .9 + .004 * wv)); }, 240, 8, true);
  const parts = [body, neckY]; for (const s of [-1, 1]) {
    parts.push(sweep([V(s * .080, 1.592, 0), V(s * .132, 1.566, .002), V(s * .166, 1.47, .004), V(s * .188, 1.20, .010), V(s * .186, .97, -.008), V(s * .181, .812, -.028)], t => { const puff = .017 * ss(.04, .16, t) * ss(.42, .16, t), w = .036 + puff - .008 * ss(.2, .5, t) + .010 * ss(.55, .86, t) - .020 * ss(.90, .985, t); return [w * (1 + .045 * Math.sin(t * 52 + 2 * Math.sin(t * 13)) * ss(.18, .4, t)), w * (.92 + .05 * Math.sin(t * 41 + 1) * ss(.2, .5, t))]; }, 120, 40));
    parts.push(ruff(s * .181, -.028, .822, .019, .017, .022, 13, 1.5, 90));
  }
  return hollow(merge(parts), 1, .60, .22, 5);
}
// ---- hair: a dark shell for depth, and single strands over it
const hairAt = (a, d, r, o) => { const t = Math.min(1, d / .135), dome = Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2.5))), fall = ss(.15, .40, d), low = ss(.30, .52, d); return o.set(Math.sin(a) * (.0790 * dome + .040 * fall) * r, 1.989 - d, (-Math.cos(a) * (.0985 * dome + .010 * fall) + .004) * r - (.020 * fall + .014 * low) * (Math.cos(a) > 0 ? 1 : .2)); };
const openL = d => .02 + .60 * ss(.030, .085, d) * (1 - .86 * ss(.19, .31, d)), openR = d => .02 + .42 * ss(.030, .10, d) * (1 - .82 * ss(.19, .31, d));
const lane = (u, d) => { const l = openL(d), r = openR(d); return l + u * (Math.PI * 2 - l - r); };
function hair() {
  const shell = surf((u, v, o) => { const d = Math.pow(v, 1.4) * (.50 + .05 * Math.sin(u * 37) + .04 * Math.sin(u * 91)); hairAt(lane(u * .985 + .0075, d), d, .965 + .02 * Math.sin(u * 140), o); }, 220, 60);
  const p = [], nn = [], uv = [], col = [], idx = [], A = V(), B = V(), T = V(), N = V(), W = V(), N0 = 2500, SEG = 17;
  for (let i = 0; i < N0; i++) {
    const stray = i < 26, clump = Math.floor(rnd() * 150), cu = (clump + .5) / 150, u0 = stray ? 0 : Math.min(.999, Math.max(.001, cu + rr(-.0055, .0055) * (rnd() < .2 ? 4 : 1))), side = rnd() < .5 ? -1 : 1, off = rr(-.30, .42), len = (.44 + .16 * Math.abs(Math.sin(clump * 1.7)) + rr(-.06, .05)) * (stray ? rr(.35, .95) : 1), r = rr(.985, 1.05), ph = rnd() * 6.28, wv = rr(.5, 1.4), w0 = rr(.0007, .0015) * (stray ? .5 : 1), base = p.length / 3, tone = rr(.55, 1.35), start = stray ? rr(.0, .03) : rnd() < .8 ? 0 : rr(0, .05);
    for (let j = 0; j <= SEG; j++) { const t = j / SEG, d = start + (len - start) * Math.pow(t, 1.25), at2 = (dd, o) => { const cl = ss(.12, .40, dd), a = stray ? side * mix(.05, Math.abs(off) + .06, ss(.02, .10, dd)) + .06 * Math.sin(dd * 22 + ph) * wv : lane(mix(u0, cu, .55 * cl), dd) + (.010 + .030 * Math.sin(Math.PI * u0)) * (Math.sin(dd * 19 + clump) + .4 * Math.sin(dd * 47 + ph) * wv) * ss(.04, .2, dd); return hairAt(a, dd, r * (1 + (.030 * Math.sin(clump * 5.1) + .025 * Math.sin(clump * 2.3)) * cl + (stray ? .125 * ss(.02, .07, dd) : 0)), o); };
      at2(d, A); at2(d + .004, B); T.subVectors(B, A).normalize(); N.set(A.x, .012, A.z - .002).normalize(); W.crossVectors(T, N).normalize(); const w = w0 * (1 - .85 * t * t) * ss(-.02, .10, t); N.crossVectors(W, T).normalize(); for (const e of [-1, 1]) { p.push(A.x + W.x * w * e, A.y + W.y * w * e, A.z + W.z * w * e); W.normalize(); nn.push(N.x + W.x * e * .55, N.y + W.y * e * .55, N.z + W.z * e * .55); uv.push(e * .5 + .5, t); const c = tone * (.55 + .45 * ss(.02, .16, d)) * mix(1, .75, t); col.push(c, c, c); } if (j) { const q = base + j * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return { shell: shade(shell, () => .45), strands: g };
}

const JAW = `{ float yf=transformed.y-${YC.toFixed(4)}; transformed.y-=uJaw*smoothstep(-.064,-.088,yf)*smoothstep(.0,-.045,transformed.z); }`;
export const HEAD = { uHead: { value: V() }, uJaw: { value: 0 } };       // roll, nod, turn
const WHO = (k, j = '') => `${j}
  { float bw=smoothstep(1.625,1.775,transformed.y); vec3 hp=transformed-vec3(0.,1.70,.012); float cr=cos(uHead.x*bw),sr=sin(uHead.x*bw),cn=cos(uHead.y*bw),sn=sin(uHead.y*bw),ct=cos(uHead.z*bw),st=sin(uHead.z*bw);
    mat3 RR=mat3(cr,sr,0.,-sr,cr,0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cn,sn,0.,-sn,cn)*mat3(ct,0.,-st,0.,1.,0.,st,0.,ct); transformed=RR*hp+vec3(0.,1.70,.012); objectNormal=RR*objectNormal; vNormal=normalize(normalMatrix*objectNormal);
    float br=sin(uT*1.35)*smoothstep(1.05,1.42,transformed.y)*(1.-smoothstep(1.55,1.66,transformed.y)); transformed.z-=.0045*br*step(transformed.z,0.); ${k} }`;
const CLOTH = 'float lo=1.-smoothstep(.0,1.15,transformed.y); transformed.xz+=uSway*lo*.16+lo*lo*.012*vec2(sin(uT*1.1+transformed.y*5.+transformed.z*9.),cos(uT*.9+transformed.x*11.));';
const HAIR = 'float dn=smoothstep(1.86,1.48,transformed.y); transformed.xz+=dn*(uSway*.10+.0045*vec2(sin(uT*1.7+transformed.x*60.+transformed.y*9.),sin(uT*1.3+transformed.x*45.)));';
const SKIN = 'vec3 skin(vec2 q,float cold){ float m=fbm(q*3.1), v1=fbm(q*5.+7.3), vein=smoothstep(.030,.0,abs(v1-.5))*smoothstep(.42,.62,fbm(q*2.3+3.1)); vec3 c=mix(vec3(.47,.475,.44),vec3(.33,.36,.37),smoothstep(.35,.7,m)); c=mix(c,vec3(.20,.21,.27),vein*.34*cold); c*=.86+.28*vn(q*41.); return c; }';

export function buildFigure() {
  const S = o => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }), P = (m, o, move = '') => patch(m, { key: true, uniforms: HEAD, vpars: 'uniform vec3 uHead; uniform float uJaw;', vert: WHO(move, o.jaw ? JAW : ''), ...o }), who = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); who.add(o); return o; };
  add(head(), P(S({ roughness: .50, specularIntensity: .55 }), { jaw: true, pars: SKIN + ' float wetT;', map: /* glsl */`
    vec2 q=vU; float ax=abs(q.x), X=ax*.1, Y=q.y*.1; vec3 sk=skin(q*2.,1.);
    float ex=X-${EYE[0]}, ey=Y-${EYE[1]}; float ring=exp(-(ex*ex)/(.0175*.0175)-(ey+.003)*(ey+.003)/(.0135*.0135)); sk=mix(sk,vec3(.060,.040,.052),.88*ring);
    float my=Y+.0735, mr=length(vec2(X/.0190,my/.0165)); float lip=exp(-pow((mr-1.16)/.20,2.)), crack=smoothstep(.35,.7,vn(vec2(q.x*120.,q.y*14.))); sk=mix(sk,mix(vec3(.085,.040,.050),vec3(.20,.13,.14),crack*.5),lip*.85); sk=mix(sk,vec3(.012,.003,.004),smoothstep(1.02,.86,mr));
    sk*=1.-.9*exp(-(X-.0052)*(X-.0052)/(.0026*.0026)-(Y+.0435)*(Y+.0435)/(.0022*.0022));
    wetT=0.; for(int i=0;i<3;i++){ float fi=float(i), sd=q.x>0.?1.:2.3, x0=${EYE[0]}+(fi-1.)*.0062+.0012*sin(sd*7.+fi*3.)-.05*max(0.,-Y-.02)*(fi-1.)*.6, wob=.0016*(vn(vec2(Y*170.+fi*9.,sd))-.5)*2., end=-.105+.030*h21(vec2(fi,sd)), ww=.0011+.0007*h21(vec2(sd,fi+4.)); wetT=max(wetT,smoothstep(ww,ww*.45,abs(X-x0-wob))*smoothstep(end-.004,end+.004,Y)*step(Y,${EYE[1]}-.004)); }
    wetT=max(wetT,.75*exp(-(ex*ex)/(.013*.013)-pow((ey+.0072)/.0022,2.))); sk=mix(sk,vec3(.006,.006,.008),wetT*.93);
    sk*=mix(1.,.45,smoothstep(.044,.066,X))*mix(1.,.55,smoothstep(.045,.085,Y)); diffuseColor.rgb=sk;`,
    rough: 'roughnessFactor=mix(mix(.62,.40,fbm(vU*22.)),.16,wetT);',
    normal: 'float hs=fbm(vU*30.)*.00022+vn(vU*95.)*.00007; normal=bumpN(normal,hs,hs+dFdx(hs),hs+dFdy(hs),.55);' }));
  const eg = eyes().map(g => shade(g, () => 1)); for (let i = 0; i < 2; i++) add(eg[i], P(S({ roughness: .06, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: .03 }), { map: /* glsl */`
    vec2 e=vU; vec2 c=vec2((e.x-${i ? '.755' : '.745'})*6.283,(e.y-.505)*3.1416); float r=length(c); vec3 sc=mix(vec3(.62,.62,.57),vec3(.40,.30,.27),smoothstep(.45,1.1,r)); float ve=smoothstep(.06,.0,abs(fbm(vec2(atan(c.y,c.x)*4.,r*3.)+${i}.7)-.5)); sc=mix(sc,vec3(.34,.05,.05),ve*.55*smoothstep(.42,.8,r));
    vec3 ir=mix(vec3(.50,.53,.55),vec3(.24,.28,.31),smoothstep(.10,.36,r))*(.8+.4*vn(vec2(atan(c.y,c.x)*9.,r*6.))); sc=mix(ir,sc,smoothstep(.35,.42,r)); sc=mix(sc,vec3(.05),.7*smoothstep(.06,.0,abs(r-.385))); sc=mix(vec3(.004),sc,smoothstep(.070,.095,r)); sc*=mix(1.,.30,smoothstep(.12,.50,c.y)); diffuseColor.rgb=sc;`, emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.0075,.0085,.0095);' }));
  add(shade(teeth(), (x, y) => ss(.017, .004, Math.abs(x)) * .7 + .3), P(S({ roughness: .22 }), { jaw: true, map: 'diffuseColor.rgb*=mix(vec3(.30,.25,.17),vec3(.10,.06,.03),fbm(vW.xy*900.));' }));
  const pale = { pars: SKIN, map: 'diffuseColor.rgb*=skin(vec2(vW.x*22.,vW.y*16.),1.4)*mix(vec3(1.),vec3(.45,.40,.46),smoothstep(.69,.60,vW.y));', rough: 'roughnessFactor=mix(.62,.42,fbm(vW.xy*70.));' };
  add(neck(), P(S({ roughness: .55, specularIntensity: .5 }), pale)); const h = hands(); add(h.skin, P(S({ roughness: .55, specularIntensity: .5 }), pale)); add(h.nail, P(S({ roughness: .25, color: new THREE.Color(.030, .024, .026) }), {}));
  add(gown(), P(S({ roughness: .88, specularIntensity: .25, side: THREE.DoubleSide }), { map: /* glsl */`
    float hy=vW.y, st1=fbm(vec2(vW.x*5.,hy*3.)), st2=fbm(vec2(vW.x*17.+4.,hy*6.)); float hem=.30*fbm(vec2(vW.x*11.,vW.z*11.));
    if(hy<.55){ float ho=fbm(vec2(vW.x*24.+vW.z*9.,hy*9.)); if(ho>.60+hy*.62) discard; }
    vec3 cl=vec3(.33,.315,.27)*(.70+.45*st1); cl=mix(cl,vec3(.25,.20,.13),.75*smoothstep(.45,.72,st1+.12*st2)*smoothstep(1.7,.3,hy)); cl=mix(cl,vec3(.060,.048,.036),smoothstep(.62+hem,.05+hem*.5,hy)*.9);
    float drip=smoothstep(.55,.80,fbm(vec2(vW.x*38.,hy*3.2)))*smoothstep(1.05,1.56,hy+.10*st2)*step(.8,hy)*smoothstep(.13,.04,abs(vNW.x)*.12+abs(st2-.5)*.2); cl=mix(cl,vec3(.030,.022,.022),drip*.8);
    vec2 wv=vU*vec2(4200.,3000.); cl*=.93+.07*sin(wv.x)*sin(wv.y)*clamp(1.-fwidth(wv.x)*.5,0.,1.); diffuseColor.rgb*=cl;`,
    normal: 'float hc=fbm(vec2(vW.x*34.+vW.z*20.,vW.y*22.))*.0022; normal=bumpN(normal,hc,hc+dFdx(hc),hc+dFdy(hc),.6);',
    emissive: 'vec3 lt=LAMP-vW; float ld=dot(lt,lt); totalEmissiveRadiance+=diffuseColor.rgb*uDoor*uOpen/ld*.10*pow(max(0.,dot(-normalize(vNW)*(gl_FrontFacing?1.:-1.),lt/sqrt(ld))),1.5)*smoothstep(1.55,.7,vW.y);' }, CLOTH));
  const hr = hair(); add(hr.shell, P(S({ roughness: .8, color: new THREE.Color(.007, .0065, .007), side: THREE.DoubleSide, specularIntensity: .3 }), {}, HAIR)); add(hr.strands, P(S({ roughness: .40, color: new THREE.Color(.0105, .009, .0095), side: THREE.DoubleSide, specularIntensity: .55 }), {}, HAIR)); return who;
}
