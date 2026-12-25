// Synthesised sound. Each event is heard twice: first dull and distant, from inside the mirror, then plainly in the room.
import { EV, LOOP, stateAt, newState, touches, phase, noise1 as nz } from './timeline.js';
const PI2 = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
// what is heard and when: [sound, time, strength]
const SC = [['petal', EV.petal + 2.2], ['clink', EV.clink], ['knock', EV.knock, .8], ['knock', EV.knock + .95, .9], ['knock', EV.knock + 1.9, 1.15], ['latch', EV.latch], ['door', EV.door], ['snuff', EV.snuff], ['flick', EV.flickA], ['foot', EV.flickA + 1.15, .4], ['foot', EV.flickA + 2.05, .5], ['flick', EV.flickB], ['close', EV.close], ['shut', EV.shut], ['thunder', EV.flash]];
const NEAR = [['foot', 34.75, .9], ['foot', 35.75, 1.1], ['breath', 34.9], ['whisper', EV.flash + 2.2]]; for (let i = 0; i < 4; i++) NEAR.push(['heart', 33.9 + i * .92, .6 + i * .15]);
export class Sound {
  constructor() { this.on = false; this.S = newState(); this.off = null; this.done = 0; this.beat = 0; }
  build(c) {
    this.c = c; const sr = c.sampleRate, G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .22; lim.connect(c.destination); this.out = G(0, lim);
    const buf = (len, ch, fn) => { const b = c.createBuffer(ch, Math.ceil(len * sr), sr); for (let k = 0; k < ch; k++) fn(b.getChannelData(k), k); return b; };
    this.nb = buf(5, 1, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const rv = c.createConvolver(); rv.buffer = buf(3.6, 2, q => { let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * (.42 * Math.exp(-t * 1.9) + .04); q[i] = lp * Math.exp(-t * 2.1); } }); rv.connect(this.out);
    this.room = G(1, this.out); this.room.connect(G(.30, rv)); const lp = F('lowpass', 800, .5, rv); lp.connect(G(.14, this.out)); this.glass = G(.6, lp); this.near = G(1, this.out); this.near.connect(G(.10, rv));
    // a dry hinge: it sticks and slips, and the panel rings each time
    const creak = (len, r0, r1) => buf(len, 1, d => { const R = [[430, .9965, 1], [905, .995, .8], [1490, .993, .55], [2650, .988, .3]].map(([f, r, a]) => ({ a1: 2 * r * Math.cos(PI2 * f / sr), a2: -r * r, a, y1: 0, y2: 0 })); let ph = 0, w = 0, m = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length; w += (Math.random() - .5) * .0016; w *= .99995; const rate = (r0 + (r1 - r0) * u) * (1 + .55 * Math.sin(u * 17 + 2 * Math.sin(u * 9))) * Math.exp(w * 5); ph += rate / sr; let x = 0; if (ph > 1) { ph -= 1; x = rnd(.4, 1); } let s = 0; for (const q of R) { const y = x + q.a1 * q.y1 + q.a2 * q.y2; q.y2 = q.y1; q.y1 = y; s += y * q.a; } const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), .6) * (.45 + .55 * Math.pow(.5 + .5 * Math.sin(u * 23 + 1), 1.5)); d[i] = s * env; m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < d.length; i++) d[i] /= m; });
    this.B = { door: creak(4.4, 26, 64), close: creak(3.1, 60, 22), thunder: buf(7, 2, (d, k) => { let b = 0, l = 0, m = 0; const hit = [0, .09, .31, .62, 1.25, 2.1, 3.0].map(t => [t + rnd(0, .05) * (k + 1), rnd(.6, 1)]); for (let i = 0; i < d.length; i++) { const t = i / sr; let e = 0; for (const [a, g] of hit) if (t > a) e += g * Math.exp(-(t - a) * (a < .2 ? 7 : 3.4)) * Math.min(1, (t - a) * (a < .2 ? 400 : 14)); const w = Math.random() * 2 - 1; b += (w - b) * (.012 + .34 * Math.exp(-t * 9)); l += (b - l) * .5; d[i] = l * e * (1 + 1.4 * Math.exp(-t * 6)); m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < d.length; i++) d[i] = Math.tanh(4 * d[i] / m); }) };
    // the wind: a low body, a throat that slides between "oo" and "ah", and a whistle at the window frame
    const loop = (rate, off, to) => { const s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, off); };
    this.wind = {}; for (const k of ['room', 'glass']) {
      const w = this.wind[k] = { pan: c.createStereoPanner(), g: 0 }; w.all = G(1, w.pan); w.pan.connect(this[k]); w.body = G(0, w.all); w.low = F('lowpass', 240, .4, F('highpass', 70, .6, w.body)); loop(.61, .3, w.low); w.voice = G(0, w.all); w.f = [[310, 13, 1], [870, 15, .55], [2300, 11, .10]].map(([f, q, a]) => F('bandpass', f, q, G(a, w.voice))); w.f.forEach((b, i) => loop(.83 + i * .06, i + .7, b));
      w.howl = G(0, w.all); w.h = [F('bandpass', 420, 45, G(1, w.howl)), F('bandpass', 630, 50, G(.5, w.howl))]; loop(1, 2.2, w.h[0]); loop(.97, 3.1, w.h[1]); w.hiss = G(0, w.all); loop(1.1, 1.4, F('bandpass', 3100, .7, w.hiss));
    }
    this.roll = {}; for (const k of ['room', 'glass']) { const v = G(0, this[k]), b = F('bandpass', 420, 1.1, v); loop(.5, 0, b); this.roll[k] = { v, b }; }
    // dread: two notes a hair apart, low
    this.dread = G(0, this.out); const dl = F('lowpass', 260, .7, this.dread); for (const [f, a, type] of [[41.2, .5, 'sine'], [55, .35, 'triangle'], [58.3, .30, 'triangle'], [110, .10, 'sawtooth'], [116.8, .09, 'sawtooth']]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(G(a, dl)); o.start(0); }
    this.buzz = G(0, this.room); const bf = F('bandpass', 1900, 1.2, this.buzz); const bo = c.createOscillator(); bo.type = 'sawtooth'; bo.frequency.value = 100; bo.connect(bf); bo.start(0);
  }
  start(ctx) { if (!this.c) this.build(ctx || new (window.AudioContext || window.webkitAudioContext)()); if (!ctx) this.c.resume(); this.on = true; this.off = null; this.at = this.c.currentTime; this.out.gain.setTargetAtTime(.95, this.at, .5); }
  stop() { this.on = false; if (this.c) this.out.gain.setTargetAtTime(0, this.c.currentTime, .12); }
  hush() { if (this.c) { const t = this.c.currentTime; for (const k of ['room', 'glass']) { this.roll[k].v.gain.setTargetAtTime(0, t, .05); } this.buzz.gain.setTargetAtTime(0, t, .03); } }

  modes(dst, fs, g, dec, pan = 0, dt = 0) { const c = this.c, t = this.at + .002 + dt, p = c.createStereoPanner(); p.pan.value = pan; p.connect(dst); fs.forEach(([f, a, d]) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = f * rnd(.997, 1.003); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(a * g, t + .0015); v.gain.exponentialRampToValueAtTime(1e-5, t + dec * d); o.connect(v).connect(p); o.start(t); o.stop(t + dec * d + .05); }); }
  puff(dst, f0, f1, len, g, pan = 0, q = .8, dt = 0, rise = .18) { const c = this.c, t = this.at + dt, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(), p = c.createStereoPanner(); s.buffer = this.nb; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + len * rise); v.gain.exponentialRampToValueAtTime(1e-4, t + len); p.pan.value = pan; s.connect(b).connect(v).connect(p).connect(dst); s.start(t, Math.random() * 3); s.stop(t + len + .05); }
  sample(dst, b, g, pan) { const c = this.c, s = c.createBufferSource(), v = c.createGain(), p = c.createStereoPanner(); s.buffer = b; v.gain.value = g; p.pan.value = pan; s.connect(v).connect(p).connect(dst); s.start(this.at); }
  thud(dst, f, g, len, pan, dt = 0) { const c = this.c, t = this.at + dt, o = c.createOscillator(), v = c.createGain(), p = c.createStereoPanner(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + .045); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .004); v.gain.exponentialRampToValueAtTime(1e-4, t + len); p.pan.value = pan; o.connect(v).connect(p).connect(dst); o.start(t); o.stop(t + len + .02); }
  // a whispered word: breath pushed through a moving mouth. steps: [time, F1, F2, F3, loudness]
  mouth(dst, steps, g, pan, dt = 0) { const c = this.c, t = this.at + dt, end = steps[steps.length - 1][0], p = c.createStereoPanner(); p.pan.value = pan; p.connect(dst); [[1, 5, 1], [2, 8, .9], [3, 9, .55]].forEach(([i, q, a]) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.nb; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(steps[0][i], t); v.gain.setValueAtTime(0, t); for (const st of steps) { b.frequency.linearRampToValueAtTime(st[i], t + st[0] + .001); v.gain.linearRampToValueAtTime(st[4] * a * g, t + st[0] + .001); } s.connect(b).connect(v).connect(p); s.start(t, Math.random() * 3); s.stop(t + end + .05); }); }
  tick(dst, when, g, tock) { const k = this.at; this.at = when; const r = tock ? .80 : 1; this.puff(dst, 3600 * r, 2100 * r, .012, .55 * g, -.12, 1.5, 0, .05); this.modes(dst, [[1380 * r, .20, 1], [2240 * r, .13, .7], [3710 * r, .06, .5], [286 * r, .34, 2.4], [148 * r, .20, 3]], g, .045, -.12); this.modes(dst, [[1510 * r, .06, 1], [2600 * r, .04, .7]], g, .03, -.12, .028); this.at = k; }

  play(kind, where, k = 1) {
    if (!this.on) return; const d = this[where];
    if (kind === 'glass') this.modes(d, [[1870, .16, 1], [4310, .07, .6], [7480, .03, .35]], .9, 1.9, .35);
    if (kind === 'clink' || kind === 'cup') { this.modes(d, [[2630, .13, 1], [3920, .10, .7], [6120, .06, .5], [8800, .03, .3]], .8, .75, .05); if (kind === 'cup') this.modes(d, [[3410, .05, 1], [5630, .04, .6]], .7, .4, .08, .09); }
    if (kind === 'petal') this.puff(d, 2400, 1500, .16, .035, -.2);
    if (kind === 'knock') { this.thud(d, 82, .75 * k, .22, -.3); this.modes(d, [[196, .30, 1], [341, .20, .7], [612, .10, .45]], k, .15, -.3); this.puff(d, 1300, 500, .03, .5 * k, -.3, 1, 0, .05); }
    if (kind === 'latch') { this.puff(d, 1900, 700, .05, .45, -.35); this.modes(d, [[210, .2, 1], [530, .1, .5], [2900, .03, .8]], 1, .12, -.35); this.puff(d, 2600, 1500, .03, .3, -.35, 1, .16); }
    if (kind === 'door') this.sample(d, this.B.door, .34, -.35);
    if (kind === 'close') this.sample(d, this.B.close, .26, -.35);
    if (kind === 'shut') { this.thud(d, 58, .9, .5, -.35); this.modes(d, [[131, .3, .6], [247, .15, .4]], 1, .35, -.35); this.puff(d, 900, 300, .09, .5, -.35); }
    if (kind === 'snuff') { this.puff(d, 900, 240, .7, .5, .25, .6); this.puff(d, 2600, 900, .35, .14, .25); }
    if (kind === 'light') this.puff(d, 1400, 3200, .35, .16, .25);
    if (kind === 'pendulum') this.modes(d, [[1240, .10, 1], [2950, .06, .5]], .9, .5, -.1);
    if (kind === 'flick') { this.modes(d, [[3150, .05, 1], [4720, .03, .7]], 1, .25, -.2); this.modes(d, [[3150, .04, 1], [4720, .02, .7]], 1, .2, -.2, .42); this.thud(d, 38, .42, 1.9, 0, .1); this.puff(d, 180, 60, 1.6, .7, 0, 1, .1); }
    if (kind === 'foot') { const p = rnd(-.25, .25); this.thud(d, 64, .55 * k, .2, p); this.puff(d, 420, 160, .10, .5 * k, p, 1, 0, .1); this.modes(d, [[233, .05, 1], [388, .03, .7]], k, .3, p, .09); }
    if (kind === 'heart') { this.thud(d, 46, .8 * k, .17, 0); this.thud(d, 52, .5 * k, .15, 0, .26); this.modes(d, [[92, .16, 1]], k, .12, 0); }
    if (kind === 'breath') { this.mouth(d, [[0, 520, 1500, 2700, 0], [.55, 600, 1650, 2900, .5], [1.05, 640, 1750, 3000, 0]], .20, .8); this.mouth(d, [[0, 700, 1300, 2500, 0], [.25, 640, 1200, 2450, 1], [1.25, 480, 1000, 2300, 0]], .24, .8, 1.25); }
    if (kind === 'whisper') { const w = [[0, 560, 1300, 2500, 0], [.07, 600, 1350, 2500, .7], [.15, 420, 1750, 2300, .1], [.21, 330, 2000, 2350, 0], [.225, 380, 2100, 2500, 1.3], [.27, 540, 1950, 2600, 1], [.45, 590, 1800, 2550, .85], [.60, 380, 1650, 2500, .3], [.82, 280, 1500, 2400, 0]]; this.mouth(d, w, .62, -.85); this.mouth(d, w.map(x => [x[0] * 1.12, x[1] * .92, x[2] * .92, x[3] * .92, x[4]]), .56, .85, .34); }
    if (kind === 'thunder') { this.sample(d, this.B.thunder, .95, 0); const c = this.c, t = this.at, v = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(300, t + 2.6); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.085, t + .03); v.gain.exponentialRampToValueAtTime(1e-4, t + 2.9); f.connect(v).connect(d); for (const q of [220, 233.1, 311.1, 329.6, 466.2, 493.9, 659.3, 698.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(q * .94, t); o.frequency.linearRampToValueAtTime(q, t + .07); o.frequency.linearRampToValueAtTime(q * .90, t + 3); o.connect(f); o.start(t); o.stop(t + 3); } }
  }
  cues(p, n, where) {
    if (n <= p || n - p > .5) return; const b = Math.floor(n / LOOP) * LOOP, S = this.S;
    for (const [k, a, g] of SC) if (b + a > p && b + a <= n) { if (k === 'snuff' && !stateAt(b + a - .05, S).isLit) continue; this.play(k, where, g); }
    if (where === 'room') for (const [k, a, g] of NEAR) if (b + a > p && b + a <= n) this.play(k, 'near', g);
    for (const x of touches) if (x.T > p && x.T <= n) this.play(x.kind === 'candle' ? (stateAt(x.T + .01, S).isLit ? 'light' : 'snuff') : x.kind, where);
  }
  // one frame: p -> t in the room; A is the room now, B is what the mirror shows
  frame(p, t, lead, settled, A, B, at = this.c.currentTime) {
    this.at = at; const mir = lead > .3; this.cues(p, t, 'room'); if (mir && settled) this.cues(p + lead, t + lead, 'glass');
    // ticks are queued a little early on the audio clock, so they stay even when frames do not
    const o = at - t; if (this.off === null || Math.abs(o - this.off) > .07) { this.off = o; this.done = t; } else this.off += (o - this.off) * .04;
    const q = (T, dst, g) => { const m = Math.floor(T / LOOP), f = x => { const n = Math.floor(x / LOOP); return Math.floor(2 * phase(x - n * LOOP) + .5) + n * 1e4; }, b = f(T); if (b !== f(T - .002) && b % 1e4) { const S = stateAt(T, this.S); if (S.amp > .06) this.tick(this[dst], Math.max(at, this.off + T - (dst === 'glass' ? lead : 0)), g * (.35 + .65 * S.amp) * (1 + .5 * S.tense), b & 1); } };
    for (; this.done < t + .16; this.done += .002) { q(this.done, 'room', .92); if (mir && settled) q(this.done + lead, 'glass', .66); }
    if (at < this.beat) return; this.beat = at + .045;
    const X = (a, v, k = .12) => a.setTargetAtTime(v, at, k);
    for (const [k, S, m] of [['room', A, 1], ['glass', B, mir ? 1 : 0]]) {
      const w = this.wind[k], T = S.T, h = 1 - .994 * A.hush, g = S.gust, o1 = nz(T * .33 + 9), vow = Math.min(1, g * .75 + .35 * nz(T * .8 + 5)), hp = 250 + 330 * g + 120 * o1 + 26 * Math.sin(T * 2.3 + 2 * Math.sin(T * .7));
      X(w.all.gain, 2.1 * h * m, A.hush > .5 ? .35 : .08); X(w.body.gain, .035 + .20 * g * g); X(w.low.frequency, 150 + 520 * g); X(w.voice.gain, .62 * Math.pow(g, 1.8) + .012); [[310, 720], [870, 1180], [2300, 2500]].forEach(([a, b], i) => X(w.f[i].frequency, a + (b - a) * vow)); X(w.howl.gain, 2.6 * Math.pow(Math.max(0, g - .10), 1.5) + .05); X(w.h[0].frequency, hp); X(w.h[1].frequency, hp * 1.498 + 9 * Math.sin(T * 3.1)); X(w.hiss.gain, .03 * g * g); X(w.pan.pan, .55 * Math.sin(T * .31 + 1));
      const r = this.roll[k], v = m * S.speed; X(r.v.gain, v * .17, .05); X(r.b.frequency, 260 + v * 420, .05);
    }
    X(this.dread.gain, (.015 + .15 * B.fear + .05 * A.tense) * (1 - .93 * A.hush), .5); X(this.buzz.gain, A.open * .010 * (1 + 5 * Math.max(0, 1 - A.lamp)) * (A.lamp > .05 ? 1 : 0), .012);
  }
}
