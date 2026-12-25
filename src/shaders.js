import * as THREE from 'three';
import { TOP, ROOM, HALL, LAMP, GLASS, MIRROR, CANDLE, DOOR } from './layout.js';
import { NOISE } from './textures.js';
const f = x => { const s = (+x).toFixed(5); return s; };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// One set of uniforms, rewritten before each render: once for the room's moment, once for the mirror's.
export const U = {
  uLM: { value: null }, uEnvA: { value: null }, uEnvB: { value: null }, uCubeA: { value: null }, uCubeB: { value: null },
  uWin: { value: v3() }, uDoor: { value: v3() }, uCandle: { value: v3() }, uFlame: { value: v3(CANDLE.x, CANDLE.flame, CANDLE.z) },
  uDoorE: { value: new THREE.Vector2(DOOR.x0, HALL.z0) }, uOpen: { value: 0 }, uFig: { value: new THREE.Vector3(0, 9, 0) }, uSway: { value: new THREE.Vector2() },
  uMarble: { value: new THREE.Vector4(9, 9, 9, .01) }, uMarbleCol: { value: v3(.2, .6, .5) }, uPetal: { value: new THREE.Vector4(9, 9, 9, .01) }, uBob: { value: new THREE.Vector4(9, 9, 9, .01) },
  uT: { value: 0 }, uRip: { value: [0, 0, 0, 0].map(() => new THREE.Vector2(9, 0)) }, uSmoke: { value: 99 },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
  uBack: { value: null }, uBackM: { value: new THREE.Matrix4() }, uSmudge: { value: null },
};

export const LIGHT = /* glsl */`
uniform vec3 uWin,uDoor,uCandle,uFlame; uniform vec2 uDoorE; uniform float uOpen; uniform vec4 uMarble,uPetal,uBob; uniform vec3 uFig;
const vec3 LAMP=vec3(${f(LAMP.x)},${f(LAMP.y)},${f(LAMP.z)});
// Light through the opening door: shadowed until the free edge of the leaf has swung clear of the lamp's line of sight.
float figure(vec3 p){                              // the shadow of whoever stands between the lamp and p
  if(uFig.z<.5||p.z>uFig.y-.02) return 1.; float t=(uFig.y-p.z)/(LAMP.z-p.z); vec3 q=mix(p,LAMP,t); float y=q.y, x=abs(q.x-uFig.x);
  float w=mix(.25,.235,smoothstep(0.,1.1,y))-.012*smoothstep(1.1,1.4,y); w=mix(w,.055,smoothstep(1.57,1.70,y)); float hy=(y-1.865)/.125; if(y>1.72) w=.092*sqrt(max(0.,1.-hy*hy)); if(y>1.99) w=-.05;
  float e=.010+.10*t; return smoothstep(-e,e,x-w);
}
float doorMask(vec3 p){
  float who=mix(.16,1.,figure(p)); if(p.z>${f(HALL.z0)}) return who;
  vec2 a=uDoorE-LAMP.xz, b=p.xz-LAMP.xz; float s=(a.x*b.y-a.y*b.x)/(length(a)*length(b));
  return who*mix(.22*uOpen,1.,smoothstep(-.035,.035,-s)*smoothstep(.0,.06,uOpen));
}
float cover(vec3 p,vec4 s,vec3 l,float ca){      // share of a round light hidden behind a sphere
  vec3 d=s.xyz-p; float r=length(d); if(r<s.w) return 1.; float sb=s.w/r, b=asin(min(sb,1.)), a=acos(clamp(dot(d/r,l),-1.,1.));
  return (1.-smoothstep(abs(ca-b),ca+b,a))*min(1.,(b*b)/(ca*ca));
}
void ballShadow(vec3 p,vec3 n,vec4 s,float k,inout vec3 E){
  vec3 d=s.xyz-p; float r=length(d); if(r>.5) return;
  float ao=1.-k*clamp(dot(n,d/r),0.,1.)*min(1.,s.w*s.w/(r*r));
  vec3 lw=normalize(vec3(${f(ROOM.x0)},1.75,1.)-p), ll=normalize(LAMP-p), lc=normalize(uFlame-p);
  E.x*=mix(ao,1.-k*cover(p,s,lw,.30),.62); E.y*=mix(ao,1.-k*cover(p,s,ll,.045),.8); E.z*=1.-k*.96*cover(p,s,lc,.05);
}
void movers(vec3 p,vec3 n,inout vec3 E){ ballShadow(p,n,uMarble,.86,E); ballShadow(p,n,uPetal,.75,E); ballShadow(p,n,uBob,1.,E); }
`;
export const ENV = /* glsl */`
uniform samplerCube uCubeA,uCubeB;
const vec3 BMIN=vec3(${f(ROOM.x0)},0.,0.), BMAX=vec3(${f(ROOM.x1)},${f(ROOM.y1)},${f(ROOM.z1)}), EP=vec3(0.,1.02,.45);
vec3 boxed(vec3 R,vec3 P){
  if(P.z>${f(ROOM.z1)}||P.y<0.) return R; vec3 iR=1./(R+step(abs(R),vec3(1e-5))*1e-5), t=max((BMAX-P)*iR,(BMIN-P)*iR); float d=max(.05,min(t.x,min(t.y,t.z)));
  return P+R*d-EP;
}
`;
const RAW = /* glsl */`
vec3 envRaw(vec3 P,vec3 R,float lod){ vec3 d=boxed(R,P); return textureLod(uCubeA,d,lod).rgb*uWin.b+textureLod(uCubeB,d,lod).rgb*uDoor.r*uOpen; }
`;

