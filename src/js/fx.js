'use strict';
/* ===== Mieszanie, style warstw, morfologia, wypełnianie z uwzględnieniem zawartości ===== */

const NATIVE_BLEND = new Set(['source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity']);
const lum3 = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
/* funkcje na kanał, wartości 0..255: b = tło, s = warstwa */
const vivid = (b, s) => s < 128 ? (s <= 0 ? 0 : 255 - (255 - b) * 255 / (2 * s)) : (s >= 255 ? 255 : b * 255 / (2 * (255 - s)));
const CH_BLEND = {
  'linear-burn': (b, s) => b + s - 255,
  'linear-dodge': (b, s) => b + s,
  'vivid-light': vivid,
  'linear-light': (b, s) => b + 2 * s - 255,
  'pin-light': (b, s) => s < 128 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 255),
  'hard-mix': (b, s) => b + s >= 255 ? 255 : 0,
  subtract: (b, s) => b - s,
  divide: (b, s) => s <= 0 ? 255 : b * 255 / s,
};
/* Rysuje src na kontekście g w obszarze R dowolnym trybem mieszania Photoshopa */
function blendDraw(g, src, mode, alpha, R) {
  if (alpha <= 0 || R.w < 1 || R.h < 1) return;
  resetCtx(g);
  if (NATIVE_BLEND.has(mode)) {
    g.globalAlpha = alpha; g.globalCompositeOperation = mode;
    g.drawImage(src, R.x, R.y, R.w, R.h, R.x, R.y, R.w, R.h);
    resetCtx(g); return;
  }
  const hw = GPU.blend(g.canvas, src, mode, alpha, R);
  if (hw) { g.clearRect(R.x, R.y, R.w, R.h); g.drawImage(hw, 0, 0, R.w, R.h, R.x, R.y, R.w, R.h); return; }
  const D = g.getImageData(R.x, R.y, R.w, R.h), S = src.getContext('2d').getImageData(R.x, R.y, R.w, R.h);
  const d = D.data, s = S.data, f = CH_BLEND[mode];
  for (let i = 0; i < d.length; i += 4) {
    let as = s[i + 3] / 255 * alpha;
    if (as <= 0) continue;
    if (mode === 'dissolve') {
      const p = i >> 2, x = p % R.w + R.x, y = (p / R.w | 0) + R.y;
      let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177);
      if (((n ^ (n >>> 16)) >>> 0) / 4294967296 >= as) continue;
      as = 1;
    }
    const ab = d[i + 3] / 255, ao = as + ab * (1 - as);
    const br = d[i], bg = d[i + 1], bb = d[i + 2], sr = s[i], sg = s[i + 1], sb = s[i + 2];
    let r = sr, gg = sg, b = sb;
    if (f) { r = clamp(f(br, sr), 0, 255); gg = clamp(f(bg, sg), 0, 255); b = clamp(f(bb, sb), 0, 255); }
    else if (mode === 'darker-color') { if (lum3(br, bg, bb) < lum3(sr, sg, sb)) { r = br; gg = bg; b = bb; } }
    else if (mode === 'lighter-color') { if (lum3(br, bg, bb) > lum3(sr, sg, sb)) { r = br; gg = bg; b = bb; } }
    const k1 = as * (1 - ab), k2 = as * ab, k3 = ab * (1 - as);
    d[i] = (k1 * sr + k2 * r + k3 * br) / ao; d[i + 1] = (k1 * sg + k2 * gg + k3 * bg) / ao; d[i + 2] = (k1 * sb + k2 * b + k3 * bb) / ao; d[i + 3] = ao * 255;
  }
  g.putImageData(D, R.x, R.y);
}

