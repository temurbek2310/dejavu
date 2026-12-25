// Everything in the room is a pure function of time, so the mirror can simply be asked for a later moment.
import * as THREE from 'three';
import { TOP, HALL, DOOR, PEND, MARBLE, CANDLE } from './layout.js';
export const LOOP = 42;
export const EV = { petal: 5, marble: 10.6, clink: 13.8, knock: 17.6, latch: 20.7, door: 21, snuff: 26.6, flickA: 29.2, flickB: 32.0, close: 33.2, shut: 36.4, flash: 37.5, eyes: 40.4 };
// where the visitor stands [x, z, tilt], and which place it has reached: by loop, then after each flicker and the lightning
export const PLACES = [null, [-.93, 5.25, .03], [-.70, 3.86, -.05], [-.46, 3.05, .07], [-.10, 2.42, -.10]];
const STEPS = [[1, 2, 3], [2, 3, 4], [3, 4, 0]];
export const idle = { value: true };              // before anyone has come in: the room breathes, nothing happens
export const calm = { value: false };             // set when the viewer asks for reduced motion: no flicker, no flashes
const fr = x => x - Math.floor(x), h1 = n => fr(Math.sin(n * 127.1) * 43758.5453), nz = x => { const i = Math.floor(x), f = x - i; return h1(i) + (h1(i + 1) - h1(i)) * f * f * (3 - 2 * f); };
export const noise1 = nz;
// the pendulum's swings since the loop began. From the moment the door opens it drags
export const SWING = 1.24; export const phase = t => { const a = EV.door, l = EV.flickB - a, c = .42; return (t < a ? t : t < a + l ? t - c * (t - a) * (t - a) / (2 * l) : t - c * l / 2 - c * (t - a - l)) / SWING; };
export const placeAt = (n, t) => { const s = STEPS[((n % 3) + 3) % 3]; return t < EV.flickA + .22 ? 0 : t < EV.flickB + .22 ? s[0] : t < EV.flash - .5 ? s[1] : t < EV.eyes + 1.2 ? s[2] : 0; };
const cl = x => Math.min(1, Math.max(0, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export { ss, cl };
export const touches = [];                          // {T, kind}, T is the moment it happens in the room
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const petalFrom = V(-.288, 1.190, .309), petalTo = V(-.268, TOP + .0012, .365);
const dir = V(.94, .05, .34).normalize(), upv = V(.16, 1, .10).normalize();
const m0 = new THREE.Matrix4(), yv = dir.clone().negate(), xv = V().crossVectors(yv, upv).normalize(), zv = V().crossVectors(xv, yv).normalize();
const q0 = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(xv, yv, zv)), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .9, 0));
const e = new THREE.Euler(), qt = new THREE.Quaternion();
const mDir = V(MARBLE.to[0] - MARBLE.from[0], 0, MARBLE.to[1] - MARBLE.from[1]), mLen = mDir.length(); mDir.normalize();
const mAxis = V(mDir.z, 0, -mDir.x);
export const COLOURS = [[.05, .42, .40], [.75, .30, .04], [.16, .20, .66]];