// ---------- MeshPhysicalMaterial, lit by the bake ----------
let uid = 0;
export function patch(mat, o = {}) {
  const mode = o.mode || 'dyn', id = 'dv' + (uid++);
  mat.customProgramCacheKey = () => id;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${o.sway || o.vert ? 'uniform vec2 uSway; uniform float uT;' : ''} ${o.vpars || ''}
      varying vec3 vW; varying vec3 vNW; varying vec2 vU; ${mode === 'vertex' ? 'attribute vec3 aBake; varying vec3 vBake;' : ''}${mode === 'atlas' ? 'attribute vec2 aLM; varying vec2 vLM;' : ''}`)
      .replace('#include <project_vertex>', `${o.sway ? 'float hs=max(0.,transformed.y-1.022); transformed.xz+=uSway*hs*hs;' : ''}${o.vert || ''}
      #include <project_vertex>
      vW=(modelMatrix*vec4(transformed,1.)).xyz; vNW=mat3(modelMatrix)*objectNormal; vU=uv; ${mode === 'vertex' ? 'vBake=aBake;' : ''}${mode === 'atlas' ? 'vLM=aLM;' : ''}`);
    let F = s.fragmentShader;
    F = F.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec3 vNW; varying vec2 vU; ${mode === 'vertex' ? 'varying vec3 vBake;' : ''}${mode === 'atlas' ? 'varying vec2 vLM; uniform sampler2D uLM;' : ''}
      uniform samplerCube uEnvB; uniform sampler2D uSmudge; uniform float uT; ${o.top ? 'uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn;' : ''}
      ${NOISE}${LIGHT}${ENV}
      vec3 bumpN(vec3 n,float h,float hx,float hy,float fade){ // height in metres here and one pixel right / up
        vec3 px=-dFdx(vViewPosition),py=-dFdy(vViewPosition); vec3 r1=cross(py,n),r2=cross(n,px); float det=dot(px,r1);
        vec3 g=sign(det)*((hx-h)*r1+(hy-h)*r2); return normalize(mix(n,normalize(abs(det)*n-g),fade)); }
      ${o.pars || ''}`);
    F = F.replace('#include <envmap_physical_pars_fragment>', /* glsl */`
      #ifdef USE_ENVMAP
      #ifndef ENVMAP_MAX_LOD
      #define ENVMAP_MAX_LOD 8.
      #endif
      vec3 getIBLIrradiance(const in vec3 normal){ vec3 n=inverseTransformDirection(normal,viewMatrix); return PI*(textureLod(envMap,envMapRotation*n,ENVMAP_MAX_LOD).rgb*uWin.b+textureLod(uEnvB,envMapRotation*n,ENVMAP_MAX_LOD).rgb*uDoor.r*uOpen*doorMask(vW)); }
      vec3 getIBLRadiance(const in vec3 viewDir,const in vec3 normal,const in float roughness){
        vec3 r=reflect(-viewDir,normal); r=normalize(mix(r,normal,pow4(roughness))); r=envMapRotation*boxed(inverseTransformDirection(r,viewMatrix),vW); float l=roughnessToMip(roughness);
        return textureLod(envMap,r,l).rgb*uWin.b+textureLod(uEnvB,r,l).rgb*uDoor.r*uOpen; }
      #endif`);
    if (o.map) F = F.replace('#include <map_fragment>', o.map);
    if (o.rough) F = F.replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness; ${o.rough}`);
    if (o.normal) F = F.replace('#include <normal_fragment_maps>', o.normal);
    if (o.emissive) F = F.replace('#include <emissivemap_fragment>', o.emissive);
    const bake = mode === 'vertex' ? 'vBake' : mode === 'atlas' ? 'texture2D(uLM,vLM).rgb' : '';
    F = F.replace('#include <lights_fragment_maps>', /* glsl */`
      float so=1.; vec3 toF=uFlame-vW; float fd2=dot(toF,toF);
      #ifdef USE_ENVMAP
      vec3 iblRadiance=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
      #endif
      material.multiScatteringCompensation=vec3(1.);
      ${bake ? /* glsl */`
      vec3 E=max(${bake},vec3(0.)); E.y*=doorMask(vW); movers(vW,normalize(vNW),E);
      irradiance+=uWin*E.x+uDoor*E.y+uCandle*E.z;
      so=clamp(dot(E,vec3(9.,9.*uOpen,0.))/(1.+1.6*uOpen)+.10,0.,1.); so=mix(so,1.,.15);
      vec3 keepD=reflectedLight.directDiffuse;
      directLight.direction=normalize((viewMatrix*vec4(toF,0.)).xyz); directLight.visible=true;
      float cnl=max(.06,dot(normalize(vNW),normalize(toF))); directLight.color=uCandle/fd2*smoothstep(.0,.55,E.z*fd2/cnl);
      RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      reflectedLight.directDiffuse=keepD;` : /* glsl */`
      #ifdef USE_ENVMAP
      irradiance+=getIBLIrradiance(geometryNormal)${o.key ? '*(vW.z<' + f(HALL.z0) + '?.42:.06)' : ''};
      #endif
      directLight.visible=true;
      directLight.direction=normalize((viewMatrix*vec4(toF,0.)).xyz); directLight.color=uCandle/fd2; RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      vec3 toL=LAMP-vW; directLight.direction=normalize((viewMatrix*vec4(toL,0.)).xyz); directLight.color=uDoor/dot(toL,toL)*doorMask(vW)*smoothstep(0.,.05,uOpen); RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);${o.key ? /* glsl */`
      vec3 toW=vec3(${f(ROOM.x0)},1.95,1.2)-vW; directLight.direction=normalize((viewMatrix*vec4(toW,0.)).xyz); directLight.color=uWin*.17/(1.+.12*dot(toW,toW))*step(vW.z,${f(HALL.z0)}); RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);` : ''}`}
      #ifdef USE_ENVMAP
      iblRadiance*=so;
      ${o.top ? /* glsl */`
      if(uReflOn>.5){ vec4 q=uReflM*vec4(vW,1.); vec2 ruv=q.xy/q.w; vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix); ruv+=wn.xz*vec2(.25,.5)*.35;
        float vd=1./gl_FragCoord.w, c0=texture2D(uRefl,ruv).a, rad=.0025+.10*clamp((c0>0.?c0-vd:.06),0.,.12)*1.3; vec3 acc=vec3(0.); float hit=0.; float ja=6.283*h21(gl_FragCoord.xy);
        for(int i=0;i<12;i++){ float k=(float(i)+.5)/12.; vec2 o2=vec2(cos(float(i)*2.4+ja),sin(float(i)*2.4+ja)*1.7)*sqrt(k)*rad; vec4 c=texture2D(uRefl,ruv+o2); float h=step(.01,c.a); acc+=min(c.rgb,vec3(6.))*h; hit+=h; }
        iblRadiance=mix(iblRadiance,acc/max(hit,1.),hit/12.); }` : ''}
      radiance+=iblRadiance;
      #ifdef USE_CLEARCOAT
      clearcoatRadiance+=getIBLRadiance(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness)*so;
      #endif
      #endif`);
    F = F.replace('#include <opaque_fragment>', `${o.out || ''}
      #include <opaque_fragment>`).replace('#include <dithering_fragment>', 'vec3 fc=gl_FragColor.rgb; if(!(fc.r>=0.&&fc.g>=0.&&fc.b>=0.)) fc=max(vec3(0.),irradiance*diffuseColor.rgb*.318); if(!(fc.r+fc.g+fc.b<1e4)) fc=vec3(0.); gl_FragColor=vec4(min(fc,vec3(60.)),1./gl_FragCoord.w);');
    if (!F.includes('inverseTransformDirection(')) throw new Error('chunk');
    F = F.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>');
    s.fragmentShader = F;
  };
  return mat;
}