/* ---- Transformata odległości (Felzenszwalb) ---- */
function edt(bin, W, H) {
  const INF = 1e12, f = new Float64Array(W * H);
  for (let i = 0; i < f.length; i++) f[i] = bin[i] ? 0 : INF;
  const n = Math.max(W, H), v = new Int32Array(n), z = new Float64Array(n + 1), t = new Float64Array(n);
  const pass = (off, step, len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 0; q < len; q++) t[q] = f[off + q * step];
    for (let q = 1; q < len; q++) {
      let s = ((t[q] + q * q) - (t[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (k > 0 && s <= z[k]) { k--; s = ((t[q] + q * q) - (t[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      if (s <= z[k]) { v[k] = q; z[k + 1] = INF; } else { k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const dx = q - v[k]; f[off + q * step] = dx * dx + t[v[k]]; }
  };
  for (let x = 0; x < W; x++) pass(x, W, H);
  for (let y = 0; y < H; y++) pass(y * W, 1, W);
  return f;
}
/* Rozszerza (px>0) lub zwęża (px<0) kanał alfa; zwraca białą maskę */
function resizeAlpha(c, px) {
  const b = alphaBounds(c), out = newCanvas(c.width, c.height);
  if (!b) return out;
  const pad = Math.ceil(Math.max(0, px)) + 2;
  const x0 = Math.max(0, b.x - pad), y0 = Math.max(0, b.y - pad), W = Math.min(c.width, b.x + b.w + pad) - x0, H = Math.min(c.height, b.y + b.h + pad) - y0;
  const a = c.getContext('2d').getImageData(x0, y0, W, H).data, bin = new Uint8Array(W * H), grow = px >= 0, r = Math.abs(px);
  for (let i = 0; i < bin.length; i++) bin[i] = grow ? (a[i * 4 + 3] >= 128 ? 1 : 0) : (a[i * 4 + 3] >= 128 ? 0 : 1);
  const d = edt(bin, W, H), img = new ImageData(W, H), o = img.data;
  for (let i = 0; i < bin.length; i++) {
    const q = Math.sqrt(d[i]);
    const v = grow ? clamp(r + 0.5 - q + (r === 0 ? 0.5 : 0), 0, 1) : clamp(q - r - 0.5 + 0.5, 0, 1);
    o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 255; o[i * 4 + 3] = v * 255;
  }
  out.getContext('2d').putImageData(img, x0, y0);
  return out;
}

/* ---- Style warstw ---- */
const FX_LIST = ['bevel', 'stroke', 'innerShadow', 'innerGlow', 'colorOverlay', 'gradientOverlay', 'patternOverlay', 'outerGlow', 'dropShadow'];
const FX_NAMES = { bevel: 'Skos i płaskorzeźba', stroke: 'Obrys', innerShadow: 'Cień wewnętrzny', innerGlow: 'Blask wewnętrzny', colorOverlay: 'Nakładka koloru', gradientOverlay: 'Nakładka gradientu', patternOverlay: 'Nakładka wzorku', outerGlow: 'Blask zewnętrzny', dropShadow: 'Cień' };
const FX_DEFAULTS = {
  bevel: { on: true, size: 8, depth: 100, angle: 120, altitude: 30, soften: 0, dir: 'up', hi: '#ffffff', hiO: 75, sh: '#000000', shO: 75 },
  stroke: { on: true, size: 3, pos: 'out', color: '#000000', opacity: 100 },
  innerShadow: { on: true, color: '#000000', opacity: 75, angle: 120, distance: 5, choke: 0, size: 5, blend: 'multiply' },
  innerGlow: { on: true, color: '#ffffbe', opacity: 75, choke: 0, size: 10, source: 'edge', blend: 'screen' },
  colorOverlay: { on: true, color: '#ff0000', opacity: 100, blend: 'source-over' },
  gradientOverlay: { on: true, grad: null, type: 'linear', angle: 90, scale: 100, reverse: false, opacity: 100, blend: 'source-over' },
  patternOverlay: { on: true, pattern: 0, scale: 100, opacity: 100, blend: 'source-over' },
  outerGlow: { on: true, color: '#ffffbe', opacity: 75, spread: 0, size: 10, blend: 'screen' },
  dropShadow: { on: true, color: '#000000', opacity: 75, angle: 120, distance: 7, spread: 0, size: 7, blend: 'multiply' },
};
function silhouette(c, color) { const o = newCanvas(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height); return o; }
function fxParts(content, fx, fill) {
  const W = content.width, H = content.height, R = { x: 0, y: 0, w: W, h: H }, behind = [];
  const mk = () => newCanvas(W, H);
  const shape = (spread, size) => spread > 0 && size > 0 ? resizeAlpha(content, size * spread / 100) : content;
  const cut = (c, op) => { const g = c.getContext('2d'); resetCtx(g); g.globalCompositeOperation = op; g.drawImage(content, 0, 0); resetCtx(g); };
  const off = f => { const a = f.angle * Math.PI / 180; return [-Math.cos(a) * f.distance, Math.sin(a) * f.distance]; };
  let f = fx.dropShadow;
  if (f && f.on) {
    const c = mk(), g = c.getContext('2d'), [dx, dy] = off(f), bl = f.size * (1 - f.spread / 100) / 2;
    if (bl > 0) g.filter = `blur(${bl}px)`; g.globalAlpha = f.opacity / 100;
    g.drawImage(silhouette(shape(f.spread, f.size), f.color), dx, dy); cut(c, 'destination-out');
    behind.push({ c, blend: f.blend });
  }
  f = fx.outerGlow;
  if (f && f.on) {
    const c = mk(), g = c.getContext('2d'), bl = f.size * (1 - f.spread / 100) / 2;
    if (bl > 0) g.filter = `blur(${bl}px)`; g.globalAlpha = f.opacity / 100;
    const s = silhouette(shape(Math.max(f.spread, 20), f.size), f.color);
    g.drawImage(s, 0, 0); g.drawImage(s, 0, 0); cut(c, 'destination-out');
    behind.push({ c, blend: f.blend });
  }
  const body = mk(), bg = body.getContext('2d');
  bg.globalAlpha = fill; bg.drawImage(content, 0, 0); resetCtx(bg);
  // efekty wewnętrzne mieszane z zawartością, przycięte do kształtu
  const inside = (c, blend, op = 1) => { cut(c, 'destination-in'); blendDraw(bg, c, fill < 0.01 && blend !== 'source-over' ? 'source-over' : blend, op, R); };
  f = fx.patternOverlay;
  if (f && f.on) { const c = mk(), g = c.getContext('2d'); g.fillStyle = patternFill(g, f.pattern, f.scale / 100); g.fillRect(0, 0, W, H); inside(c, f.blend, f.opacity / 100); }
  f = fx.gradientOverlay;
  if (f && f.on) {
    const b = contentBounds(content) || R, a = f.angle * Math.PI / 180, r = (Math.abs(Math.cos(a)) * b.w + Math.abs(Math.sin(a)) * b.h) / 2 * f.scale / 100, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const c = mk(); let p1 = { x: cx - Math.cos(a) * r, y: cy + Math.sin(a) * r }, p2 = { x: cx + Math.cos(a) * r, y: cy - Math.sin(a) * r };
    if (f.type !== 'linear') p1 = { x: cx, y: cy };
    paintGradient(c.getContext('2d'), W, H, f.type, f.grad || defaultGradient(), p1, p2, f.reverse);
    inside(c, f.blend, f.opacity / 100);
  }
  f = fx.colorOverlay;
  if (f && f.on) { const c = mk(), g = c.getContext('2d'); g.fillStyle = f.color; g.fillRect(0, 0, W, H); inside(c, f.blend, f.opacity / 100); }
  const inverseGlow = (f2, dx, dy) => {
    const c = mk(), g = c.getContext('2d'), src = f2.choke > 0 ? resizeAlpha(content, -f2.size * f2.choke / 100) : content, bl = f2.size * (1 - f2.choke / 100) / 2;
    const pad = 200, big = newCanvas(W + pad * 2, H + pad * 2), b2 = big.getContext('2d');
    b2.fillStyle = f2.color; b2.fillRect(0, 0, big.width, big.height); b2.globalCompositeOperation = 'destination-out'; b2.drawImage(src, pad, pad);
    if (bl > 0) g.filter = `blur(${bl}px)`; g.drawImage(big, dx - pad, dy - pad); resetCtx(g);
    return c;
  };
  f = fx.innerGlow;
  if (f && f.on) {
    let c;
    if (f.source === 'center') { c = mk(); const g = c.getContext('2d'); g.filter = `blur(${f.size / 2}px)`; g.drawImage(silhouette(resizeAlpha(content, -f.size / 2), f.color), 0, 0); resetCtx(g); } else c = inverseGlow(f, 0, 0);
    inside(c, f.blend, f.opacity / 100);
  }
  f = fx.innerShadow;
  if (f && f.on) { const [dx, dy] = off(f); inside(inverseGlow(f, dx, dy), f.blend, f.opacity / 100); }
  f = fx.bevel;
  if (f && f.on) bevelFx(content, f, bg);
  f = fx.stroke;
  if (f && f.on) {
    const s = f.size, o = f.pos === 'in' ? 0 : f.pos === 'mid' ? s / 2 : s, n = f.pos === 'out' ? 0 : f.pos === 'mid' ? s / 2 : s;
    const c = o > 0 ? resizeAlpha(content, o) : silhouette(content, '#fff'), g = c.getContext('2d');
    g.globalCompositeOperation = 'destination-out'; g.drawImage(n > 0 ? resizeAlpha(content, -n) : content, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = f.color; g.fillRect(0, 0, W, H); resetCtx(g);
    if (f.pos === 'out') { bg.globalCompositeOperation = 'destination-over'; } // obrys pod krawędzią – bez szczeliny na wygładzaniu
    if (f.pos === 'out') { const c2 = resizeAlpha(content, o), g2 = c2.getContext('2d'); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = f.color; g2.fillRect(0, 0, W, H); if (fill >= 1) { bg.globalAlpha = f.opacity / 100; bg.drawImage(c2, 0, 0); resetCtx(bg); } else { resetCtx(bg); bg.globalAlpha = f.opacity / 100; bg.drawImage(c, 0, 0); resetCtx(bg); } }
    else { bg.globalAlpha = f.opacity / 100; bg.drawImage(c, 0, 0); resetCtx(bg); }
  }
  return { behind, body };
}
function bevelFx(content, f, bg) {
  const b = contentBounds(content); if (!b) return;
  const W = b.w + 4, H = b.h + 4, ox = b.x - 2, oy = b.y - 2;
  const t = newCanvas(W, H); t.getContext('2d').drawImage(content, -ox, -oy);
  const a = getData(t).data, bin = new Uint8Array(W * H);
  for (let i = 0; i < bin.length; i++) bin[i] = a[i * 4 + 3] >= 128 ? 0 : 1;
  const D = edt(bin, W, H);
  // wysokość rośnie od krawędzi do „size”
  const hc = newCanvas(W, H), hi = new ImageData(W, H);
  for (let i = 0; i < bin.length; i++) { const v = Math.min(1, Math.sqrt(D[i]) / f.size) * 255; hi.data[i * 4] = hi.data[i * 4 + 1] = hi.data[i * 4 + 2] = v; hi.data[i * 4 + 3] = 255; }
  putData(hc, hi);
  const hb = newCanvas(W, H), hg = hb.getContext('2d'); hg.fillRect(0, 0, W, H); hg.filter = `blur(${Math.max(0.8, f.size / 6 + f.soften)}px)`; hg.drawImage(hc, 0, 0); hg.filter = 'none';
  const z = getData(hb).data, an = f.angle * Math.PI / 180, al = f.altitude * Math.PI / 180, sgn = f.dir === 'up' ? 1 : -1;
  const lx = Math.cos(an) * Math.cos(al) * sgn, ly = -Math.sin(an) * Math.cos(al) * sgn, lz = Math.sin(al), k = f.depth / 100 * f.size / 128;
  const hl = newCanvas(W, H), sl = newCanvas(W, H), hd = new ImageData(W, H), sd = new ImageData(W, H), c1 = hexToRgb(f.hi), c2 = hexToRgb(f.sh);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4, nx = -(z[i + 4] - z[i - 4]) * k / 2, ny = -(z[i + W * 4] - z[i - W * 4]) * k / 2;
    if (!nx && !ny) continue;
    const v = (nx * lx + ny * ly + lz) / Math.sqrt(nx * nx + ny * ny + 1) - lz;
    if (v > 0) { hd.data[i] = c1.r; hd.data[i + 1] = c1.g; hd.data[i + 2] = c1.b; hd.data[i + 3] = clamp(v / (1 - lz + 0.01), 0, 1) * f.hiO * 2.55; }
    else { sd.data[i] = c2.r; sd.data[i + 1] = c2.g; sd.data[i + 2] = c2.b; sd.data[i + 3] = clamp(-v / (lz + 0.3), 0, 1) * f.shO * 2.55; }
  }
  putData(hl, hd); putData(sl, sd);
  [[hl, 'screen'], [sl, 'multiply']].forEach(([c, m]) => {
    const full = newCanvas(content.width, content.height), g = full.getContext('2d'); g.drawImage(c, ox, oy); g.globalCompositeOperation = 'destination-in'; g.drawImage(content, 0, 0);
    blendDraw(bg, full, m, 1, { x: 0, y: 0, w: full.width, h: full.height });
  });
}

/* ---- Gradienty ---- grad = {c:[[pos,hex],...], a:[[pos,alfa 0-100],...]} */
const defaultGradient = () => ({ c: [[0, App.fg], [1, App.bg]], a: [[0, 100], [1, 100]] });
const GRADIENTS = [
  ['Pierwszy plan → tło', () => defaultGradient()],
  ['Pierwszy plan → przezroczystość', () => ({ c: [[0, App.fg], [1, App.fg]], a: [[0, 100], [1, 0]] })],
  ['Czarny, biały', { c: [[0, '#000000'], [1, '#ffffff']] }],
  ['Widmo', { c: [[0, '#ff0000'], [0.17, '#ffff00'], [0.33, '#00ff00'], [0.5, '#00ffff'], [0.67, '#0000ff'], [0.83, '#ff00ff'], [1, '#ff0000']] }],
  ['Zachód słońca', { c: [[0, '#2b1055'], [0.5, '#d5418a'], [1, '#ffb347']] }],
  ['Ocean', { c: [[0, '#021b79'], [1, '#05c7e8']] }],
  ['Mięta', { c: [[0, '#0f9b8e'], [1, '#c8ffd4']] }],
  ['Ogień', { c: [[0, '#1a0000'], [0.4, '#c81d00'], [0.75, '#ff9d00'], [1, '#fff6b0']] }],
  ['Złoto', { c: [[0, '#5c3a00'], [0.35, '#e0a82e'], [0.55, '#fff2b2'], [0.75, '#d79a1e'], [1, '#6e4700']] }],
  ['Chrom', { c: [[0, '#2989cc'], [0.5, '#ffffff'], [0.52, '#906a00'], [0.64, '#d99f00'], [1, '#ffffff']] }],
  ['Fiolet, pomarańcz', { c: [[0, '#6a11cb'], [1, '#ff7a18']] }],
  ['Stal', { c: [[0, '#3a3f44'], [0.5, '#c9d1d8'], [1, '#4b5157']] }],
];
function gradPreset(i) { const g = GRADIENTS[i][1], v = typeof g === 'function' ? g() : g; return { c: v.c.map(x => x.slice()), a: (v.a || [[0, 100], [1, 100]]).map(x => x.slice()) }; }
function gradStops(gr, reverse) {
  const C = gr.c.slice().sort((a, b) => a[0] - b[0]), A = (gr.a || [[0, 100], [1, 100]]).slice().sort((a, b) => a[0] - b[0]);
  const at = (L, p, f) => { if (p <= L[0][0]) return f(L[0][1], L[0][1], 0); for (let i = 1; i < L.length; i++) if (p <= L[i][0]) return f(L[i - 1][1], L[i][1], (p - L[i - 1][0]) / (L[i][0] - L[i - 1][0] || 1)); const e = L[L.length - 1][1]; return f(e, e, 0); };
  const pos = [...new Set([...C.map(x => x[0]), ...A.map(x => x[0]), 0, 1])].sort((a, b) => a - b);
  const o = pos.map(p => {
    const c = at(C, p, (x, y, t) => { const a = hexToRgb(x), b = hexToRgb(y); return [a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t]; });
    return [p, c, at(A, p, (x, y, t) => x + (y - x) * t) / 100];
  });
  return reverse ? o.map(([p, c, a]) => [1 - p, c, a]).reverse() : o;
}
const stopCss = ([, c, a]) => `rgba(${c.map(Math.round).join()},${a})`;
function gradLUT(gr, reverse) { const c = newCanvas(256, 1), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 256, 0); gradStops(gr, reverse).forEach(s => l.addColorStop(s[0], stopCss(s))); g.fillStyle = l; g.fillRect(0, 0, 256, 1); return getData(c).data; }
function gradCss(gr) { return `linear-gradient(90deg,${gradStops(gr).map(s => stopCss(s) + ' ' + s[0] * 100 + '%').join()})`; }
function paintGradient(g, W, H, type, gr, a, b, reverse) {
  const st = gradStops(gr, reverse), len = Math.max(0.5, Math.hypot(b.x - a.x, b.y - a.y));
  let l;
  if (type === 'diamond') {
    const lut = gradLUT(gr, reverse), img = new ImageData(W, H), o = img.data, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const dx = x + 0.5 - a.x, dy = y + 0.5 - a.y, k = Math.min(255, (Math.abs(dx * ux + dy * uy) + Math.abs(dy * ux - dx * uy)) / len * 255 | 0) * 4;
      o[i] = lut[k]; o[i + 1] = lut[k + 1]; o[i + 2] = lut[k + 2]; o[i + 3] = lut[k + 3];
    }
    const t = dataToCanvas(img); g.drawImage(t, 0, 0); return;
  }
  if (type === 'radial') l = g.createRadialGradient(a.x, a.y, 0, a.x, a.y, len);
  else if (type === 'angle') l = g.createConicGradient(Math.atan2(b.y - a.y, b.x - a.x), a.x, a.y);
  else if (type === 'reflected') l = g.createLinearGradient(a.x - (b.x - a.x), a.y - (b.y - a.y), b.x, b.y);
  else l = g.createLinearGradient(a.x, a.y, b.x, b.y);
  if (type === 'reflected') { st.forEach(s => { l.addColorStop(0.5 + s[0] / 2, stopCss(s)); l.addColorStop(0.5 - s[0] / 2, stopCss(s)); }); } else st.forEach(s => l.addColorStop(s[0], stopCss(s)));
  g.fillStyle = l; g.fillRect(0, 0, W, H);
}

/* ---- Wzorki ---- */
const PATTERNS = [];
function initPatterns() {
  const mk = (name, s, fn) => { const c = newCanvas(s, s), g = c.getContext('2d'); fn(g, s); PATTERNS.push({ name, c }); };
  mk('Szachownica', 32, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = '#000'; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); });
  mk('Kropki', 20, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = '#222'; g.beginPath(); g.arc(s / 2, s / 2, 5, 0, 7); g.fill(); });
  mk('Paski ukośne', 24, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.strokeStyle = '#333'; g.lineWidth = 6; g.beginPath(); for (let i = -1; i < 2; i++) { g.moveTo(i * s - 4, s + 4); g.lineTo(i * s + s + 4, -4); } g.stroke(); });
  mk('Kratka', 24, (g, s) => { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, s, s); g.strokeStyle = '#7d8aa0'; g.strokeRect(0.5, 0.5, s, s); });
  mk('Cegły', 48, (g, s) => { g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, s, s); g.fillStyle = '#a4492f'; g.fillRect(1, 1, s - 2, s / 2 - 2); g.fillRect(0, s / 2 + 1, s / 2 - 1, s / 2 - 2); g.fillRect(s / 2 + 1, s / 2 + 1, s / 2 - 1, s / 2 - 2); });
  mk('Papier', 128, (g, s) => { const i = g.createImageData(s, s); for (let k = 0; k < i.data.length; k += 4) { const v = 226 + Math.random() * 26; i.data[k] = v; i.data[k + 1] = v - 3; i.data[k + 2] = v - 10; i.data[k + 3] = 255; } g.putImageData(i, 0, 0); });
  try { JSON.parse(localStorage.getItem('imagecut.patterns') || '[]').forEach(p => { const im = new Image(), e = { name: p.n, c: newCanvas(1, 1), user: p.d }; PATTERNS.push(e); im.onload = () => { const c = newCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); e.c = c; }; im.src = p.d; }); } catch { /* ignore */ }
}
function patternFill(g, i, scale = 1) { const p = PATTERNS[i] || PATTERNS[0], f = g.createPattern(p.c, 'repeat'); f.setTransform(new DOMMatrix().scale(scale)); return f; }
function definePattern(name, c) {
  PATTERNS.push({ name, c, user: c.toDataURL() });
  try { localStorage.setItem('imagecut.patterns', JSON.stringify(PATTERNS.filter(p => p.user).map(p => ({ n: p.name, d: p.user })))); } catch { toast('Wzorek będzie dostępny tylko do zamknięcia programu (za duży)', 'warn'); }
}

