// Surface textures painted on the GPU at start-up. RGB = linear albedo (square-root coded), A = height 0..1.
import * as THREE from 'three';

export const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=.5; } return s; }
`;
const WOOD = /* glsl */`
float fibre(vec2 p,float kx,float F){ float y=p.y*F, r=floor(y), f=fract(y); f=f*f*(3.-2.*f); // every fibre starts and stops on its own
  return mix(vn(vec2(p.x*kx*(.7+.6*h21(vec2(r,5.)))+h21(vec2(r,1.))*91.,r*7.3)),vn(vec2(p.x*kx*(.7+.6*h21(vec2(r+1.,5.)))+h21(vec2(r+1.,1.))*91.,(r+1.)*7.3)),f); }
// p in metres, grain along x. returns rgb, height
vec4 wood(vec2 p,float seed,vec3 dark,vec3 light,float ring){
  p.y+=seed*3.71; p.x+=seed*9.13;
  vec2 q=p; q.y+=.010*(fbm(vec2(p.x*1.7,p.y*4.)+seed)-.5)+.0016*(vn(vec2(p.x*14.,p.y*30.))-.5);
  float c=(fract(q.y*2.1+seed*.37)-.5)/2.1;                      // heart line of the board
  float d=.030+.075*fbm(vec2(p.x*.75+seed*5.,seed));             // slicing depth wanders: cathedral arches
  float R=sqrt(c*c+d*d)/ring+.8*fbm(vec2(p.x*2.2,p.y*16.));
  float f=fract(R), id=floor(R);
  float late=smoothstep(.15,.93,f)*(1.-smoothstep(.93,1.,f));
  late*=.55+.45*h21(vec2(id,seed));
  float fib=fibre(p,13.,560.)*.6+fibre(p,30.,1000.)*.4;
  float broad=fbm(vec2(p.x*1.3,p.y*11.)+3.);
  float t=clamp(.62-.46*late+.30*(fib-.5)+.55*(broad-.5),0.,1.);
  vec3 col=mix(dark,light,t);
  float por=0.;
  for(int k=0;k<2;k++){ vec2 g=vec2(0.,p.y*(760.+330.*float(k))); g.x=p.x*(60.+34.*float(k))+19.*h21(vec2(floor(g.y),float(k))); vec2 gi=floor(g); float rr=h21(gi+float(k)*7.+seed);
    vec2 gf=fract(g); por=max(por,step(.80-.16*late,rr)*smoothstep(.0,.25,gf.x)*smoothstep(1.,.7,gf.x)*smoothstep(.0,.3,gf.y)*smoothstep(1.,.7,gf.y)); }
  col*=1.-.55*por; col*=.93+.14*vn(vec2(p.x*7.,p.y*3.)+seed*4.);
  return vec4(col,clamp(.72-.10*late+.16*(fib-.5)-.55*por,0.,1.));
}`;
const JOBS = {
  walnut: { w: 4096, h: 2048, size: [1.7, .85], src: /* glsl */`
    float b=p.y<.16?0.:p.y<.335?1.:p.y<.52?2.:3.; float e=min(abs(p.y-.16),min(abs(p.y-.335),abs(p.y-.52)));
    o=wood(p,b*1.7+.4,vec3(.050,.024,.0125),vec3(.265,.145,.076),.0062);
    o.rgb*=mix(1.,.72,smoothstep(.0007,.0,e)); o.rgb*=.92+.12*h21(vec2(b,3.));
    float st=0.; vec2 c=p-vec2(1.18,.40); float r=length(c+.0006*vec2(vn(p*300.),vn(p*310.)));     // an old cup ring
    st=smoothstep(.0014,.0,abs(r-.0275))*(.35+.65*vn(vec2(atan(c.y,c.x)*2.,1.))); o.rgb*=1.-.30*st;` },
  boards: { w: 2048, h: 2048, size: [2.1, 2.1], src: /* glsl */`
    vec2 q=p.yx; float bw=.15, b=floor(q.y/bw); float e=min(fract(q.y/bw),1.-fract(q.y/bw))*bw; q.x+=h21(vec2(b,1.))*4.;
    o=wood(q,b*2.3+1.,vec3(.105,.075,.052),vec3(.30,.235,.175),.0085); o.rgb*=.82+.3*h21(vec2(b,9.));
    float g=smoothstep(.0028,.0008,e); o.rgb*=1.-.85*g; o.a*=1.-.9*g;` },
  plaster: { w: 1024, h: 1024, size: [1.3, 1.3], src: /* glsl */`
    float br=fbm(vec2(p.x*26.+4.*fbm(p*5.),p.y*7.)); float m=fbm(p*2.6+9.), f=fbm(p*60.);
    o=vec4(vec3(.300,.318,.312)*(.90+.12*m+.10*br+.04*f),.45*br+.35*f+.2*fbm(p*14.));` },
  smudge: { w: 1024, h: 1024, size: [1, 1], src: /* glsl */`
    float s=fbm(p*7.+2.5*fbm(p*4.)); float sc=0.;
    for(int i=0;i<26;i++){ float k=float(i); vec2 c=vec2(h21(vec2(k,1.)),h21(vec2(k,2.))); float a=6.283*h21(vec2(k,3.)); vec2 d=p-c; d=vec2(cos(a)*d.x+sin(a)*d.y,cos(a)*d.y-sin(a)*d.x);
      d.y+=.10*d.x*d.x*(h21(vec2(k,5.))-.5); sc=max(sc,smoothstep(.0013,.0,abs(d.y))*smoothstep(.16,.02,abs(d.x))*h21(vec2(k,4.))); }
    vec2 fp=p*3.; vec2 fi=floor(fp); vec2 fc=fract(fp)-.5-.25*(vec2(h21(fi),h21(fi+9.))-.5); float fr=length(fc*vec2(1.3,1.));
    float print=(.5+.5*sin((fr+.05*vn(fp*5.))*150.))*smoothstep(.22,.10,fr)*step(.45,h21(fi+3.));
    o=vec4(s,sc,print,fbm(p*40.));` },
};
export function makeTextures(renderer, list = Object.keys(JOBS)) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sc.add(quad); quad.frustumCulled = false;
  const out = {};
  for (const k of list) {
    const j = JOBS[k];
    const rt = new THREE.WebGLRenderTarget(j.w, j.h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.wrapS = rt.texture.wrapT = THREE.MirroredRepeatWrapping; rt.texture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    quad.material = new THREE.ShaderMaterial({
      blending: THREE.NoBlending, depthTest: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; varying vec2 v; ${NOISE}${WOOD} void main(){ vec2 p=v*vec2(${j.size.map(x => x.toFixed(3))}); vec4 o; ${j.src} gl_FragColor=vec4(${k === 'smudge' ? 'o.rgb' : 'sqrt(max(o.rgb,0.))'},o.a); }`,
    });
    renderer.setRenderTarget(rt); renderer.render(sc, cam); quad.material.dispose();
    out[k] = rt.texture; out[k].metres = j.size;
  }
  renderer.setRenderTarget(null); return out;
}