export function stateAt(T, S) {
  const quiet = idle.value, n = quiet ? 0 : Math.floor(T / LOOP), t = quiet ? 3 : T - n * LOOP, base = quiet ? 1e6 : n * LOOP; S.hush = ss(33.4, 34.8, t) * (1 - ss(EV.flash - .06, EV.flash, t)); S.tense = ss(EV.door, EV.flickB, t); S.t = t; S.n = n; S.T = T;
  // petal
  const p = (t - EV.petal) / 2.3, pos = S.petalPos, q = S.petalQ;
  if (p <= 0) { pos.copy(petalFrom); const w = ss(-.5, 0, p); q.copy(q0); e.set(w * .22 + .015 * Math.sin(t * 9) * w, 0, w * .10); q.multiply(qt.setFromEuler(e)); pos.y -= w * .003; }
  else {
    const k = Math.min(1, p), fall = k < 1 ? Math.pow(k, 1.45) * (1 - .06 * Math.sin(k * 14) * (1 - k)) : 1, a = Math.pow(1 - k, .6);
    pos.lerpVectors(petalFrom, petalTo, fall); pos.x += .052 * Math.sin(k * 10.5) * a * Math.min(1, k * 3); pos.z += .030 * Math.sin(k * 7.2 + .5) * a * Math.min(1, k * 3);
    q.slerpQuaternions(q0, q1, ss(0, .34, k)); e.set(.75 * Math.sin(k * 10.5 + 1.2) * a * ss(0, .3, k), 1.6 * k * a, -.85 * Math.cos(k * 10.5) * a * ss(0, .3, k)); q.multiply(qt.setFromEuler(e));
  }
  // marble: sets off by itself, stops against the saucer
  const u = (t - EV.marble) / (EV.clink - EV.marble); let s = u <= 0 ? 0 : u < 1 ? Math.pow(u, 1.75) * mLen : mLen - .034 * (1 - Math.exp(-(t - EV.clink) * 2.6));
  S.marblePos.set(MARBLE.from[0] + mDir.x * s, TOP + MARBLE.r, MARBLE.from[1] + mDir.z * s); S.marbleQ.setFromAxisAngle(mAxis, s / MARBLE.r + 1.1 + n * .7); S.marbleCol = COLOURS[((n % 3) + 3) % 3];
  S.speed = u > 0 && u < 1 ? Math.pow(u, .75) : 0;
  // door
  const op = ss(EV.door, EV.door + 4.6, t) * (1 - ss(EV.close, EV.shut, t)), th = op * 1.74; S.theta = th; S.open = ss(0, .16, op);
  S.doorEx = DOOR.x1 - DOOR.w * Math.cos(th); S.doorEz = HALL.z0 + DOOR.w * Math.sin(th);
  // wind: slow gusts, a hard one when the candle goes
  const gu = S.gust = Math.min(1.25, Math.pow(nz(T * .19 + 3), 2) * .9 + .25 * nz(T * .7) + .55 * Math.exp(-Math.pow((t - EV.snuff) / 1.5, 2)) + .3 * Math.exp(-Math.pow((t - EV.door - 1) / 1.6, 2)));
  S.sway.set(.05 + .30 * gu * (nz(T * 1.7) - .25), .16 * gu * (nz(T * 1.3 + 40) - .5)); if (p < 1) { const hs = .168 * .168 * (1 - cl(p * 5)); pos.x += S.sway.x * hs; pos.z += S.sway.y * hs; }
  // the hall lamp falters, and each time something has moved
  const fk = a => { const d = t - a; if (d < 0 || d > .75) return 1; return d < .10 ? .25 : d < .16 ? .8 : d < .42 ? .015 : d < .50 ? .55 : d < .60 ? .1 : .9; };
  S.lamp = calm.value ? 1 - .985 * (ss(-.6, 0, t - EV.flickA) * (1 - ss(.4, 1.2, t - EV.flickA)) + ss(-.6, 0, t - EV.flickB) * (1 - ss(.4, 1.2, t - EV.flickB))) : fk(EV.flickA) * fk(EV.flickB) * (.93 + .07 * nz(T * 9));
  const pl = S.place = placeAt(n, t); S.who = PLACES[pl]; S.gape = ss(EV.flash - 2.6, EV.flash + .1, t) * (1 - ss(EV.flash + 1.5, EV.flash + 3, t)); { const q = T * .43, i = Math.floor(q), f = q - i; S.jerk = (h1(i) * 2 - 1) + ((h1(i + 1) - h1(i)) * 2) * ss(.93, .97, f); } S.fear = [0, .25, .5, .75, 1][pl];
  // candle
  let lit = true, since = 99, change = -99;
  const flips = [{ T: base + EV.snuff, set: false }]; for (const x of touches) if (x.kind === 'candle' && x.T >= base && x.T <= T) flips.push(x); flips.sort((a, b) => a.T - b.T);
  for (const x of flips) if (x.T <= T) { const v = x.set === undefined ? !lit : x.set; if (v !== lit) { lit = v; change = x.T; } }
  const dt = T - change; S.isLit = lit; S.lit = lit ? (change > -90 ? ss(0, .7, dt) * (1 + .25 * Math.exp(-dt * 3)) : 1) : 1 - ss(0, .16, dt); S.smoke = lit ? 99 : dt;
  S.lean = .22 * gu * (nz(T * 6.5) - .35) + .34 * Math.sin(t * 5) * ss(EV.snuff - 1.5, EV.snuff, t) * (t < EV.snuff ? 1 : 0) - .42 * ss(EV.snuff - .9, EV.snuff, t);
  const fl = 1 - .34 * gu * nz(T * 8.3) + .05 * Math.sin(T * 7.3) * Math.sin(T * 2.1 + 1) + .035 * Math.sin(T * 17.1 + Math.sin(T * 5)) - .28 * ss(EV.snuff - 1.4, EV.snuff - .1, t) * (.5 + .5 * Math.sin(t * 31)); S.glow = S.lit * fl;
  // pendulum, cup, water
  const w = Math.PI * 2 / SWING; S.amp = (1 - ss(EV.flickB - .6, EV.flickB + 2, t)) * ss(-.4, 1.8, t); let th2 = .27 * S.amp * Math.cos(Math.PI * 2 * (quiet ? T / SWING : phase(t))), cup = 0; let k = 0;
  for (const r of S.rip) r.set(9, 0);
  const jolt = T - (base + EV.clink); if (jolt > 0 && jolt < 4) { cup += Math.exp(-jolt * 3.2) * Math.sin(jolt * 44) * .5; S.rip[k++].set(jolt, .05); }
  for (let i = touches.length - 1; i >= 0; i--) { const d = T - touches[i].T; if (d < 0) continue; if (touches[i].kind === 'pendulum' && d < 14) th2 += .34 * Math.exp(-d * .42) * Math.sin(w * d); if (touches[i].kind === 'cup' && d < 4) cup += Math.exp(-d * 2.4) * Math.sin(d * 40); if (touches[i].kind === 'glass' && d < 4 && k < 4) S.rip[k++].set(d, .16); }
  S.theta2 = Math.max(-.62, Math.min(.62, th2)); S.cup = cup; S.bob.set(PEND.x + Math.sin(S.theta2) * PEND.len, TOP + PEND.hook - Math.cos(S.theta2) * PEND.len, PEND.z);
  const lf = t - EV.flash; S.flash = lf > 0 ? (calm.value ? .22 * ss(0, .5, lf) * (1 - ss(.9, 2, lf)) : lf < .09 ? 1 : lf < .17 ? .25 : Math.exp(-(lf - .17) * 3.6) * .85) : 0; S.win = 1 + .06 * Math.sin(T * .23) + 13 * S.flash; S.eye = Math.min(ss(-.1, 1.5, t) * (1 - .55 * Math.exp(-Math.pow((t - 1.55) / .16, 2))), 1 - ss(EV.eyes, EV.eyes + 1.2, t));
  return S;
}
export const newState = () => ({ sway: new THREE.Vector2(), petalPos: V(), petalQ: new THREE.Quaternion(), marblePos: V(), marbleQ: new THREE.Quaternion(), bob: V(), rip: [0, 0, 0, 0].map(() => new THREE.Vector2()) });