/* ---- Interpolacja błonowa (push-pull) dla narzędzi naprawczych ---- */
function pushPull(val, known, W, H) { // val: Float32Array*3, known: Float32Array 0/1
  if (W < 2 || H < 2) return;
  const w = (W + 1) >> 1, hh = (H + 1) >> 1, v2 = new Float32Array(w * hh * 3), k2 = new Float32Array(w * hh);
  let holes = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, j = (y >> 1) * w + (x >> 1), k = known[i];
    if (k > 0) { v2[j * 3] += val[i * 3] * k; v2[j * 3 + 1] += val[i * 3 + 1] * k; v2[j * 3 + 2] += val[i * 3 + 2] * k; k2[j] += k; } else holes = true;
  }
  if (!holes) return;
  for (let j = 0; j < k2.length; j++) if (k2[j] > 0) { v2[j * 3] /= k2[j]; v2[j * 3 + 1] /= k2[j]; v2[j * 3 + 2] /= k2[j]; k2[j] = 1; }
  pushPull(v2, k2, w, hh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (known[i] > 0) continue;
    const fx = clamp((x - 0.5) / 2, 0, w - 1), fy = clamp((y - 0.5) / 2, 0, hh - 1), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(hh - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    for (let c = 0; c < 3; c++) val[i * 3 + c] = (v2[(y0 * w + x0) * 3 + c] * (1 - tx) + v2[(y0 * w + x1) * 3 + c] * tx) * (1 - ty) + (v2[(y1 * w + x0) * 3 + c] * (1 - tx) + v2[(y1 * w + x1) * 3 + c] * tx) * ty;
  }
}
function smoothHole(val, hole, W, H, n) { // wygładzenie Gaussa-Seidla po push-pull
  for (let it = 0; it < n; it++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (!hole[i]) continue;
    for (let c = 0; c < 3; c++) val[i * 3 + c] = (val[(i - 1) * 3 + c] + val[(i + 1) * 3 + c] + val[(i - W) * 3 + c] + val[(i + W) * 3 + c]) / 4;
  }
}
/* Wtapia obraz patch (kanwa rozmiaru dst) w dst w obrębie maski alfa m, dopasowując kolor do brzegu */
function healInto(dst, patch, m) {
  const b = alphaBounds(m, 8); if (!b) return cloneCanvas(dst);
  const x0 = Math.max(0, b.x - 3), y0 = Math.max(0, b.y - 3), W = Math.min(dst.width, b.x + b.w + 3) - x0, H = Math.min(dst.height, b.y + b.h + 3) - y0;
  const rd = c => c.getContext('2d').getImageData(x0, y0, W, H), D = rd(dst), P = rd(patch).data, M = rd(m).data, d = D.data;
  const val = new Float32Array(W * H * 3), kn = new Float32Array(W * H), hole = new Uint8Array(W * H);
  for (let i = 0; i < kn.length; i++) {
    const inside = M[i * 4 + 3] > 8; hole[i] = inside ? 1 : 0;
    if (!inside && d[i * 4 + 3] > 20 && P[i * 4 + 3] > 20) { kn[i] = 1; for (let c = 0; c < 3; c++) val[i * 3 + c] = d[i * 4 + c] - P[i * 4 + c]; }
  }
  pushPull(val, kn, W, H); smoothHole(val, hole, W, H, 20);
  for (let i = 0; i < kn.length; i++) {
    if (!hole[i] || P[i * 4 + 3] < 20) continue;
    const a = Math.min(1, M[i * 4 + 3] / 255), al = d[i * 4 + 3];
    for (let c = 0; c < 3; c++) { const v = P[i * 4 + c] + val[i * 3 + c]; d[i * 4 + c] = al < 20 ? v : d[i * 4 + c] + (v - d[i * 4 + c]) * a; }
    d[i * 4 + 3] = Math.max(al, P[i * 4 + 3] * a);
  }
  const o = cloneCanvas(dst); o.getContext('2d').putImageData(D, x0, y0);
  return o;
}