// ---------- refraction ----------
const PROXY = /* glsl */`
uniform sampler2D uBack; uniform mat4 uBackM; uniform sampler2D uLM;
vec3 back(vec3 p,float lod){ vec4 q=uBackM*vec4(p,1.); vec2 u=q.xy/q.w; vec2 e=smoothstep(vec2(0.),vec2(.02),u)*smoothstep(vec2(0.),vec2(.02),1.-u); return texture2D(uBack,clamp(u,0.,1.)).rgb*e.x*e.y; }
float glow(vec3 o,vec3 d){ vec3 c=uFlame+vec3(0.,.006,0.)-o; float t=dot(c,d); if(t<0.) return 0.; vec3 q=c-d*t; q.y*=.45; return exp(-dot(q,q)/(2.*.0036*.0036)); }
vec3 refl(vec3 o,vec3 d){ return envRaw(o,d,0.)+uCandle*2600.*glow(o,d); }
vec3 world(vec3 o,vec3 d){
  if(d.y<-1e-4){ float t=(${f(TOP)}-o.y)/d.y; vec3 p=o+d*max(t,0.); if(abs(p.x)<.82&&p.z<.5&&p.z>.05) return back(p,0.); if(p.z>.05) return envRaw(o,d,1.); }
  if(d.z<-1e-4){ float t=(${f(MIRROR.z)}-o.z)/d.z; vec3 p=o+d*max(t,0.); vec4 q=uBackM*vec4(p,1.); vec2 u=q.xy/q.w; if(u.x>.01&&u.x<.99&&u.y>.01&&u.y<.99) return back(p,0.); }
  return envRaw(o,d,1.);
}
float fres(float c,float n1,float n2){ float r=(n1-n2)/(n1+n2); r*=r; if(n1>n2){ float s=n1/n2; s=s*s*(1.-c*c); if(s>1.) return 1.; c=sqrt(1.-s); } float x=1.-c; return r+(1.-r)*x*x*x*x*x; }
`;
const VS = 'varying vec3 vW; varying vec3 vNW; varying vec3 vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vNW=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }';