// where the eye should rest: distance targets for real things and for their images in the glass
const LOOK = [
  [EV.petal, 3.4, V(-.28, 1.0, .34)], [EV.marble, 5.2, V(-.05, TOP + .02, .40)], [EV.door, 5.0, V(-.6, 1.3, 4.2), true], [EV.snuff, 3.6, V(CANDLE.x, CANDLE.flame, CANDLE.z)], [EV.flickB, 3.4, null, true, true], [EV.flash, 3.4, null, true, true]];
export function focusAt(T, lead, cam, fwd) {
  const t = ((T % LOOP) + LOOP) % LOOP, o = V(.05, TOP + .08, .30); let real = true;
  const k0 = Math.floor(T / LOOP); for (const [at, len, p0, far, who] of LOOK) {
    let p = p0; if (who) { const w = PLACES[placeAt(k0, at + 1)]; if (!w) continue; p = V(w[0], 1.8, w[1]); }
    const m = t + lead - at, r = t - at;
    if (lead > 1.2 && m > -.5 && m < Math.min(len, lead - .7)) { o.copy(p); real = false; }
    else if (r > -.8 && r < len) { if (who && lead > 1.2) continue; if (far) { if (lead <= 1.2) { o.copy(p); real = false; } } else { o.copy(p); real = true; } }
  }
  if (lead > 1.2 && t > LOOP - lead + .3) { o.copy(LOOK[3][2]); real = false; }
  if (!real) o.z = .09 - o.z; return o.sub(cam).dot(fwd);
}
