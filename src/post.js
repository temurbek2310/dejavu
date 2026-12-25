import * as THREE from 'three';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q);
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const o = { depthBuffer: false, type: THREE.HalfFloatType }; const rt = () => new THREE.WebGLRenderTarget(4, 4, o);
    this.dofRT = rt(); this.dof2RT = rt(); this.down = [0, 1, 2, 3, 4, 5].map(rt); this.up = [0, 1, 2, 3, 4].map(rt);
    const COC = 'uniform float uF,uK; float coc(float d){ return min(uMax,uK*abs(1./uF-1./max(d,.2))); }';
    this.uF = { value: 1.6 };
    this.dof = M(`uniform sampler2D t,h; uniform vec2 px; uniform float uMax; ${COC}
      void main(){ vec4 c=texture2D(t,v); float cs=coc(c.a); vec3 col=min(c.rgb,vec3(2.6)); float tot=1., R=.6, mx=cs; vec3 acc=col; float a0=0.;
        for(int i=0;i<46;i++){ if(R>uMax) break; float a=a0+float(i)*2.39996; vec4 s=texture2D(h,v+vec2(cos(a),sin(a))*px*R); float z=coc(s.a); if(s.a>c.a) z=min(z,cs*2.); float m=smoothstep(R-.6,R+.6,z); acc+=mix(acc/tot,min(s.rgb,vec3(2.6)),m); mx=max(mx,z*m); tot+=1.; R+=1.02/R; }
        gl_FragColor=vec4(acc/tot,mx); }`, { t: { value: null }, h: { value: this.down[0].texture }, px: { value: new THREE.Vector2() }, uF: this.uF, uK: { value: 18 }, uMax: { value: 9 } });
    this.sm = M('uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=texture2D(t,v); float r=min(1.25,c.a*.5); vec4 s=c*.25; for(int i=0;i<4;i++){ vec2 o=i<2?vec2(i==0?-1.:1.,0.):vec2(0.,i==2?-1.:1.); s+=texture2D(t,v+o*px*r)*.125+texture2D(t,v+vec2(o.x+o.y,o.x-o.y)*px*r)*.0625; } gl_FragColor=vec4(s.rgb,s.a); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.dn = M('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=min(texture2D(t,v).rgb,vec3(60.))*.2; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=min(texture2D(t,v+o*px).rgb,vec3(60.))*.2; } gl_FragColor=vec4(c,texture2D(t,v).a); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.upm = M('uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=texture2D(t,v).rgb*.25; for(int i=0;i<4;i++){ vec2 o=i<2?vec2(i==0?-1.:1.,0.):vec2(0.,i==2?-1.:1.); c+=texture2D(t,v+o*px).rgb*.125; c+=texture2D(t,v+vec2(o.x+o.y,o.x-o.y)*px).rgb*.0625; } gl_FragColor=vec4(c*.82+texture2D(b,v).rgb,1.); }', { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = M(`uniform sampler2D t,d,b; uniform float uT,uExp,uEye,uAsp,uFear; 
      vec3 agx(vec3 c){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
        c=A*c; c=clamp((log2(max(c,1e-10))+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
        float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.22)); l=pow(max(l,0.),1.22); c=l+(c-l)*1.22;
        const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return clamp(B*c,0.,1.); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec2 c=v-.5; vec4 s=texture2D(t,v), f=texture2D(d,v); vec3 col=mix(s.rgb,f.rgb,smoothstep(.45,1.3,f.a));
        vec2 ca=c*dot(c,c)*.006; col.r=mix(col.r,mix(texture2D(t,v+ca).r,texture2D(d,v+ca).r,smoothstep(.45,1.3,f.a)),.8); 
        col=mix(col,texture2D(b,v).rgb*.235,.085); col*=1.-(.74+.14*uFear)*smoothstep(.20-.05*uFear,.96-.14*uFear,length(c*vec2(uAsp>1.?1.15:.8,1.1))); { float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l)*vec3(.90,1.02,1.04),col,mix(.86,.62,uFear)); }
        float e=uEye*1.25, ed=e*(1.-.55*c.x*c.x*4.*(1.-uEye*.6)); float y=abs(c.y*2.+.06*(1.-uEye)); float lid=smoothstep(ed+.02,ed-.02-.34*(1.-uEye),y); if(uEye>.995) lid=1.; col*=lid*mix(.35,1.,uEye);
        col=agx(col*uExp); float g=h(gl_FragCoord.xy+fract(uT*7.31)*517.)+h(gl_FragCoord.yx+fract(uT*3.17)*311.)-1.; float L=dot(col,vec3(.33)); col+=g*.020*(1.-L*.7); 
        gl_FragColor=vec4(col,1.); }`, { t: { value: null }, d: { value: null }, b: { value: null }, uT: { value: 0 }, uExp: { value: 6 }, uEye: { value: 1 }, uAsp: { value: 1.7 }, uFear: { value: 0 } });
  }
  size(w, h) {
    this.w = w; this.h = h; const dw = Math.ceil(w * .6), dh = Math.ceil(h * .6); this.dofRT.setSize(dw, dh); this.dof2RT.setSize(dw, dh); this.sm.uniforms.px.value.set(1 / dw, 1 / dh); this.dof.uniforms.px.value.set(1 / dw, 1 / dh); const k = dh / 648; this.dof.uniforms.uK.value = 15 * k; this.dof.uniforms.uMax.value = Math.min(10, Math.max(3, 8.5 * k));
    let x = w, y = h; this.down.forEach((r, i) => { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); r.setSize(x, y); if (this.up[i]) this.up[i].setSize(x, y); }); this.fin.uniforms.uAsp.value = w / h;
  }
  pass(m, rt) { this.q.material = m; this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); }
  run(src, o) {
    let p = src; for (const r of this.down) { this.dn.uniforms.t.value = p.texture; this.dn.uniforms.px.value.set(1 / p.width, 1 / p.height); this.pass(this.dn, r); p = r; }
    this.uF.value = o.focus; this.dof.uniforms.t.value = src.texture; this.pass(this.dof, this.dofRT); this.sm.uniforms.t.value = this.dofRT.texture; this.pass(this.sm, this.dof2RT);
    for (let i = 4; i >= 0; i--) { const u = this.upm.uniforms; u.t.value = p.texture; u.b.value = this.down[i].texture; u.px.value.set(1 / p.width, 1 / p.height); this.pass(this.upm, this.up[i]); p = this.up[i]; }
    const u = this.fin.uniforms; u.t.value = src.texture; u.d.value = this.dof2RT.texture; u.b.value = this.up[0].texture; u.uT.value = o.time; u.uExp.value = o.exposure; u.uEye.value = o.eye; u.uFear.value = o.fear || 0; this.pass(this.fin, null);
  }
}