export function glassMaterial() {
  const G = GLASS, k = (G.r1 - G.r0) / G.h;
  return new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VS, fragmentShader: /* glsl */`precision highp float; varying vec3 vW,vNW,vL; uniform vec2 uRip[4]; ${NOISE}${LIGHT}${ENV}${RAW}${PROXY}
    const vec3 C=vec3(${f(G.x)},${f(TOP)},${f(G.z)}); const float K=${f(k)},R0=${f(G.r0)},H=${f(G.h)},B=${f(G.base)},WL=${f(G.water)},WA=${f(G.wall)};
    float cone(vec3 o,vec3 d,float r0,float lo,float hi,float eps){  // nearest hit with r = r0 + K*y
      float a=dot(d.xz,d.xz)-K*K*d.y*d.y, rr=r0+K*o.y, b=dot(o.xz,d.xz)-rr*K*d.y, c=dot(o.xz,o.xz)-rr*rr, D=b*b-a*c; if(D<0.) return 1e9; D=sqrt(D);
      float t=(-b-D)/a; if(t>eps){ float y=o.y+t*d.y; if(y>=lo&&y<=hi) return t; } t=(-b+D)/a; if(t>eps){ float y=o.y+t*d.y; if(y>=lo&&y<=hi) return t; } return 1e9; }
    float disc(vec3 o,vec3 d,float y,float r,float eps){ float t=(y-o.y)/d.y; if(!(t>eps)) return 1e9; vec2 p=o.xz+d.xz*t; return dot(p,p)<r*r?t:1e9; }
    vec3 wave(vec2 p){ float r=length(p)+1e-5, g=0.; for(int i=0;i<4;i++){ float s=uRip[i].x; if(s<4.){ float kk=560.; g+=uRip[i].y*exp(-1.5*s)*cos(kk*r-s*78.)*smoothstep(0.,.08,s)*(1.-.4*r/R0); } } return normalize(vec3(-p.x/r*g,1.,-p.y/r*g)); }
    void main(){
      vec3 d=normalize(vW-cameraPosition), o=vW-C-d*1e-3, T=vec3(1.), col=vec3(0.); float n1=1.; bool gone=false; float rin=R0-WA;
      for(int i=0;i<9;i++){
        float e=1e-5, a=cone(o,d,R0,0.,H,e), b=cone(o,d,rin,B,H,e), c=disc(o,d,0.,R0,e), q=disc(o,d,B,rin+K*B,e), w=disc(o,d,WL,rin+K*WL,e), m=1e9;
        float tr=(H-o.y)/d.y; if(tr>e){ float r=length(o.xz+d.xz*tr); if(r<R0+K*H&&r>rin+K*H) m=tr; }
        float t=min(min(min(a,b),min(c,q)),min(w,m)); if(t>1e8){ gone=(i==0); break; }
        o+=d*t; if(n1==1.5) T*=exp(-t*vec3(9.,3.2,5.)); vec3 n; float n2; float r=length(o.xz); vec3 rad=normalize(vec3(o.x,-K*r,o.z)); bool wet=o.y<WL+1e-5;
        if(t==w){ n=wave(o.xz); float mr=exp(-(rin+K*WL-r)/.0013); n=normalize(n+vec3(-o.x/r,0.,-o.z/r)*mr*1.1); n2=d.y<0.?1.333:1.; }
        else if(t==a){ n=rad; n2=dot(d,n)<0.?1.5:1.; }
        else if(t==b){ n=-rad; float cv=smoothstep(.007,0.,o.y-B); n=normalize(n+vec3(0.,cv*1.2,0.)); n2=dot(d,rad)>0.?1.5:(wet?1.333:1.); }
        else if(t==c){ n=vec3(0.,-1.,0.); n2=d.y<0.?1.:1.5; }
        else if(t==q){ n=vec3(0.,1.,0.); n2=d.y<0.?1.5:1.333; }
        else { float u=(r-(rin+K*H))/WA*2.-1.; n=normalize(vec3(o.x/r*u,sqrt(max(.02,1.-u*u)),o.z/r*u)); n2=d.y<0.?1.5:1.; }
        if(dot(n,d)>0.) n=-n; float cs=-dot(n,d), F=fres(cs,n1,n2); vec3 rd=reflect(d,n);
        if(F<.999){ if(i<5) col+=T*F*min(refl(o+C,rd),vec3(40.)); T*=1.-F; vec3 q2=refract(d,n,n1/n2); if(dot(q2,q2)<.5) d=rd; else { d=normalize(q2); n1=n2; } } else d=rd;
        if(max(T.x,max(T.y,T.z))<.01) break;
      }
      if(gone){ discard; }
      col+=T*world(o+C,d); gl_FragColor=vec4(min(col,vec3(40.)),1./gl_FragCoord.w);
    }`,
  });
}
export function marbleMaterial(rot) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uRot: rot }, vertexShader: VS, fragmentShader: /* glsl */`precision highp float; varying vec3 vW,vNW,vL; uniform mat3 uRot; uniform vec3 uMarbleCol; ${NOISE}${LIGHT}${ENV}${RAW}${PROXY}
    void main(){
      vec3 d=normalize(vW-cameraPosition), c=uMarble.xyz; float R=uMarble.w; vec3 n=normalize(vNW); float F=fres(-dot(n,d),1.,1.5);
      vec3 col=F*min(refl(vW,reflect(d,n)),vec3(30.)); vec3 r=refract(d,n,1./1.5); float L=-2.*dot(r,n)*R; vec3 T=vec3(1.-F);
      vec3 lit=(uWin*.16+uDoor*.024*doorMask(c)*uOpen+uCandle/max(.004,dot(uFlame-c,uFlame-c))*.35)*.6;
      const int N=22; float st=L/float(N)/R; float ds=h21(gl_FragCoord.xy);
      for(int i=0;i<N;i++){ vec3 p=uRot*((n*R+r*(float(i)+ds)*L/float(N))/R); float a=atan(p.z,p.y)+p.x*2.1, q=length(p.yz);
        float bl=abs(sin(a*1.5)); float env=smoothstep(.86,.70,length(p*vec3(1.,1.12,1.12))); float den=smoothstep(.115,.02,bl*q*1.4)*env*smoothstep(.0,.06,q);
        float id=mod(floor((a+3.14159*4.)/2.0944),3.); vec3 cc=id<.5?uMarbleCol:id<1.5?mix(uMarbleCol,vec3(.92,.90,.82),.78):uMarbleCol*.45; float al=1.-exp(-den*st*22.); col+=T*al*cc*lit*.62; T*=1.-al; }
      T*=exp(-L*vec3(8.,2.,4.)); vec3 ex=vW+r*L, n2=normalize(c-ex); vec3 o=refract(r,n2,1.5); if(dot(o,o)<.5) o=reflect(r,n2);
      col+=T*world(ex,normalize(o)); gl_FragColor=vec4(min(col,vec3(40.)),1./gl_FragCoord.w);
    }`,
  });
}