/* ---- Wypełnienie z uwzględnieniem zawartości (PatchMatch wieloskalowo) ---- */
function contentAwareFill(src, m) {
  const b = alphaBounds(m, 8); if (!b) return cloneCanvas(src);
  const pad = Math.round(clamp(Math.max(b.w, b.h) * 1.2, 40, 500));
  const x0 = Math.max(0, b.x - pad), y0 = Math.max(0, b.y - pad), CW = Math.min(src.width, b.x + b.w + pad) - x0, CH = Math.min(src.height, b.y + b.h + pad) - y0;
  const k = Math.min(1, Math.sqrt(90000 / (b.w * b.h)), 900 / Math.max(CW, CH));
  const shrink = (c, w, hh) => { const t = newCanvas(w, hh), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, y0, CW, CH, 0, 0, w, hh); return getData(t); };
  const levels = [];
  let s = k;
  for (;;) { const w = Math.max(8, Math.round(CW * s)), hh = Math.max(8, Math.round(CH * s)); levels.push([w, hh]); if (Math.min(b.w, b.h) * s < 6 || Math.min(w, hh) < 24 || levels.length > 7) break; s /= 2; }
  levels.reverse();
  const P = 3; let nnf = null, pw = 0, ph = 0, img = null, W, H;
  let seed = 7; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % Math.max(1, n | 0); };
  for (let li = 0; li < levels.length; li++) {
    [W, H] = levels[li];
    const D = shrink(src, W, H).data, M = shrink(m, W, H).data, hole = new Uint8Array(W * H), bad = new Uint8Array(W * H);
    const I = new Float32Array(W * H * 3);
    for (let i = 0; i < hole.length; i++) { hole[i] = M[i * 4 + 3] > 8 ? 1 : 0; if (D[i * 4 + 3] < 200) bad[i] = 1; for (let c = 0; c < 3; c++) I[i * 3 + c] = D[i * 4 + c]; }
    // poprawne środki źródeł: łatka w całości poza dziurą
    const sum = new Int32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += hole[y * W + x] | bad[y * W + x]; sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + r; } }
    const ok = (x, y) => x >= P && y >= P && x < W - P && y < H - P && sum[(y + P + 1) * (W + 1) + x + P + 1] - sum[(y - P) * (W + 1) + x + P + 1] - sum[(y + P + 1) * (W + 1) + x - P] + sum[(y - P) * (W + 1) + x - P] === 0;
    const valid = []; for (let y = P; y < H - P; y++) for (let x = P; x < W - P; x++) if (ok(x, y)) valid.push(y * W + x);
    if (!valid.length) { if (li < levels.length - 1) continue; img = I; break; }
    const pts = []; for (let i = 0; i < hole.length; i++) { const x = i % W, y = i / W | 0; let near = 0; for (let dy = -P; dy <= P && !near; dy++) for (let dx = -P; dx <= P; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && hole[yy * W + xx]) { near = 1; break; } } if (near) pts.push(i); }
    const N = new Int32Array(W * H).fill(-1), E = new Float32Array(W * H).fill(1e12);
    const cost = (i, q, lim) => {
      const x = i % W, y = i / W | 0, qx = q % W, qy = q / W | 0; let e = 0, n = 0;
      for (let dy = -P; dy <= P; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -P; dx <= P; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; const a = (yy * W + xx) * 3, z = ((qy + dy) * W + qx + dx) * 3, d0 = I[a] - I[z], d1 = I[a + 1] - I[z + 1], d2 = I[a + 2] - I[z + 2]; e += d0 * d0 + d1 * d1 + d2 * d2; n++; } if (n && e > lim * 49) return 1e12; }
      return n ? e / n : 1e12;
    };
    if (nnf) { // przeniesienie dopasowań z grubszego poziomu
      for (const i of pts) { const x = i % W, y = i / W | 0, cx = Math.min(pw - 1, x * pw / W | 0), cy = Math.min(ph - 1, y * ph / H | 0), q = nnf[cy * pw + cx]; if (q >= 0) { const qx = Math.round((q % pw) * W / pw + (x - cx * W / pw)), qy = Math.round((q / pw | 0) * H / ph + (y - cy * H / ph)); if (ok(qx, qy)) N[i] = qy * W + qx; } if (N[i] < 0) N[i] = valid[rnd(valid.length)]; if (hole[i]) for (let c = 0; c < 3; c++) I[i * 3 + c] = I[N[i] * 3 + c]; }
    } else {
      const kn = new Float32Array(W * H); for (let i = 0; i < kn.length; i++) kn[i] = hole[i] || bad[i] ? 0 : 1;
      pushPull(I, kn, W, H); for (const i of pts) N[i] = valid[rnd(valid.length)];
    }
    const iters = li === levels.length - 1 ? 3 : li === 0 ? 10 : 5;
    for (let it = 0; it < iters; it++) {
      for (const i of pts) E[i] = cost(i, N[i], 1e12);
      for (let sw = 0; sw < 2; sw++) {
        const dir = sw ? -1 : 1;
        for (let n = 0; n < pts.length; n++) {
          const i = pts[sw ? pts.length - 1 - n : n], x = i % W, y = i / W | 0;
          const tryQ = (qx, qy) => { if (!ok(qx, qy)) return; const q = qy * W + qx; if (q === N[i]) return; const e = cost(i, q, E[i]); if (e < E[i]) { E[i] = e; N[i] = q; } };
          const lx = x - dir, ly = y - dir;
          if (lx >= 0 && lx < W && N[i - dir] >= 0) tryQ(N[i - dir] % W + dir, N[i - dir] / W | 0);
          if (ly >= 0 && ly < H && N[i - dir * W] >= 0) tryQ(N[i - dir * W] % W, (N[i - dir * W] / W | 0) + dir);
          for (let r = Math.max(W, H); r >= 1; r >>= 1) tryQ((N[i] % W) + rnd(r * 2 + 1) - r, (N[i] / W | 0) + rnd(r * 2 + 1) - r);
        }
      }
      const acc = new Float32Array(W * H * 3), wt = new Float32Array(W * H);
      for (const i of pts) {
        const x = i % W, y = i / W | 0, q = N[i], qx = q % W, qy = q / W | 0, w = 1 / (1 + E[i]);
        for (let dy = -P; dy <= P; dy++) for (let dx = -P; dx <= P; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const a = yy * W + xx; if (!hole[a]) continue; const z = ((qy + dy) * W + qx + dx) * 3; acc[a * 3] += I[z] * w; acc[a * 3 + 1] += I[z + 1] * w; acc[a * 3 + 2] += I[z + 2] * w; wt[a] += w; }
      }
      for (const i of pts) if (hole[i] && wt[i] > 0) for (let c = 0; c < 3; c++) I[i * 3 + c] = acc[i * 3 + c] / wt[i];
    }
    nnf = N; pw = W; ph = H; img = I;
  }
  const out = new ImageData(W, H); for (let i = 0; i < W * H; i++) { out.data[i * 4] = img[i * 3]; out.data[i * 4 + 1] = img[i * 3 + 1]; out.data[i * 4 + 2] = img[i * 3 + 2]; out.data[i * 4 + 3] = 255; }
  const patch = newCanvas(src.width, src.height), pg = patch.getContext('2d'); pg.imageSmoothingQuality = 'high'; pg.drawImage(dataToCanvas(out), x0, y0, CW, CH);
  return healInto(src, patch, m);
}

