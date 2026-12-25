import * as THREE from 'three';
import { TOP, ROOM, HALL, DOOR, WIN, LAMP, MIRROR, PEND, CUP, CANDLE, GLASS, MARBLE } from './layout.js';
import { buildStatic, buildRects, rectGeometry, buildDoor, buildDoorKnob, loosePetal, marbleGeo } from './geometry.js';
import { outerGeo } from './glass.js';
import { buildFigure } from './figure.js';
import { U, patch, glassMaterial, marbleMaterial, flameMaterial, smokeMaterial, mirrorMaterial, emitMaterial } from './shaders.js';

export async function decodeLight(bytes) {
  const s = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))), pl = new Uint8Array(await s.arrayBuffer()), n = pl.length / 2, a = new Uint16Array(n);
  for (let i = 0; i < n; i++) a[i] = pl[i] | pl[n + i] << 8;
  const W = a[0], H = a[1], nv = a[2] | a[3] << 16, rgba = new Uint16Array(W * H * 4); for (let i = 0; i < W * H; i++) { rgba[i * 4] = a[4 + i * 3]; rgba[i * 4 + 1] = a[5 + i * 3]; rgba[i * 4 + 2] = a[6 + i * 3]; rgba[i * 4 + 3] = 15360; }
  const t = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const hv = a.subarray(4 + W * H * 3), verts = new Float32Array(hv.length); for (let i = 0; i < hv.length; i++) verts[i] = THREE.DataUtils.fromHalfFloat(hv[i]);
  return { tex: t, verts, nv, W, H };
}