// ---------- flame, smoke, mirror, sky ----------
const BILL = 'varying vec2 v; uniform vec3 uO; uniform vec2 uS; void main(){ v=uv; vec3 f=vec3(cameraPosition.x-uO.x,0.,cameraPosition.z-uO.z); vec3 r=normalize(cross(vec3(0.,1.,0.),f)); vec3 p=uO+r*position.x*uS.x+vec3(0.,(position.y+.5)*uS.y,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }';
export function flameMaterial(state) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uO: { value: v3(CANDLE.x + .002, TOP + .131, CANDLE.z) }, uS: { value: new THREE.Vector2(.03, .058) }, uLit: state.lit, uLean: state.lean },
    vertexShader: BILL, fragmentShader: /* glsl */`precision highp float; varying vec2 v; uniform float uT,uLit,uLean; ${NOISE}
    void main(){
      float y=v.y*1.16-.05, h=uLit*(.90+.07*vn(vec2(uT*3.1,1.))+.03*vn(vec2(uT*11.,4.))); if(uLit<.01) discard; float t=y/h; if(t<0.||t>1.) discard;
      float sway=(vn(vec2(uT*1.7,7.))-.5)*.09+(vn(vec2(uT*6.-t*1.5,2.))-.5)*.06+uLean; float x=(v.x-.5-sway*t*t)*2.;
      float w=.40*pow(sin(3.14159*pow(clamp(t*.965+.035,0.,1.),.62)),1.25)*mix(1.,.72,t); float q=abs(x)/max(w,1e-3);
      float body=smoothstep(1.,.50,q); float core=smoothstep(.95,.1,q)*smoothstep(.10,.36,t)*smoothstep(1.,.70,t);
      float dark=smoothstep(.62,.0,length(vec2(x*3.6,(t-.13)*4.2)));
      vec3 c=vec3(1.,.46,.10)*body*smoothstep(.10,.42,t)*7.; c+=vec3(1.,.80,.42)*core*26.; c*=1.-.72*dark;
      c+=vec3(.10,.22,1.)*smoothstep(1.02,.72,q)*smoothstep(.40,.0,t)*1.1*(.35+.65*smoothstep(.45,.95,q));
      float a=max(c.r,max(c.g,c.b)); if(a<.03) discard; gl_FragColor=vec4(c*.32*uLit,1./gl_FragCoord.w);
    }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
  });
}
export function smokeMaterial(kind) {              // 'snuff' ribbon from the wick, or the tea's faint steam
  const tea = kind === 'tea';
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uO: { value: v3() }, uS: { value: new THREE.Vector2(tea ? .10 : .20, tea ? .16 : .52) } }, vertexShader: BILL,
    fragmentShader: /* glsl */`precision highp float; varying vec2 v; uniform float uT,uSmoke; ${NOISE}${LIGHT}
    float strand(vec2 p,float s,float T){ float y=p.y; float c=(vn(vec2(y*4.2-T*.85+s*7.,s))-.5)*.46*smoothstep(0.,.75,y)+(vn(vec2(y*11.-T*2.1,s+3.))-.5)*.16*smoothstep(.05,.6,y);
      float w=.007+.055*y*y+.02*y*vn(vec2(y*6.-T,s)); float d=abs(p.x-c); return exp(-d*d/(w*w))*.010/w; }
    void main(){ vec2 p=vec2(v.x-.5,v.y);
      ${tea ? `float a=0.; for(int i=0;i<4;i++){ float s=float(i); vec2 q=p; q.x-=(s-1.5)*.10; a+=strand(q*vec2(.8,1.),s*3.+1.,uT*.55+s)*(.4+.6*vn(vec2(uT*.35+s*5.,s))); } a*=.10*smoothstep(0.,.18,v.y)*smoothstep(1.,.35,v.y);`
        : `if(uSmoke>8.) discard; float top=min(1.,uSmoke*.34); float a=strand(p,1.,uT)+.7*strand(p,1.35,uT+.15)+.4*strand(p,2.2,uT); a*=.62*smoothstep(top+.02,top-.22,v.y)*smoothstep(8.,2.5,uSmoke)*smoothstep(0.,.02,v.y)*smoothstep(1.,.55,v.y);`}
      a*=smoothstep(.5,.36,abs(p.x)); a=clamp(a,0.,.8); if(a<.002) discard; vec3 W=vec3(${f(CANDLE.x)},1.1,${f(CANDLE.z)}); vec3 L=(uWin*.17+uDoor*.040*doorMask(W)*uOpen+uCandle*${tea ? '6.' : '0.'})*.62; gl_FragColor=vec4(L*a,a); }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}
