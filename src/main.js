import * as THREE from 'three';
import { TOP, MIRROR, HALL, CUP, CANDLE, GLASS, PEND, LAMP, MARBLE } from './layout.js';
import { makeTextures } from './textures.js';
import { U } from './shaders.js';
import { decodeLight, buildScene } from './scene.js';
import { Post } from './post.js';
import { HEAD } from './figure.js';
import { Sound } from './sound.js';
import { LOOP, EV, stateAt, newState, focusAt, touches, idle, calm, ss } from './timeline.js';

const $ = id => document.getElementById(id), canvas = $('view'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WINc = new THREE.Vector3(.46, .70, 1), DOORc = new THREE.Vector3(1, .61, .23), CANc = new THREE.Vector3(1, .47, .15), DOORk = 7.2, CANk = .021;
const fail = t => { $('load').textContent = t; };

export async function boot(lightBytes) {
  let R; try { R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false }); } catch { return fail('This piece needs WebGL 2. Turn on hardware acceleration in your browser, then reload.'); }
  R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping; R.autoClear = true; R.setClearColor(0x000000, 0); R.info.autoReset = false;
  const hf = { type: THREE.HalfFloatType }, RT = (s) => new THREE.WebGLRenderTarget(8, 8, { ...hf, samples: s });
  const main = RT(4), mirrorRT = RT(4), back = RT(0), table = RT(0);
  const st = { mirrorRT, mirrorM: new THREE.Matrix4(), marbleRot: { value: new THREE.Matrix3() }, lit: { value: 1 }, lean: { value: 0 }, shake: { value: 0 }, ember: { value: 0 } };
  const light = await decodeLight(lightBytes), tex = makeTextures(R);
  const { scene, G, mv, wob, hinge, mirror } = buildScene(light, tex, st);
  const post = new Post(R), cam = new THREE.PerspectiveCamera(30, 1, .08, 30), mcam = new THREE.PerspectiveCamera(), tcam = new THREE.PerspectiveCamera();
  scene.add(new THREE.PointLight(0xffffff, 0));      // keeps the direct-light path compiled in
  U.uRefl.value = table.texture; U.uBack.value = back.texture;
  const show = (g, v) => { for (const m of G[g]) m.visible = v; }, all = v => { for (const g in G) if (Array.isArray(G[g])) show(g, v); };

  // ---- the room, seen from the table top, becomes the reflections
  { const grab = () => { const rt = new THREE.WebGLCubeRenderTarget(256, { ...hf, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(.05, 30, rt); c.position.set(0, 1.02, .45); c.update(R, scene); return rt; };
    const pm = new THREE.PMREMGenerator(R);
    // a blank environment of the same size first, so every shader is compiled once, in parallel, with its final settings
    const blank = new THREE.WebGLCubeRenderTarget(256, hf); scene.environment = U.uEnvB.value = pm.fromCubemap(blank.texture).texture; U.uCubeA.value = U.uCubeB.value = blank.texture; await R.compileAsync(scene, cam); mv.who.visible = false;
    show('props', false); show('clear', false); show('fx', false); mirror.material.uniforms.uPlain.value = 1; G.lamp.material.uniforms.uCap.value = 26;
    U.uWin.value.copy(WINc); const a = grab(); U.uWin.value.set(0, 0, 0); U.uDoor.value.copy(DOORc); U.uOpen.value = 1; hinge.rotation.y = 1.74; U.uDoorE.value.set(-.16, HALL.z0 + .84); const b = grab();
    U.uCubeA.value = a.texture; U.uCubeB.value = b.texture; scene.environment = pm.fromCubemap(a.texture).texture; U.uEnvB.value = pm.fromCubemap(b.texture).texture; all(true); mirror.material.uniforms.uPlain.value = 0; G.lamp.material.uniforms.uCap.value = 13; }

  // ---- write one moment into the scene
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), set = m => { m.matrixWorldNeedsUpdate = true; };
  function apply(S) {
    U.uWin.value.copy(WINc).multiplyScalar(S.win * 1.55); U.uDoor.value.copy(DOORc).multiplyScalar(DOORk * S.lamp); U.uSway.value.copy(S.sway); mv.who.visible = !!S.who; U.uFig.value.z = 0; if (S.who) { mv.who.position.set(S.who[0], 0, S.who[1]); mv.who.scale.setScalar(.94); mv.who.rotation.set(0, Math.atan2(S.who[0] - .35, S.who[1] + 1.2) * .8, .006 * Math.sin(S.T * .9)); HEAD.uHead.value.set(S.who[2] * 2.4 + S.jerk * .10, .16 + .03 * Math.sin(S.T * 1.35), S.jerk * .05); HEAD.uJaw.value = -.004 + .026 * S.gape; U.uFig.value.set(S.who[0], S.who[1], 1); } U.uOpen.value = S.open; U.uDoorE.value.set(S.doorEx, S.doorEz); U.uCandle.value.copy(CANc).multiplyScalar(CANk * S.glow); U.uFlame.value.set(CANDLE.x + S.lean * .01, CANDLE.flame, CANDLE.z);
    U.uT.value = S.T; U.uRip.value = S.rip; U.uSmoke.value = S.smoke; hinge.rotation.y = S.theta;
    mv.petal.matrix.compose(S.petalPos, S.petalQ, one); set(mv.petal); U.uPetal.value.set(S.petalPos.x, S.petalPos.y + .007, S.petalPos.z, .0135);
    mv.marble.matrix.compose(S.marblePos, q.identity(), one); set(mv.marble); U.uMarble.value.set(S.marblePos.x, S.marblePos.y, S.marblePos.z, MARBLE.r); st.marbleRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(S.marbleQ)).transpose(); U.uMarbleCol.value.set(...S.marbleCol);
    m4.makeRotationZ(S.theta2).setPosition(PEND.x, TOP + PEND.hook, PEND.z); mv.thread.matrix.copy(m4); set(mv.thread); mv.cap.matrix.copy(m4); set(mv.cap); mv.bob.matrix.makeTranslation(S.bob.x, S.bob.y, S.bob.z); set(mv.bob); U.uBob.value.set(S.bob.x, S.bob.y, S.bob.z, PEND.r);
    for (const k of ['cup', 'handle', 'tea', 'spoon']) { const s = k === 'spoon' ? -1.5 : 1, a = S.cup * .020 * s; if (!wob[k]) continue; wob[k].matrix.makeTranslation(CUP[0], TOP + .007, CUP[1]).multiply(m4.makeRotationFromEuler(new THREE.Euler(a * .6, 0, a))).multiply(m4.makeTranslation(-CUP[0], -TOP - .007, -CUP[1])); set(wob[k]); }
    st.lit.value = S.lit; st.lean.value = S.lean; st.shake.value = Math.abs(S.cup); st.ember.value = S.isLit ? 2.2 : 3 * Math.exp(-S.smoke * .7); mv.smoke.visible = S.smoke < 8;
  }

  // ---- reflected cameras
  const plane = new THREE.Plane(), cp = new THREE.Vector4(), qv = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), refl = new THREE.Matrix4(), look = new THREE.Vector3(), up = new THREE.Vector3();
  function reflectCam(out, n, d, mat) {              // plane: n.x + d = 0
    const R1 = p => p.addScaledVector(n, -2 * (n.dot(p) + d)); out.position.copy(cam.position); R1(out.position); look.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); R1(look); up.set(0, 1, 0).applyQuaternion(cam.quaternion).reflect(n); out.up.copy(up); out.lookAt(look);
    out.projectionMatrix.copy(cam.projectionMatrix); out.updateMatrixWorld(); out.matrixWorldInverse.copy(out.matrixWorld).invert(); mat.copy(bias).multiply(out.projectionMatrix).multiply(out.matrixWorldInverse);
    plane.normal.copy(n); plane.constant = d; plane.applyMatrix4(out.matrixWorldInverse); cp.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = out.projectionMatrix, e = P.elements;
    qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; out.projectionMatrixInverse.copy(P).invert();
  }
  const bound = (rt, pts, c, pad) => {               // limit work to the screen area that will be sampled
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (const p of pts) { v.copy(p).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    x0 = Math.max(-1, x0 - pad); x1 = Math.min(1, x1 + pad); y0 = Math.max(-1, y0 - pad); y1 = Math.min(1, y1 + pad); rt.scissorTest = true; const w = rt.width, h = rt.height; rt.scissor.set(Math.floor((x0 + 1) / 2 * w), Math.floor((y0 + 1) / 2 * h), Math.max(1, Math.ceil((x1 - x0) / 2 * w)), Math.max(1, Math.ceil((y1 - y0) / 2 * h)));
  };
  const M = MIRROR, mPts = [[M.x0, M.y0], [M.x1, M.y0], [M.x0, M.y1], [M.x1, M.y1]].map(p => new THREE.Vector3(p[0], p[1], M.z)), clearPts = [];
  for (const y of [0, GLASS.h + .02]) for (const s of [-1, 1]) clearPts.push(new THREE.Vector3(GLASS.x + s * .06, TOP + y, GLASS.z), new THREE.Vector3(GLASS.x, TOP + y, GLASS.z + s * .06)); const mp = [new THREE.Vector3(), new THREE.Vector3()];
  const draw = (rt, c) => { R.setRenderTarget(rt); R.render(scene, c); };
  function prepass(c, S) { mp[0].copy(S.marblePos).add(v.set(-.05, -.02, 0)); mp[1].copy(S.marblePos).add(v.set(.05, .05, 0)); bound(back, [...clearPts, ...mp], c, .5); U.uBackM.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); show('clear', false); draw(back, c); show('clear', true); }
  function render(S, F) {
    // 1. the later moment, from behind the glass
    apply(F); reflectCam(mcam, v.set(0, 0, 1).clone(), -M.z, st.mirrorM); U.uReflOn.value = 0; mirror.visible = false; prepass(mcam, F); bound(mirrorRT, mPts, cam, .02); draw(mirrorRT, mcam); mirror.visible = true;
    // 2. this moment, mirrored in the varnish of the table
    apply(S); show('room', false); show('furniture', false); show('hall', false); mirror.material.uniforms.uPlain.value = 1; reflectCam(tcam, new THREE.Vector3(0, 1, 0), -TOP - .0004, U.uReflM.value); show('clear', false); draw(table, tcam); show('clear', true); mirror.material.uniforms.uPlain.value = 0; show('room', true); show('furniture', true); show('hall', true);
    // 3. this moment
    U.uReflOn.value = 1; show('hall', false); prepass(cam, S); draw(main, cam); show('hall', true);
  }

  // ---- size and quality
  let q0 = 1, W = 0, H = 0; const DPR = () => Math.min(devicePixelRatio || 1, 2);
  function size() {
    const w = innerWidth, h = innerHeight, max = Math.sqrt(2.6e6 / (w * h)), s = Math.min(DPR(), max) * q0; W = Math.max(2, Math.round(w * s)); H = Math.max(2, Math.round(h * s)); R.setPixelRatio(1); R.setSize(W, H, false);
    main.setSize(W, H); mirrorRT.setSize(Math.round(W * .8), Math.round(H * .8)); back.setSize(Math.round(W * .75), Math.round(H * .75)); table.setSize(Math.round(W * .5), Math.round(H * .5)); post.size(W, H);
    cam.aspect = w / h; const wide = w / h; cam.fov = wide > 1.25 ? 29.5 : Math.min(62, 2 * Math.atan(Math.tan(40 * Math.PI / 360) / wide) * 180 / Math.PI); cam.updateProjectionMatrix();
  }
  addEventListener('resize', size); size();

  // ---- clock, pointer, controls
  const A = newState(), B = newState(); let t = 0, lead = 4, leadGoal = 4, paused = false, last = 0, px = 0, py = 0, sx = 0, sy = 0, focus = 1.7, slow = 0, seen = 0, fear = 0, push = 0, near = false; const seenAt = new THREE.Vector3(0, 1.7, -3), goal = new THREE.Vector3(0, 1.7, -3), ray0 = new THREE.Vector3(); const snd = new Sound(); const fwd = new THREE.Vector3(), tgt = new THREE.Vector3();
  addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; });
  const touch = kind => { if (idle.value) return; const T = t + leadGoal; touches.push({ T, kind, from: t }); if (touches.length > 40) touches.shift(); if (leadGoal > .3) say(kind === 'candle' ? 'The mirror goes first.' : 'The mirror felt it first.', 2.6); };
  const tiles = [...document.querySelectorAll('[data-touch]')].map(b => { b.onclick = () => touch(b.dataset.touch); return { b, k: b.dataset.touch, w: 0, g: 0 }; });
  // each button fills while the touch travels from the mirror to the room, then flashes as it lands
  const fill = () => { for (const o of tiles) { let w = 0, g = 0; for (const x of touches) if (x.kind === o.k) { if (x.T > t) w = Math.max(w, (t - x.from) / (x.T - x.from)); else g = Math.max(g, 1 - (t - x.T) / .9); } w = Math.round(w * 200) / 200; g = Math.round(Math.max(0, g) * 50) / 50; if (w !== o.w) o.b.style.setProperty('--w', o.w = w); if (g !== o.g) o.b.style.setProperty('--g', o.g = g); } };
  const ray = new THREE.Raycaster(), hits = [['glass', new THREE.Vector3(GLASS.x, TOP + .05, GLASS.z), .055], ['cup', new THREE.Vector3(CUP[0], TOP + .035, CUP[1]), .075], ['candle', new THREE.Vector3(CANDLE.x, TOP + .10, CANDLE.z), .075], ['pendulum', new THREE.Vector3(PEND.x, TOP + .09, PEND.z), .085]];
  const pick = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); let best = null, bd = 1e9; for (const [k, p, r] of hits) for (const z of [0, 1]) { const c = z ? new THREE.Vector3(p.x, p.y, 2 * M.z - p.z) : p, d = ray.ray.distanceToPoint(c); if (d < r && d / r < bd) { bd = d / r; best = k; } } return best; };
  canvas.addEventListener('click', e => { const k = pick(e); if (k) touch(k); }); canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) ? 'pointer' : ''; });
  const lab = $('leadOut'), rng = $('lead'); const setLead = () => { leadGoal = +rng.value; lab.textContent = leadGoal === 0 ? 'In step' : `${leadGoal.toFixed(1)} s`; rng.setAttribute('aria-valuetext', leadGoal === 0 ? 'In step with the room' : `${leadGoal.toFixed(1)} seconds ahead`); rng.style.setProperty('--p', leadGoal / 8 * 100 + '%'); }; rng.oninput = () => { setLead(); if (leadGoal === 0) say('Now it is only a mirror.', 4); }; setLead();
  const pb = $('pause'), sb = $('sound'), ab = $('about'), pan = $('panel'); const setPause = p => { paused = p; pb.lastElementChild.textContent = p ? 'Play' : 'Pause'; pb.toggleAttribute('data-on', p); if (p) snd.hush(); }; pb.onclick = () => setPause(!paused);
  sb.onclick = () => { try { snd.on ? snd.stop() : snd.start(); } catch { } sb.setAttribute('aria-pressed', snd.on); sb.toggleAttribute('data-on', snd.on); };
  const openP = v => { pan.hidden = !v; ab.setAttribute('aria-expanded', v); }; ab.onclick = () => openP(pan.hidden); $('close').onclick = () => { openP(false); ab.focus(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') openP(false); if (e.key === ' ' && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); setPause(!paused); } });
  let capUntil = 0; const cap = $('say'); function say(s, d) { if (cap.textContent !== s) cap.textContent = s; cap.classList.add('on'); capUntil = performance.now() + d * 1000; }
  const LINES = [[1.0, 3.4, ['Watch the mirror.', 'You have been here before.', 'You should not have stayed.'], 1], [EV.petal + .5, 3.4, ['You have already seen this petal fall.', 'Again.', ''], 2], [EV.marble - 2.2, 2.8, ['', 'Was the marble always that colour?', ''], 0], [EV.clink - .2, 3, ['You knew it would stop there.', '', 'You know what comes next.'], 2], [EV.knock + 1.9, 2.6, ['You heard that knock before it came.', 'Do not answer it.', ''], 2], [EV.door + 1.2, 3.2, ['You were expecting the door.', 'You closed that door.', 'It never closed.'], 2], [EV.flickB + 1, 3.4, ['There was no one there before.', 'It was further away last time.', 'It knows where you are standing.'], 2, 1], [EV.flash + 2.3, 2.8, ['It is not in the mirror any more.', 'It is not in the mirror any more.', 'Do not turn around.'], 2]];

  function step(dt, now) {
    const p = t; if (!paused) t += dt; lead += (leadGoal - lead) * (1 - Math.exp(-dt * 5)); if (Math.abs(lead - leadGoal) < .002) lead = leadGoal;
        const n = Math.floor(t / LOOP); if (!paused && !idle.value && lead > 1.2) for (const [a, d, f, , early] of LINES) { const T = n * LOOP + a - (early ? lead : 0); if (T > p && T <= t) { const s = f[n % 3]; if (s) say(s, d); } } if (now > capUntil) cap.classList.remove('on');
    const k = 1 - Math.exp(-dt * 2.2); sx += (px - sx) * k; sy += (py - sy) * k; const br = reduce ? 0 : 1;
    cam.position.set(.50 + sx * .13 + br * .012 * Math.sin(now * .00031), 1.285 - sy * .06 + br * .006 * Math.sin(now * .00043 + 1), 1.80); fear += ((idle.value ? 0 : B.fear || 0) - fear) * (1 - Math.exp(-dt * .9)); { const m = (t + lead) % LOOP, k = idle.value ? 0 : ss(EV.flash - 3.6, EV.flash - .3, m) * (1 - ss(EV.flash + .9, EV.flash + 2.6, m)); if (B.who) seenAt.set(B.who[0] + .16 * Math.sin(-(B.who[2] * 2.4 + B.jerk * .10)), 1.735, 2 * M.z - B.who[1] + .06); push = k; if (near !== k > .25) document.body.classList.toggle('near', near = k > .25); } cam.zoom = 1 + .11 * fear + 1.9 * push; cam.updateProjectionMatrix(); tgt.set(.015 + sx * .02, (H > W ? 1.035 : .985) + .19 * Math.min(1, fear * 1.45), .1); goal.lerp(seenAt, 1 - Math.exp(-dt * 5)); if (push > 0) { ray0.copy(goal).sub(cam.position); ray0.multiplyScalar(1.7 / -ray0.z).add(cam.position); tgt.lerp(ray0, push); } if (aim) { tgt.set(aim[0], aim[1], aim[2]); cam.fov = aim[3]; cam.updateProjectionMatrix(); } cam.lookAt(tgt); cam.updateMatrixWorld(); cam.getWorldDirection(fwd);
    const fg = push > .12 && B.who ? v.copy(seenAt).sub(cam.position).dot(fwd) : idle.value ? focusAt(1, 0, cam.position, fwd) : focusAt(t, lead, cam.position, fwd); focus = 1 / (1 / focus + (1 / fg - 1 / focus) * (1 - Math.exp(-dt * 3.4)));
    stateAt(t + lead, B); stateAt(t, A); fill(); if (snd.on && !paused) snd.frame(p, t, lead, lead === leadGoal, A, B);
  }
  function paint() { render(A, B); post.run(main, { focus, time: t % 7, exposure: 6.6, eye: reduce ? 1 : A.eye, fear }); R.info.reset(); }
  const loop = now => {
    requestAnimationFrame(loop); const raw = (now - last) / 1000 || 0; last = now; const dt = Math.min(.25, Math.max(0, raw)); step(dt, now); paint();
    if (raw < .14 && ++seen > 20) { slow = slow * .95 + raw * .05; if (seen > 90 && !hold) { if (slow < 1 / 57 && q0 < ceil) { q0 = Math.min(ceil, q0 * 1.12); size(); seen = 0; slow = 0; } else if (slow > 1 / 34 && q0 > .5) { ceil = q0 * .95; q0 = Math.max(.5, q0 * Math.max(.75, Math.sqrt(1 / 45 / slow))); size(); seen = 0; slow = 0; } } }
  }; let hold = false, aim = null, ceil = 1;
  calm.value = reduce;
  // ---- the way in. A click is also what lets the browser play sound
  const enter = quiet => { idle.value = false; t = 0; fear = 0; touches.length = 0; setPause(false); if (!quiet) try { snd.start(); } catch { } sb.setAttribute('aria-pressed', snd.on); sb.toggleAttribute('data-on', snd.on); document.body.classList.remove('waiting'); $('door').inert = true; for (const e of document.querySelectorAll('nav,footer')) e.inert = false; pb.focus({ preventScroll: true }); pb.blur(); };
  $('enter').onclick = () => enter(false); $('hush').onclick = () => enter(true); for (const e of document.querySelectorAll('nav,footer')) e.inert = true;
  if (reduce) setPause(true);
  window.dejavu = { seenAt, enter, snd, state: T => stateAt(T, newState()), bench: n => { const g = R.getContext(), px = new Uint8Array(4), f = k => { const a = performance.now(); for (let i = 0; i < n; i++) k(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return +((performance.now() - a) / n).toFixed(1); }; R.setRenderTarget(null); f(paint); const o = { all: f(paint), post: f(() => post.run(main, { focus, time: 1, exposure: 6, eye: 1 })), main: f(() => { draw(main, cam); R.setRenderTarget(null); }), mirror: f(() => { mirror.visible = false; draw(mirrorRT, mcam); mirror.visible = true; R.setRenderTarget(null); }), table: f(() => { show('room', false); show('furniture', false); show('hall', false); show('clear', false); draw(table, tcam); all(true); R.setRenderTarget(null); }), back: f(() => { draw(back, cam); R.setRenderTarget(null); }) }; return JSON.stringify(o); }, seek: x => { t = x; for (let i = 0; i < 40; i++) step(0.0001, 0); const f = focusAt(t, lead, cam.position, fwd); focus = f; }, pause: setPause, hold: v2 => { hold = v2; }, info: () => ({ q0, W, H, ms: slow * 1000, t, lead, focus }), aim: a => { aim = a; if (!a) size(); }, tick: d => { step(d, performance.now()); }, quality: x => { q0 = x; size(); }, U, cam, mv, G, R };
  step(1e-4, 0); paint();
  { // time a few frames on this machine and pick a resolution it can keep up with
    const g = R.getContext(), px1 = new Uint8Array(4), done = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px1); paint(); done(); const a = performance.now(); for (let i = 0; i < 4; i++) paint(); done(); const ms = (performance.now() - a) / 4; if (ms > 24) { q0 = Math.max(.55, Math.sqrt(22 / ms)); size(); paint(); } }
  document.body.classList.add('ready'); $('load').remove(); $('enter').focus({ preventScroll: true }); last = performance.now(); requestAnimationFrame(loop);
}