export function buildScene(L, tex, st) {
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true; const G = { room: [], furniture: [], props: [], clear: [], fx: [], mirror: [], hall: [] };
  U.uLM.value = L.tex; U.uSmudge.value = tex.smudge; const S = o => new THREE.MeshPhysicalMaterial(o), T = (t, k) => ({ [k]: { value: t } });
  const wood = (kind, scaleUV, extra) => `vec2 wp=${scaleUV}; vec4 wt=texture2D(uAlb,wp); diffuseColor.rgb*=wt.rgb*wt.rgb;`;
  const wn = (h, fade) => `{ vec2 ux=dFdx(wp),uy=dFdy(wp); normal=bumpN(normal,wt.a*${h},texture2D(uAlb,wp+ux).a*${h},texture2D(uAlb,wp+uy).a*${h},${fade}); }`;
  const smud = (r, a, b) => `vec4 sm=texture2D(uSmudge,vU*vec2(${r})); roughnessFactor=clamp(roughness*(1.+${a}*(sm.r-.5))+${b}*(sm.g*.5+sm.b*.6),.03,1.);`;
  const alb = 'uniform sampler2D uAlb;';
  const wl = tex.walnut.metres;
  const mk = {
    wood: () => patch(S({ roughness: .42 }), { mode: 'vertex', pars: alb, uniforms: T(tex.walnut, 'uAlb'), map: wood('', `vec2(vW.x+.85,abs(normalize(vNW).y)>.7?vW.z+.1:vW.y*1.0+.31)/vec2(${wl[0]},${wl[1]})`), rough: 'roughnessFactor=mix(.60,.36,wt.a);', normal: wn('.00020', '1.') }),
    woodTop: () => patch(S({ roughness: .3 }), { mode: 'atlas', top: true, pars: alb, uniforms: T(tex.walnut, 'uAlb'), map: wood('', `vec2(vW.x+.85,vW.z+.1)/vec2(${wl[0]},${wl[1]})`), rough: 'vec4 sm=texture2D(uSmudge,vW.xz*2.3); roughnessFactor=clamp(mix(.50,.25,wt.a)+.10*(sm.r-.5)+.05*sm.b,.12,1.);', normal: wn('.00013', '1.') }),
    plaster: () => patch(S({ roughness: .86, specularIntensity: .5 }), { mode: 'atlas', pars: alb, uniforms: T(tex.plaster, 'uAlb'), map: wood('', 'vU/1.3'), normal: wn('.0007', '1.') }),
    ceiling: () => patch(S({ roughness: .9, color: 0xd9d8d2, specularIntensity: .3 }), { mode: 'atlas' }),
    floor: () => patch(S({ roughness: .5 }), { mode: 'atlas', pars: alb, uniforms: T(tex.boards, 'uAlb'), map: wood('', 'vW.xz/2.1'), rough: 'roughnessFactor=mix(.75,.42,wt.a);', normal: wn('.0010', '.8') }),
    paintWhite: () => patch(S({ roughness: .38, color: new THREE.Color(.70, .70, .665) }), { mode: 'vertex' }),
    brass: () => patch(S({ metalness: 1, roughness: .20, color: new THREE.Color(.83, .60, .30) }), { mode: 'vertex', map: 'float pat=texture2D(uSmudge,vU*vec2(2.,1.3)+.3).r; diffuseColor.rgb*=mix(vec3(.55,.46,.38),vec3(1.),smoothstep(.28,.62,pat)); float keyE=clamp(dot(vBake,vec3(7.,20.,.05)),0.,1.); diffuseColor.rgb*=mix(.35,1.,sqrt(keyE));', rough: smud('3.,1.', '1.1', '.16') }),
    gold: () => patch(S({ metalness: 1, roughness: .40, color: new THREE.Color(.60, .41, .20) }), { mode: 'vertex', pars: 'vec2 gp;', map: 'gp=vec2(vU.x*4.,vU.y*30.); float wr=fbm(gp*3.); float bole=smoothstep(.56,.66,fbm(vW.xy*30.)*.7+wr*.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.055,.03),bole*.8); diffuseColor.rgb*=.75+.5*wr;', rough: 'roughnessFactor=.32+.4*wr+.2*bole;', normal: 'vec2 wp=vW.xy*2.; { vec2 ux=dFdx(wp),uy=dFdy(wp); normal=bumpN(normal,texture2D(uSmudge,wp).r*.0012,texture2D(uSmudge,wp+ux).r*.0012,texture2D(uSmudge,wp+uy).r*.0012,1.); }' }),
    glaze: () => patch(S({ roughness: .22, color: new THREE.Color(.045, .062, .070), clearcoat: 1, clearcoatRoughness: .07 }), { mode: 'vertex', map: 'float hy=(vW.y-.82)/.21; float n1=fbm(vec2(vU.x*9.,hy*7.)), run=smoothstep(.80,1.02,hy+.18*(vn(vec2(vU.x*26.,2.))-.5)+.1*n1); diffuseColor.rgb*=.6+.9*n1; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.27,.215),run*.8); diffuseColor.rgb+=vec3(.05,.06,.06)*smoothstep(.62,.70,vn(vU*vec2(170.,130.))); float foot=smoothstep(.030,.018,hy); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.17,.12),foot);' }),
    ebony: () => patch(S({ roughness: .30, color: new THREE.Color(.026, .021, .019) }), { mode: 'vertex', rough: smud('4.,1.', '.8', '.12') }),
    china: () => patch(S({ roughness: .13, color: new THREE.Color(.79, .785, .755), ior: 1.52 }), {
      mode: 'vertex', map: `vec2 cc=vW.xz-vec2(${CUP}); float cr=length(cc), cyy=vW.y-${TOP}; float onC=step(.024,cyy)*step(cr,.0445); 
        float b1=smoothstep(.0011,.0007,abs(cyy-.0628))*onC*step(.0385,cr), b2=smoothstep(.0005,.0002,abs(cyy-.0598))*onC*step(.0385,cr), b3=smoothstep(.0013,.0009,abs(cr-.0700))*step(cyy,.0215), b4=smoothstep(.0005,.0002,abs(cr-.0665))*step(cyy,.0215);
        float bl=clamp(b1+b2+b3+b4,0.,1.)*(.80+.3*vn(vec2(atan(cc.y,cc.x)*30.,1.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.020,.040,.17),bl*.93);`, rough: smud('2.,2.', '.5', '.05') }),
    tea: () => patch(S({ roughness: .02, color: new THREE.Color(.055, .014, .004), ior: 1.34 }), { mode: 'vertex', pars: 'uniform vec2 uRip[4]; uniform float uShake;', uniforms: { uShake: st.shake }, map: `vec2 tc=vW.xz-vec2(${CUP}); float trr=length(tc)/.0388; diffuseColor.rgb*=mix(1.,3.4,smoothstep(.72,1.,trr));`, normal: 'float trr2=length(tc); normal=normalize(normal+(viewMatrix*vec4(tc.x,0.,tc.y,0.)).xyz/max(trr2,1e-4)*sin(trr2*820.-uT*70.)*uShake*.05);' }),
    silver: () => patch(S({ metalness: 1, roughness: .16, color: new THREE.Color(.86, .84, .80) }), { mode: 'vertex', side: 2, rough: smud('1.,2.', '1.', '.18') }),
    wax: () => patch(S({ roughness: .38, color: new THREE.Color(.80, .745, .62), specularIntensity: .8 }), { mode: 'vertex', emissive: 'float wy=uFlame.y-.012-vW.y; totalEmissiveRadiance+=vec3(1.,.40,.10)*uCandle.r*(150.*exp(-max(wy,0.)/.011)+22.*exp(-max(wy,0.)/.034));' }),
    wick: () => patch(S({ roughness: .9, color: new THREE.Color(.012, .010, .009) }), { mode: 'vertex', pars: 'uniform float uEmber;', uniforms: { uEmber: st.ember }, emissive: 'totalEmissiveRadiance+=vec3(1.,.16,.02)*uEmber*smoothstep(.72,1.,vU.y);' }),
    stem: () => patch(S({ roughness: .42, color: new THREE.Color(.105, .20, .055) }), { mode: 'vertex', sway: true, map: 'diffuseColor.rgb*=.75+.5*vn(vec2(vU.x*18.,vU.y*3.));' }),
    leaf: () => patch(S({ roughness: .40, color: new THREE.Color(.085, .175, .075), side: THREE.DoubleSide }), { mode: 'vertex', sway: true, map: 'float ve=vn(vec2(vU.x*46.,vU.y*2.)); diffuseColor.rgb*=.62+.62*ve; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.25,.17),.40*smoothstep(.3,.8,fbm(vU*vec2(6.,14.)))); diffuseColor.rgb*=1.-.3*smoothstep(.05,.0,abs(vU.x-.5));', rough: 'roughnessFactor=.36+.2*ve;' }),
    petal: () => patch(S({ roughness: .46, color: 0xffffff, side: THREE.DoubleSide, specularIntensity: .7 }), { mode: 'vertex', sway: true, map: PETAL }),
    pistil: () => patch(S({ roughness: .6, color: new THREE.Color(.33, .36, .10) }), { mode: 'vertex', sway: true }),
    void: () => new THREE.MeshBasicMaterial({ color: 0x000000 }),
  }, cache = {}, mat = n => cache[n] ||= mk[n]();
  const roomNames = /skirt|casing|jamb|winCasing|sill|rev|mullion|stile|bar|chair/, furn = /board|body|drawer|knob|leg/; let o = 0; const list = buildStatic(), wob = {}, clones = [];
  const bakeAttr = (g) => { const n = g.attributes.position.count; g.setAttribute('aBake', new THREE.BufferAttribute(L.verts.slice(o * 3, (o + n) * 3), 3)); o += n; return g; };
  const put = (m, ...gs) => { m.matrixAutoUpdate = false; scene.add(m); gs.forEach(g => G[g].push(m)); return m; };
  // merge neighbours that share a material, to keep draw calls low
  const packs = new Map();
  for (const s of list) { bakeAttr(s.g); const grp = roomNames.test(s.name) ? 'room' : furn.test(s.name) ? 'furniture' : s.name === 'lampCord' ? 'hall' : 'props'; const own = /^(cup|handle|tea|spoon)$/.test(s.name) ? s.name : ''; const k = grp + '|' + s.mat + '|' + own; (packs.get(k) || packs.set(k, []).get(k)).push(s); }
  for (const [k, ss] of packs) { const [grp, mt, own] = k.split('|'); const m = put(new THREE.Mesh(mergeBaked(ss.map(s => s.g)), mat(mt)), grp); m.name = own || mt; if (own) wob[own] = m; if (grp !== 'room' && grp !== 'hall') clones.push(m); }
  const doorG = bakeAttr(buildDoor()), hinge = new THREE.Group(); hinge.position.set(DOOR.x1, 0, HALL.z0);
  const door = new THREE.Mesh(doorG, mat('paintWhite')), knob = new THREE.Mesh(buildDoorKnob(), patch(S({ metalness: 1, roughness: .25, color: new THREE.Color(.8, .57, .28) }))); for (const m of [door, knob]) { m.position.set(-DOOR.x1, 0, -HALL.z0); hinge.add(m); } scene.add(hinge); G.room.push(hinge);
  const { rects } = buildRects();
  for (const r of rects) { const g = rectGeometry(r, L.W, L.H); g.setAttribute('aLM', g.attributes.uv1); const m = put(new THREE.Mesh(g, mat(r.mat)), r.name === 'top' ? 'furniture' : r.name[0] === 'h' ? 'hall' : 'room'); m.name = r.name; if (r.name === 'top') clones.push(m); }
  G.wall = scene.children.find(m => m.name === 'wallM'); G.top = scene.children.find(m => m.name === 'top');

  // sky and hall lamp
  const sky = put(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), emitMaterial('sky')), 'room'); sky.matrix.makeRotationY(Math.PI / 2).setPosition(ROOM.x0 - .5, 1.65, 1);
  const lamp = put(new THREE.Mesh(new THREE.SphereGeometry(LAMP.r, 32, 20), emitMaterial('lamp')), 'hall'); lamp.matrix.makeTranslation(LAMP.x, LAMP.y, LAMP.z); G.lamp = lamp;

  // mirror
  const M = MIRROR, mw = M.x1 - M.x0 - 2 * M.frame, mh = M.y1 - M.y0 - 2 * M.frame, mirror = put(new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), mirrorMaterial(st.mirrorRT.texture, st.mirrorM)), 'mirror'); mirror.matrix.makeTranslation(0, (M.y0 + M.y1) / 2, M.z);

  // things that move
  const mv = {};
  mv.petal = put(new THREE.Mesh(loosePetal(), patch(S({ roughness: .46, color: 0xffffff, side: THREE.DoubleSide, specularIntensity: .7 }), { map: PETAL })), 'props');
  mv.bob = put(new THREE.Mesh(new THREE.SphereGeometry(PEND.r, 48, 32), patch(S({ metalness: 1, roughness: .09, color: new THREE.Color(.87, .64, .33) }), { rough: smud('2.,1.', '.9', '.10') })), 'props');
  const thr = new THREE.CylinderGeometry(.0004, .0004, PEND.len, 6); thr.translate(0, -PEND.len / 2, 0); const cap = new THREE.CylinderGeometry(.0022, .0036, .005, 16); cap.translate(0, -PEND.len + PEND.r + .0015, 0);
  mv.thread = put(new THREE.Mesh(thr, patch(S({ roughness: .7, color: new THREE.Color(.35, .31, .25) }))), 'props'); mv.cap = put(new THREE.Mesh(cap, mv.bob.material), 'props');
  mv.marble = put(new THREE.Mesh(marbleGeo(MARBLE.r), marbleMaterial(st.marbleRot)), 'clear');
  mv.glass = put(new THREE.Mesh(outerWithLid(), glassMaterial()), 'clear');
  const bill = new THREE.PlaneGeometry(1, 1, 1, 1), fxm = (m, ord) => { const x = put(new THREE.Mesh(bill, m), 'fx'); x.frustumCulled = false; x.renderOrder = ord; return x; };
  mv.flame = fxm(flameMaterial(st), 3); mv.smoke = fxm(smokeMaterial('snuff'), 4); mv.smoke.material.uniforms.uO.value.set(CANDLE.x + .003, TOP + .139, CANDLE.z); mv.steam = fxm(smokeMaterial('tea'), 4); mv.steam.material.uniforms.uO.value.set(CUP[0], TOP + .058, CUP[1]);

  // the visitor, inside a holder so that she can be hidden without the room's own show and hide undoing it
  const who = mv.who = buildFigure(), holder = new THREE.Group(); holder.add(who); scene.add(holder); G.room.push(holder);

  // the next room is this room: the same still life again, at the far end of the hall
  const far = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(-1.42, 0, HALL.z1);
  for (const m of clones) { const c = put(new THREE.Mesh(m.geometry, m.material === mat('woodTop') ? G.topPlain ||= patch(S({ roughness: .4 }), { mode: 'atlas', pars: alb, uniforms: T(tex.walnut, 'uAlb'), map: wood('', 'vU/vec2(1.7,.85)') }) : m.material), 'hall'); c.matrix.copy(far); }
  const fm = put(new THREE.Mesh(mirror.geometry, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform vec3 uWin,uDoor; void main(){ gl_FragColor=vec4(uDoor*(.010+.012*smoothstep(.32,.36,v.x)*smoothstep(.66,.62,v.x)*smoothstep(.75,.7,v.y))+uWin*.03,1./gl_FragCoord.w); }' })), 'hall'); fm.matrix.copy(far).multiply(mirror.matrix);
  const ff = flameMaterial(st); ff.uniforms.uO.value.set(CANDLE.x, TOP + .131, CANDLE.z).applyMatrix4(far); fxm(ff, 2);
  scene.updateMatrixWorld(true);
  return { scene, G, mv, wob, hinge, mirror };
}
function outerWithLid() {
  const g = outerGeo(), lid = new THREE.CircleGeometry(GLASS.r1, 96); lid.rotateX(-Math.PI / 2); lid.translate(GLASS.x, TOP + GLASS.h, GLASS.z);
  const a = g.attributes, n = a.position.count, P = [...a.position.array, ...lid.attributes.position.array], N = [...a.normal.array, ...lid.attributes.normal.array], I = [...g.index.array, ...[...lid.index.array].map(i => i + n)], r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); r.setIndex(I); return r;
}
function mergeBaked(gs) {
  let n = 0, k = 0; for (const g of gs) { n += g.attributes.position.count; k += g.index.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), B = new Float32Array(n * 3), I = new Uint32Array(k); let a = 0, b = 0;
  for (const g of gs) { P.set(g.attributes.position.array, a * 3); N.set(g.attributes.normal.array, a * 3); T.set(g.attributes.uv.array, a * 2); B.set(g.attributes.aBake.array, a * 3); const x = g.index.array; for (let i = 0; i < x.length; i++) I[b + i] = x[i] + a; a += g.attributes.position.count; b += x.length; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.BufferAttribute(T, 2)); r.setAttribute('aBake', new THREE.BufferAttribute(B, 3)); r.setIndex(new THREE.BufferAttribute(I, 1)); return r;
}
const PETAL = /* glsl */`
  float pu=vU.x*2.-1., pv=vU.y; float vein=vn(vec2(pu*26.+pu*pv*8.,pv*3.))*.6+vn(vec2(pu*60.,pv*5.+4.))*.4;
  vec3 red=mix(vec3(.50,.030,.022),vec3(.66,.075,.035),vein); red=mix(red,vec3(.36,.012,.028),smoothstep(.55,.0,abs(pu))*.55*smoothstep(1.,.3,pv));
  red=mix(red,vec3(.80,.24,.10),smoothstep(.78,1.,abs(pu))*.55*smoothstep(.2,.7,pv)); float bs=smoothstep(.24,.04,pv+.05*vein+.03*pu*pu);
  diffuseColor.rgb=mix(red,vec3(.74,.60,.16),bs); diffuseColor.rgb*=.86+.24*vein;`;
