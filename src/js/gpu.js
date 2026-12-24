'use strict';
/* ===== Obliczenia na karcie graficznej (WebGL2) =====
   Każda funkcja zwraca null, gdy karta nie może wykonać zadania – wtedy działa zwykła wersja na procesorze.
   Wzory są takie same jak w adjust.js i fx.js; zmieniając jedne, trzeba zmienić drugie. */

const GPU = (() => {
  const VS = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}';
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D A, B, T; uniform sampler3D C; uniform float u[40]; uniform int CH, sel, n; uniform ivec2 org; out vec4 o;
ivec2 at(){ return ivec2(int(gl_FragCoord.x), CH-1-int(gl_FragCoord.y)); }
vec4 px(sampler2D s, ivec2 p){ vec4 c=texelFetch(s,p,0); return c.a>0.?vec4(floor(min(c.rgb*255./c.a,255.)+.5),c.a):vec4(0.); }
vec3 q8(vec3 c){ return floor(clamp(c,0.,255.)+.5); }
void put(vec3 c, float a){ o=vec4(q8(c)/255.*a,a); }
float mx3(vec3 c){ return max(c.r,max(c.g,c.b)); } float mn3(vec3 c){ return min(c.r,min(c.g,c.b)); }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); } int lum100(vec3 c){ return 30*int(c.r)+59*int(c.g)+11*int(c.b); }
vec3 toHsl(vec3 c){ c/=255.; float M=mx3(c),m=mn3(c),l=(M+m)/2.,d=M-m,h=0.,s=0.; if(d>0.){ s=l>.5?d/(2.-M-m):d/(M+m); if(M==c.r) h=(c.g-c.b)/d+(c.g<c.b?6.:0.); else if(M==c.g) h=(c.b-c.r)/d+2.; else h=(c.r-c.g)/d+4.; h/=6.; } return vec3(h,s,l); }
float h2(float p,float q,float t){ if(t<0.)t+=1.; if(t>1.)t-=1.; if(t<1./6.)return p+(q-p)*6.*t; if(t<.5)return q; if(t<2./3.)return p+(q-p)*(2./3.-t)*6.; return p; }
vec3 toRgb(vec3 c){ if(c.y==0.) return vec3(c.z*255.); float q=c.z<.5?c.z*(1.+c.y):c.z+c.y-c.z*c.y,p=2.*c.z-q; return vec3(h2(p,q,c.x+1./3.),h2(p,q,c.x),h2(p,q,c.x-1./3.))*255.; }
`;
  /* vec3 f(vec3 c): kolor 0..255 -> kolor 0..255 */
  const ADJ_GL = {
    lut: 'vec3 f(vec3 c){ return vec3(texelFetch(T,ivec2(int(c.r),0),0).r,texelFetch(T,ivec2(int(c.g),0),0).g,texelFetch(T,ivec2(int(c.b),0),0).b)*255.; }',
    vibrance: 'vec3 f(vec3 c){ float s=(mx3(c)-mn3(c))/255.,l=dot(c,vec3(.299,.587,.114)),k=max(0.,1.+u[1]/100.+(u[0]/100.)*(u[0]>0.?(1.-s)*1.5:.8)); return l+(c-l)*k; }',
    hueSaturation: `vec3 f(vec3 c){ vec3 h=toHsl(c); float dh=u[0],ds=u[1],dl=u[2];
      if(u[3]>0.){ h.x=mod(u[0]+360.,360.)/360.; h.y=clamp(.5+u[1]/200.,0.,1.); }
      else { if(h.y>0.) for(int i=0;i<n;i++){ int k=4+i*4; float a=abs(h.x*360.-u[k]); if(a>180.)a=360.-a; float w=clamp((60.-a)/30.,0.,1.); dh+=u[k+1]*w; ds+=u[k+2]*w; dl+=u[k+3]*w*h.y; }
        h.x=mod(h.x+dh/360.+2.,1.); ds=clamp(ds/100.,-1.,1.); h.y=ds>0.?min(1.,h.y/max(.01,1.-ds*.95)):h.y*(1.+ds); }
      dl=clamp(dl/100.,-1.,1.); h.z=dl>0.?h.z+(1.-h.z)*dl:h.z*(1.+dl); return toRgb(h); }`,
    colorBalance: 'vec3 f(vec3 c){ float l=dot(c,vec3(.299,.587,.114))/255.,s=clamp(1.-l*2.,0.,1.),h=clamp(l*2.-1.,0.,1.),m=1.-abs(l-.5)*1.2; vec3 r=c+vec3(u[0],u[1],u[2])*s+vec3(u[3],u[4],u[5])*m+vec3(u[6],u[7],u[8])*h; if(u[9]>0.) r+=l*255.-dot(r,vec3(.299,.587,.114)); return r; }',
    blackWhite: 'vec3 f(vec3 c){ float M=mx3(c),m=mn3(c),d=c.r+c.g+c.b-M-m; int p=M==c.r?0:M==c.g?2:4,s=m==c.b?1:m==c.r?3:5; float l=clamp(m+(d-m)*u[s]+(M-d)*u[p],0.,255.); return u[6]>0.?toRgb(vec3(u[7],u[8],l/255.)):vec3(l); }',
    photoFilter: 'vec3 f(vec3 c){ vec3 r=c*(1.-u[3]+u[3]*vec3(u[0],u[1],u[2])/255.); if(u[4]>0.) r+=lum(c)-lum(r); return r; }',
    channelMixer: 'float q(int i,vec3 c){ return u[i]*c.r+u[i+1]*c.g+u[i+2]*c.b+u[i+3]*255.; } vec3 f(vec3 c){ return vec3(q(0,c),q(4,c),q(8,c)); }',
    threshold: 'vec3 f(vec3 c){ return vec3(float(lum100(c))>=u[0]*100.?255.:0.); }',
    gradientMap: 'vec3 f(vec3 c){ return texelFetch(T,ivec2(lum100(c)/100,0),0).rgb*255.; }',
    selectiveColor: `float g(float x,float c,float k,float w){ float q=clamp(-c-k*(1.+c),-1.,1.); return q*w*(q<0.?x/255.:1.-x/255.); }
      vec3 f(vec3 c){ float M=mx3(c),m=mn3(c),d=c.r+c.g+c.b-M-m; float W[9]; for(int i=0;i<9;i++)W[i]=0.; W[M==c.r?0:M==c.g?2:4]=M-d; W[m==c.b?1:m==c.r?3:5]=d-m;
        W[6]=m>128.?(m-128.)*2.:0.; W[7]=255.-abs(M-128.)-abs(m-128.); W[8]=M<128.?(128.-M)*2.:0.; vec3 r=c;
        for(int i=0;i<9;i++) if(W[i]>0.){ int k=i*4; r+=vec3(g(c.r,u[k],u[k+3],W[i]),g(c.g,u[k+1],u[k+3],W[i]),g(c.b,u[k+2],u[k+3],W[i])); } return r; }`,
    colorLookup: `vec3 f(vec3 c){ vec3 p=c*float(n-1)/255.,b=floor(p),t=p-b,s=vec3(0.); ivec3 i=ivec3(b); for(int k=0;k<8;k++){ ivec3 e=ivec3(k&1,(k>>1)&1,k>>2); vec3 w=mix(1.-t,t,vec3(e)); s+=texelFetch(C,min(i+e,ivec3(n-1)),0).rgb*(w.x*w.y*w.z); } return c+(s*255.-c)*u[0]; }`,
  };
  const ADJ_MAIN = `void main(){ ivec2 p=at(); vec4 s=px(A,p); vec3 r=q8(f(s.rgb)); if(sel==1){ float a=texelFetch(B,p,0).a; r=s.a>0.?s.rgb*(1.-a)+r*a:r; } put(r,s.a); }`;
  const MODES = ['linear-burn', 'linear-dodge', 'vivid-light', 'linear-light', 'pin-light', 'hard-mix', 'subtract', 'divide', 'darker-color', 'lighter-color', 'dissolve'];
  const BLEND = `float ch(float b,float s){ if(n==0)return b+s-255.; if(n==1)return b+s; if(n==2)return s<128.?(s<=0.?0.:255.-(255.-b)*255./(2.*s)):(s>=255.?255.:b*255./(2.*(255.-s)));
      if(n==3)return b+2.*s-255.; if(n==4)return s<128.?min(b,2.*s):max(b,2.*s-255.); if(n==5)return b+s>=255.?255.:0.; if(n==6)return b-s; return s<=0.?255.:b*255./s; }
    void main(){ ivec2 p=at(); vec4 d=px(A,p),s=px(B,p); float as=s.a*u[0]; if(as<=0.){ put(d.rgb,d.a); return; }
      if(n==10){ uint h=uint(p.x+org.x)*374761393u+uint(p.y+org.y)*668265263u; h=(h^(h>>13))*1274126177u; h^=h>>16; if(float(h)/4294967296.>=as){ put(d.rgb,d.a); return; } as=1.; }
      vec3 r=s.rgb; if(n<8) r=clamp(vec3(ch(d.r,s.r),ch(d.g,s.g),ch(d.b,s.b)),0.,255.); else if(n==8){ if(lum100(d.rgb)<lum100(s.rgb)) r=d.rgb; } else if(n==9){ if(lum100(d.rgb)>lum100(s.rgb)) r=d.rgb; }
      float ao=as+d.a*(1.-as); put((as*(1.-d.a)*s.rgb+as*d.a*r+d.a*(1.-as)*d.rgb)/ao,floor(ao*255.+.5)/255.); }`;
  const L2A = 'void main(){ vec3 c=px(A,at()).rgb; o=vec4(float((int(c.r)*77+int(c.g)*151+int(c.b)*28)>>8)/255.); }';
  /* największa alfa w bloku: n = długość bloku, sel = kierunek */
  const MAXA = 'void main(){ ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(A,0); float m=0.; for(int i=0;i<n;i++){ ivec2 q=sel==0?ivec2(p.x,p.y*n+i):ivec2(p.x*n+i,p.y); if(q.x>=z.x||q.y>=z.y)break; m=max(m,texelFetch(A,q,0).a); } o=vec4(m); }';

  class Ctx { // osobne konteksty dla małych i dużych obszarów, żeby pędzel nie kopiował całego obrazu
    constructor() {
      const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const gl = this.gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
      if (!gl) throw new Error('brak WebGL2');
      cv.addEventListener('webglcontextlost', () => { this.dead = true; });
      this.max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
      this.progs = {}; this.tx = [0, 1, 2, 3].map(i => { const t = gl.createTexture(), k = i === 3 ? gl.TEXTURE_3D : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k, t); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(f => gl.texParameteri(k, f, gl.NEAREST)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(f => gl.texParameteri(k, f, gl.CLAMP_TO_EDGE)); return t; });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.disable(gl.BLEND); gl.disable(gl.DITHER);
    }
    prog(key, src) {
      const gl = this.gl; let p = this.progs[key];
      if (!p) {
        const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, q = gl.createProgram();
        gl.attachShader(q, sh(gl.VERTEX_SHADER, VS)); const f = sh(gl.FRAGMENT_SHADER, HEAD + src); gl.attachShader(q, f); gl.linkProgram(q);
        if (!gl.getProgramParameter(q, gl.LINK_STATUS)) throw new Error('shader ' + key + ': ' + (gl.getShaderInfoLog(f) || gl.getProgramInfoLog(q)));
        const loc = {}; ['A', 'B', 'T', 'C', 'u', 'CH', 'sel', 'n', 'org'].forEach(k => { loc[k] = gl.getUniformLocation(q, k); }); p = this.progs[key] = { q, loc };
        gl.useProgram(q); gl.uniform1i(loc.A, 0); gl.uniform1i(loc.B, 1); gl.uniform1i(loc.T, 2); gl.uniform1i(loc.C, 3);
      }
      gl.useProgram(p.q); return p.loc;
    }
    size(w, h) {
      const cv = this.cv, gl = this.gl; if (cv.width >= w && cv.height >= h) return;
      cv.width = Math.min(this.max, Math.ceil(Math.max(w, cv.width) / 256) * 256); cv.height = Math.min(this.max, Math.ceil(Math.max(h, cv.height) / 256) * 256);
      if (gl.drawingBufferWidth !== cv.width || gl.drawingBufferHeight !== cv.height || gl.getError()) throw new Error('za mało pamięci karty');
      this.fresh = true;
    }
    tex(unit, src, R) { // wgrywa obszar R kanwy
      const gl = this.gl; let s = src;
      if (R.x || R.y || R.w !== src.width || R.h !== src.height) {
        const k = 'part' + unit; let c = this[k]; const w = Math.ceil(R.w / 256) * 256, h = Math.ceil(R.h / 256) * 256; if (!c || c.width < w || c.height < h) c = this[k] = newCanvas(w, h);
        const g = c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(src, R.x, R.y, R.w, R.h, 0, 0, R.w, R.h); s = c;
      }
      gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s);
    }
    data(unit, w, h, d) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); }
    draw(w, h) {
      const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, this.cv.height - h, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (this.fresh) { this.fresh = false; if (gl.getError()) throw new Error('za mało pamięci karty'); }
    }
    free() { const gl = this.gl; [0, 1, 2].forEach(i => this.data(i, 1, 1, null)); this.cv.width = this.cv.height = 1; this.part0 = this.part1 = null; this.lut3 = null; gl.activeTexture(gl.TEXTURE3); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB32F, 1, 1, 1, 0, gl.RGB, gl.FLOAT, null); }
  }
  let off = false, idle = 0; const ctx = {}, fails = {};
  const release = () => { for (const k in ctx) { if (!ctx[k].dead) ctx[k].free(); else delete ctx[k]; } };
  function use(w, h, fn) {
    if (off || w < 1 || h < 1) return null;
    const k = w <= 1024 && h <= 1024 ? 's' : 'l';
    try {
      if (ctx[k] && ctx[k].dead) delete ctx[k];
      const c = ctx[k] || (ctx[k] = new Ctx()); if (w > c.max || h > c.max) return null;
      const r = fn(c, c.gl); clearTimeout(idle); idle = setTimeout(release, 15000); return c.gl.isContextLost() ? null : r;
    } catch (e) { console.warn('GPU:', e.message); if (ctx[k]) try { ctx[k].free(); } catch { } delete ctx[k]; fails[k] = (fails[k] || 0) + 1; if (fails[k] > 3) off = true; return null; }
  }
  const LUTS = new Set(['brightnessContrast', 'levels', 'curves', 'exposure', 'invert', 'posterize']), ramp = new ImageData(256, 1);
  for (let i = 0; i < 256; i++) ramp.data.set([i, i, i, 255], i * 4);
  const U = {
    vibrance: v => [v.v, v.s],
    hueSaturation: v => { const g = HUES.map(([k, , a]) => [a, v['h@' + k] || 0, v['s@' + k] || 0, v['l@' + k] || 0]).filter(x => x[1] || x[2] || x[3]); return Object.assign([pv(v, 'h', 'all', 0), pv(v, 's', 'all', 0), pv(v, 'l', 'all', 0), v.col ? 1 : 0, ...g.flat()], { n: g.length }); },
    colorBalance: v => [...['s', 'm', 'h'].flatMap(t => ['r', 'g', 'b'].map(c => (v[c + '@' + t] || 0) * 0.7)), v.lum ? 1 : 0],
    blackWhite: v => { const c = hexToRgb(v.tc), t = rgbToHsl(c.r, c.g, c.b); return [...[v.r, v.y, v.g, v.c, v.b, v.m].map(x => x / 100), v.tint ? 1 : 0, t[0], t[1] * 0.6]; },
    photoFilter: v => { const c = hexToRgb(v.pre || v.c); return [c.r, c.g, c.b, v.d / 100, v.lum ? 1 : 0]; },
    channelMixer: v => { const f = o => ['r', 'g', 'b', 'k'].map(c => (v[c + '@' + o] != null ? v[c + '@' + o] : c === o ? 100 : 0) / 100), R = f('r'); return [...R, ...(v.mono ? R : f('g')), ...(v.mono ? R : f('b'))]; },
    threshold: v => [v.t],
    gradientMap: () => [],
    selectiveColor: v => ['r', 'y', 'g', 'c', 'b', 'm', 'w', 'n', 'k'].flatMap(k => ['C', 'M', 'Y', 'K'].map(x => (v[x + '@' + k] || 0) / 100)),
    colorLookup: v => Object.assign([v.m / 100], { n: v.lut.n }),
  };
  return {
    release, get active() { return !off; }, set enabled(v) { off = !v; },
    can: type => LUTS.has(type) || !!U[type],
    /* Dopasowanie obszaru R kanwy src; wynik leży w lewym górnym rogu zwróconej kanwy (ważny do końca zadania) */
    adjust(src, R, type, v, selC) {
      const isLut = LUTS.has(type); if (!isLut && !U[type] || type === 'colorLookup' && !v.lut) return null;
      return use(R.w, R.h, (c, gl) => {
        const l = c.prog(isLut ? 'lut' : type, ADJ_GL[isLut ? 'lut' : type] + ADJ_MAIN); c.size(R.w, R.h); c.tex(0, src, R); if (selC) c.tex(1, selC, R);
        if (isLut) { const t = new ImageData(256, 1); ADJ[type].process(ramp, t, v); c.data(2, 256, 1, t.data); }
        else {
          const a = U[type](v), u = new Float32Array(40); u.set(a); gl.uniform1fv(l.u, u); gl.uniform1i(l.n, a.n || 0);
          if (type === 'gradientMap') c.data(2, 256, 1, new Uint8Array(gradLUT(v.g, v.rev)));
          if (type === 'colorLookup' && c.lut3 !== v.lut) { gl.activeTexture(gl.TEXTURE3); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB32F, v.lut.n, v.lut.n, v.lut.n, 0, gl.RGB, gl.FLOAT, new Float32Array(v.lut.t)); c.lut3 = v.lut; }
        }
        gl.uniform1i(l.CH, c.cv.height); gl.uniform1i(l.sel, selC ? 1 : 0); c.draw(R.w, R.h); return c.cv;
      });
    },
    blend(dst, src, mode, alpha, R) {
      const m = MODES.indexOf(mode); if (m < 0) return null;
      return use(R.w, R.h, (c, gl) => { const l = c.prog('blend', BLEND); c.size(R.w, R.h); c.tex(0, dst, R); c.tex(1, src, R); gl.uniform1fv(l.u, new Float32Array([alpha])); gl.uniform1i(l.n, m); gl.uniform2i(l.org, R.x, R.y); gl.uniform1i(l.CH, c.cv.height); c.draw(R.w, R.h); return c.cv; });
    },
    lumToAlpha(src) {
      const w = src.width, h = src.height;
      return use(w, h, (c, gl) => { const l = c.prog('l2a', L2A); c.size(w, h); c.tex(0, src, { x: 0, y: 0, w, h }); gl.uniform1i(l.CH, c.cv.height); c.draw(w, h); const o = newCanvas(w, h); o.getContext('2d').drawImage(c.cv, 0, 0, w, h, 0, 0, w, h); return o; });
    },
    /* Największa alfa w każdej kolumnie i każdym wierszu */
    alphaProfile(src) {
      const w = src.width, h = src.height, N = 64;
      return use(w, h, (c, gl) => {
        const l = c.prog('maxa', MAXA); c.tex(0, src, { x: 0, y: 0, w, h });
        const fb = gl.createFramebuffer(), t1 = gl.createTexture(), t2 = gl.createTexture(), made = [t1, t2];
        const pass = (from, to, tw, th, dir, n) => {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, to); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0); gl.bindTexture(gl.TEXTURE_2D, from); gl.viewport(0, 0, tw, th); gl.uniform1i(l.sel, dir); gl.uniform1i(l.n, n); gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        const read = (tw, th) => { const a = new Uint8Array(tw * th * 4), r = new Uint8Array(tw * th); gl.readPixels(0, 0, tw, th, gl.RGBA, gl.UNSIGNED_BYTE, a); for (let i = 0; i < r.length; i++) r[i] = a[i * 4 + 3]; return r; };
        const hh = Math.ceil(h / N), ww = Math.ceil(w / N);
        pass(c.tx[0], t1, w, hh, 0, N); pass(t1, t2, w, 1, 0, hh); const cols = read(w, 1);
        pass(c.tx[0], t1, ww, h, 1, N); pass(t1, t2, 1, h, 1, ww); const rows = read(1, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); made.forEach(t => gl.deleteTexture(t)); gl.bindTexture(gl.TEXTURE_2D, c.tx[0]);
        if (gl.getError()) throw new Error('odczyt granic'); return { cols, rows };
      });
    },
  };
})();