/* ---- Przekształcenie rzutowe ---- H = 9 liczb (wierszami), mapuje źródło → cel */
function mat3mul(a, b) { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; }
function mat3inv(m) {
  const [a, b, c, d, e, f, g, hh, i] = m, A = e * i - f * hh, B = -(d * i - f * g), C = d * hh - e * g, D = a * A + b * B + c * C || 1e-12;
  return [A, -(b * i - c * hh), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * hh - b * g), a * e - b * d].map(v => v / D);
}
const mat3pt = (m, x, y) => { const w = m[6] * x + m[7] * y + m[8] || 1e-9; return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w }; };
const isAffine = m => Math.abs(m[6]) < 1e-9 && Math.abs(m[7]) < 1e-9;
const ID3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
function squareToQuad(q) { // jednostkowy kwadrat → czworokąt [lg, pg, pd, ld]
  const [p0, p1, p2, p3] = q, dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y;
  if (Math.abs(sx) < 1e-6 && Math.abs(sy) < 1e-6) return [p1.x - p0.x, p3.x - p0.x, p0.x, p1.y - p0.y, p3.y - p0.y, p0.y, 0, 0, 1];
  const D = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / D, hh = (dx1 * sy - sx * dy1) / D;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + hh * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + hh * p3.y, p0.y, g, hh, 1];
}
function rectToQuad(b, q) { return mat3mul(squareToQuad(q), [1 / b.w, 0, -b.x / b.w, 0, 1 / b.h, -b.y / b.h, 0, 0, 1]); }
/* Przekształca kanwę; zwraca {c,x,y} w układzie celu. sx,sy – położenie źródła */
function warpCanvas(src, sx, sy, M, smooth = true) {
  const q = [[0, 0], [src.width, 0], [src.width, src.height], [0, src.height]].map(([x, y]) => mat3pt(M, x + sx, y + sy));
  const x0 = Math.floor(clamp(Math.min(...q.map(p => p.x)), -20000, 20000)), y0 = Math.floor(clamp(Math.min(...q.map(p => p.y)), -20000, 20000));
  const x1 = Math.ceil(clamp(Math.max(...q.map(p => p.x)), -20000, 20000)), y1 = Math.ceil(clamp(Math.max(...q.map(p => p.y)), -20000, 20000));
  let W = Math.max(1, x1 - x0), H = Math.max(1, y1 - y0);
  if (W * H > 1.6e8) { W = Math.min(W, 12000); H = Math.min(H, 12000); }
  const o = newCanvas(W, H), g = o.getContext('2d');
  if (isAffine(M)) {
    // stopniowe zmniejszanie dla ostrości
    let s = src, k = 1; const sc = Math.max(Math.hypot(M[0], M[3]), Math.hypot(M[1], M[4]));
    if (smooth) while (sc * k < 0.5 && s.width > 2 && s.height > 2) { const t = newCanvas(Math.ceil(s.width / 2), Math.ceil(s.height / 2)), tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(s, 0, 0, s.width / 2, s.height / 2); s = t; k *= 2; }
    g.imageSmoothingEnabled = smooth; g.imageSmoothingQuality = 'high';
    g.setTransform(M[0], M[3], M[1], M[4], M[2] - x0, M[5] - y0); g.translate(sx, sy); g.scale(k, k); g.drawImage(s, 0, 0);
    resetCtx(g); return { c: o, x: x0, y: y0 };
  }
  const I = mat3inv(M), S = getData(src), s = S.data, sw = S.width, sh = S.height, out = new ImageData(W, H), d = out.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x + x0 + 0.5, Y = y + y0 + 0.5, w = I[6] * X + I[7] * Y + I[8], u = (I[0] * X + I[1] * Y + I[2]) / w - sx - 0.5, v = (I[3] * X + I[4] * Y + I[5]) / w - sy - 0.5;
    if (!(u > -1 && v > -1 && u < sw && v < sh)) continue;
    sampleBilinear(s, sw, sh, u, v, d, (y * W + x) * 4);
  }
  putData(o, out);
  return { c: o, x: x0, y: y0 };
}
function sampleBilinear(s, sw, sh, u, v, d, o, edge) {
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
  let r = 0, g = 0, b = 0, a = 0;
  for (let k = 0; k < 4; k++) {
    let x = x0 + (k & 1), y = y0 + (k >> 1); const w = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy);
    if (w === 0) continue;
    if (edge) { x = clamp(x, 0, sw - 1); y = clamp(y, 0, sh - 1); } else if (x < 0 || y < 0 || x >= sw || y >= sh) continue;
    const i = (y * sw + x) * 4, wa = w * s[i + 3]; r += s[i] * wa; g += s[i + 1] * wa; b += s[i + 2] * wa; a += wa;
  }
  if (a > 0) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; d[o + 3] = a; } else d[o + 3] = 0;
}