export function mirrorMaterial(tex, mat4) {
  const M = MIRROR, w = M.x1 - M.x0 - 2 * M.frame, h = M.y1 - M.y0 - 2 * M.frame;
  return new THREE.ShaderMaterial({
    uniforms: { ...U, tM: { value: tex }, uM: { value: mat4 }, uPlain: { value: 0 } }, vertexShader: 'varying vec2 v; varying vec3 vW; void main(){ v=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`precision highp float; varying vec2 v; varying vec3 vW; uniform sampler2D tM; uniform mat4 uM; uniform float uPlain; ${NOISE}${LIGHT}${ENV}${RAW}
    void main(){
      vec3 d=normalize(vW-cameraPosition); if(uPlain>.5){ gl_FragColor=vec4(uWin*.030+uDoor*.006*uOpen,1./gl_FragCoord.w); return; }
      vec2 m=v*vec2(${f(w)},${f(h)}), e=min(m,vec2(${f(w)},${f(h)})-m); float ed=min(e.x,e.y); vec2 mid=sign(v-.5);
      float bev=smoothstep(.0135,.0125,ed); vec4 q=uM*vec4(vW,1.); vec2 u=q.xy/q.w; vec2 dir=e.x<e.y?vec2(mid.x,0.):vec2(0.,mid.y);
      vec2 old=vec2(fbm(m*3.)-.5,fbm(m*3.+8.)-.5)*.0016;                 // old glass is never quite flat
      vec4 c=texture2D(tM,u+dir*bev*.017+old); vec4 g=texture2D(tM,u+old+vec2(.0011,.0016)); c.rgb=mix(c.rgb,g.rgb,.05);
      float fx=fbm(m*38.)*.6+fbm(m*9.+4.)*.6; float cor=smoothstep(.0,.012,ed+(fx-.66)*.040); float spots=smoothstep(.735,.80,vn(m*330.)*.5+vn(m*95.)*.32+fbm(m*7.)*.32)*smoothstep(.035,.004,ed);
      vec3 tint=vec3(.905,.925,.905); vec3 col=c.rgb*tint*mix(.30,1.,cor)*(1.-.5*spots); col+=vec3(.075,.062,.045)*(1.-cor)*(.6+.5*fx)*(uWin*.085+uDoor*.020*doorMask(vW)*uOpen+uCandle/dot(uFlame-vW,uFlame-vW)*.35);
      float lw=max(.0009,1.6*fwidth(ed)); float line=smoothstep(lw,.0,abs(ed-.013))*.0009/lw; col+=line*(c.rgb*.4+.02*uWin);
      vec3 E=uWin*.085+uDoor*.020*doorMask(vW)*uOpen+uCandle/dot(uFlame-vW,uFlame-vW)*.35; float dust=.004+.012*smoothstep(.35,.8,fbm(m*5.+2.))+.010*smoothstep(.06,.0,e.y); col+=dust*E*.5;
      gl_FragColor=vec4(col,c.a);
    }`,
  });
}
export function emitMaterial(kind) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uCap: { value: 14 } }, vertexShader: VS, fragmentShader: /* glsl */`precision highp float; varying vec3 vW,vNW,vL; uniform vec3 uWin,uDoor; uniform float uCap;
    void main(){ ${kind === 'sky' ? 'vec3 d=normalize(vW-vec3(0.,1.1,1.)); gl_FragColor=vec4(uWin*(.22+.78*smoothstep(-.15,.55,d.y)),1./gl_FragCoord.w);'
      : 'float c=abs(dot(normalize(vNW),normalize(cameraPosition-vW))); gl_FragColor=vec4(min(uDoor*26.,uDoor/max(uDoor.r,1e-3)*uCap)*(.55+.45*c),1./gl_FragCoord.w);'} }`,
  });
}
