'use strict';
/* ===== Filtry, Skraplanie, Korekcja zdjęcia ===== */

/* Pas wierszy liczony przez ten wątek; [0, 1] = cały obraz */
let BAND = [0, 1];
const setBand = b => { BAND = b; }, bandA = H => Math.floor(H * BAND[0] / BAND[1]), bandB = H => Math.floor(H * (BAND[0] + 1) / BAND[1]);
/* Filtr rozdzielny liczony tylko dla pasa z zapasem wierszy */
function inBand(src, dst, pad, fn) {
  if (BAND[1] === 1) { fn(src, dst); return; }
  const W4 = src.width * 4, H = src.height, a = bandA(H), b = bandB(H), p = Math.max(0, a - pad), q = Math.min(H, b + pad), keep = BAND; if (b <= a) return;
  const t = { data: new Uint8ClampedArray((q - p) * W4), width: src.width, height: q - p };
  BAND = [0, 1]; try { fn({ data: src.data.subarray(p * W4, q * W4), width: src.width, height: q - p }, t); } finally { BAND = keep; }
  dst.data.set(t.data.subarray((a - p) * W4, (b - p) * W4), a * W4);
}
/* Zadania dla wątków pomocniczych (pool.js) */
const JOBS = {
  filter: (s, o, id, v, cx) => FILTERS[id][2](s, o, v, cx),
  adj: (s, o, id, v, cx) => ADJ[id].process(s, o, v, cx),
  conv: (s, o, id, v) => convolve(s, o, v.k, v.n, v.div, v.bias),
  cr: (s, o, id, v) => crProcess(s, o, v.P, v.big, v.mid, v.small),
  liquify: (s, o, id, v) => liquifyApply(s, o, v),
};

function blurCanvasData(src, radius, cache) {
  if (radius <= 0) return src;
  const W = src.width, H = src.height, pad = Math.ceil(Math.min(radius * 2.5, 300));
  // powielone krawędzie, aby rozmycie nie przyciemniało brzegów
  if (!cache.pad || cache.padN < pad || cache.src !== src) {
    const s = dataToCanvas(src), b = newCanvas(W + pad * 2, H + pad * 2), g = b.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(s, 0, 0, 1, H, 0, pad, pad, H); g.drawImage(s, W - 1, 0, 1, H, W + pad, pad, pad, H);
    g.drawImage(s, 0, 0, W, 1, pad, 0, W, pad); g.drawImage(s, 0, H - 1, W, 1, pad, H + pad, W, pad);
    [[0, 0, 0, 0], [W - 1, 0, W + pad, 0], [0, H - 1, 0, H + pad], [W - 1, H - 1, W + pad, H + pad]].forEach(([a, c, x, y]) => g.drawImage(s, a, c, 1, 1, x, y, pad, pad));
    g.drawImage(s, pad, pad); cache.pad = b; cache.padN = pad; cache.src = src;
  }
  const t = newCanvas(W, H), g = t.getContext('2d'); g.filter = `blur(${radius}px)`; g.drawImage(cache.pad, -cache.padN, -cache.padN); g.filter = 'none';
  return getData(t);
}
function convolve(src, dst, k, n, div, bias) {
  const W = src.width, H = src.height, s = src.data, o = dst.data, m = n >> 1;
  for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, q = 0;
    for (let ky = -m; ky <= m; ky++) { const yy = clamp(y + ky, 0, H - 1) * W; for (let kx = -m; kx <= m; kx++, q++) { const w = k[q]; if (!w) continue; const j = (yy + clamp(x + kx, 0, W - 1)) * 4; r += s[j] * w; g += s[j + 1] * w; b += s[j + 2] * w; } }
    const i = (y * W + x) * 4; o[i] = r / div + bias; o[i + 1] = g / div + bias; o[i + 2] = b / div + bias; o[i + 3] = s[i + 3];
  }
}
function boxBlur(src, dst, r, times = 1) { inBand(src, dst, (r + 1) * times + 1, (s, d) => boxBlurAll(s, d, r, times)); }
function boxBlurAll(src, dst, r, times) { // rozmycie pudełkowe z alfą premnożoną, O(n)
  const W = src.width, H = src.height, n = W * H; let a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) { const k = src.data[i + 3] / 255; a[i] = src.data[i] * k; a[i + 1] = src.data[i + 1] * k; a[i + 2] = src.data[i + 2] * k; a[i + 3] = src.data[i + 3]; }
  const pass = (A, B, len, lines, st, ls) => { const w = 1 / (2 * r + 1); for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) { const o = l * ls + c; let s = A[o] * (r + 1); for (let i = 1; i <= r; i++) s += A[o + Math.min(len - 1, i) * st]; for (let i = 0; i < len; i++) { B[o + i * st] = s * w; s += A[o + Math.min(len - 1, i + r + 1) * st] - A[o + Math.max(0, i - r) * st]; } } };
  for (let t = 0; t < times; t++) { pass(a, b, W, H, 4, W * 4); pass(b, a, H, W, W * 4, 4); }
  for (let i = 0; i < n * 4; i += 4) { const k = a[i + 3] / 255 || 1; dst.data[i] = a[i] / k; dst.data[i + 1] = a[i + 1] / k; dst.data[i + 2] = a[i + 2] / k; dst.data[i + 3] = a[i + 3]; }
}
/* Odwzorowanie geometryczne: fn(x,y) → [u,v] w źródle */
function remap(src, dst, fn, wrap) {
  const W = src.width, H = src.height;
  for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { let [u, v] = fn(x, y); if (wrap) { u = ((u % W) + W) % W; v = ((v % H) + H) % H; } sampleBilinear(src.data, W, H, u, v, dst.data, (y * W + x) * 4, true); }
}
function median(src, dst, r, thr) { // histogram przesuwany (Huang)
  const W = src.width, H = src.height, s = src.data, o = dst.data, half = ((2 * r + 1) * (2 * r + 1)) >> 1;
  for (let c = 0; c < 3; c++) for (let y = bandA(H), yE = bandB(H); y < yE; y++) {
    const hs = new Uint16Array(256); let med = 0, lt = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) hs[s[(clamp(y + dy, 0, H - 1) * W + clamp(dx, 0, W - 1)) * 4 + c]]++;
    while (lt + hs[med] <= half) lt += hs[med++];
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4 + c; o[i] = thr && Math.abs(s[i] - med) <= thr ? s[i] : med;
      if (x === W - 1) break;
      for (let dy = -r; dy <= r; dy++) { const yy = clamp(y + dy, 0, H - 1) * W, a = s[(yy + clamp(x - r, 0, W - 1)) * 4 + c], b = s[(yy + clamp(x + r + 1, 0, W - 1)) * 4 + c]; hs[a]--; if (a < med) lt--; hs[b]++; if (b < med) lt++; }
      while (lt > half) lt -= hs[--med]; while (lt + hs[med] <= half) lt += hs[med++];
    }
  }
}
function minmax(src, dst, r, max) { inBand(src, dst, r + 1, (s, d) => minmaxAll(s, d, r, max)); }
function minmaxAll(src, dst, r, max) { // erozja/dylatacja kwadratem, rozdzielnie
  const W = src.width, H = src.height, f = max ? Math.max : Math.min; const t = new Uint8ClampedArray(src.data.length);
  const pass = (A, B, len, lines, st, ls) => { for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) { const o = l * ls + c, q = []; let hd = 0; for (let i = -r; i < len; i++) { const j = i + r; if (j < len) { const v = A[o + j * st]; while (q.length > hd && (max ? A[o + q[q.length - 1] * st] <= v : A[o + q[q.length - 1] * st] >= v)) q.pop(); q.push(j); } while (q[hd] < i - r) hd++; if (i >= 0) B[o + i * st] = A[o + q[hd] * st]; } } };
  pass(src.data, t, W, H, 4, W * 4); pass(t, dst.data, H, W, W * 4, 4); void f;
}
function bilateral(src, dst, r, t) {
  const W = src.width, H = src.height, s = src.data, o = dst.data, st = Math.max(1, Math.round(r / 5));
  for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; let wr = 0, wg = 0, wb = 0, R = 0, G = 0, B = 0;
    for (let dy = -r; dy <= r; dy += st) { const yy = clamp(y + dy, 0, H - 1) * W; for (let dx = -r; dx <= r; dx += st) { const j = (yy + clamp(x + dx, 0, W - 1)) * 4; let w = 1 - Math.abs(s[j] - s[i]) / (2.5 * t); if (w > 0) { R += s[j] * w; wr += w; } w = 1 - Math.abs(s[j + 1] - s[i + 1]) / (2.5 * t); if (w > 0) { G += s[j + 1] * w; wg += w; } w = 1 - Math.abs(s[j + 2] - s[i + 2]) / (2.5 * t); if (w > 0) { B += s[j + 2] * w; wb += w; } } }
    o[i] = wr ? R / wr : s[i]; o[i + 1] = wg ? G / wg : s[i + 1]; o[i + 2] = wb ? B / wb : s[i + 2]; o[i + 3] = s[i + 3];
  }
}
const mkRnd = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function clouds(W, H, seed) {
  const rnd = mkRnd(seed), G = 256, tab = Float32Array.from({ length: G * G }, rnd), out = new Float32Array(W * H), sm = t => t * t * (3 - 2 * t); let amp = 0.5, f = 4 / Math.max(W, H);
  for (let o = 0; o < 8; o++) { for (let y = 0; y < H; y++) { const v = y * f + o * 17, y0 = v | 0, ty = sm(v - y0), a = (y0 & 255) * G, b = ((y0 + 1) & 255) * G; for (let x = 0; x < W; x++) { const u = x * f + o * 31, x0 = u | 0, tx = sm(u - x0), p = x0 & 255, q = (x0 + 1) & 255; out[y * W + x] += amp * ((tab[a + p] * (1 - tx) + tab[a + q] * tx) * (1 - ty) + (tab[b + p] * (1 - tx) + tab[b + q] * tx) * ty); } } amp *= 0.55; f *= 2; }
  return out.map(v => clamp((v - 0.3) * 1.75, 0, 1));
}
function cells(src, dst, size, bg) { // krystalizacja / puentylizm
  const W = src.width, H = src.height, gw = Math.ceil(W / size) + 2, gh = Math.ceil(H / size) + 2, rnd = mkRnd(99), px = [], py = [], col = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const a = (x - 1 + rnd()) * size, b = (y - 1 + rnd()) * size, i = (clamp(b | 0, 0, H - 1) * W + clamp(a | 0, 0, W - 1)) * 4; px.push(a); py.push(b); col.push(i); }
  const s = src.data, o = dst.data;
  for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { const gx = (x / size | 0) + 1, gy = (y / size | 0) + 1; let m = 1e9, k = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const j = clamp(gy + a, 0, gh - 1) * gw + clamp(gx + b, 0, gw - 1), dd = (px[j] - x) ** 2 + (py[j] - y) ** 2; if (dd < m) { m = dd; k = j; } } const i = (y * W + x) * 4, c = col[k]; if (bg && m > size * size * 0.2) { o[i] = bg.r; o[i + 1] = bg.g; o[i + 2] = bg.b; } else { o[i] = s[c]; o[i + 1] = s[c + 1]; o[i + 2] = s[c + 2]; } o[i + 3] = bg ? s[i + 3] : s[c + 3]; }
}
const polar = (W, H) => ({ cx: W / 2, cy: H / 2, R: Math.min(W, H) / 2 });
const edgesOf = (s, d, inv) => { const W = s.width, H = s.height, a = s.data, o = d.data; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, l = x ? -4 : 0, r = x < W - 1 ? 4 : 0, u = y ? -W * 4 : 0, b = y < H - 1 ? W * 4 : 0; for (let c = 0; c < 3; c++) { const q = i + c, gx = a[q + r] - a[q + l], gy = a[q + b] - a[q + u], v = Math.hypot(gx, gy) * 1.6; o[q] = inv ? 255 - v : v; } o[i + 3] = a[i + 3]; } };

/* fl: nazwa, params, process(src,dst,v,cx); bez params = natychmiast */
const FILTERS = {
  average: ['Uśrednij', [], (s, d) => { let r = 0, g = 0, b = 0, n = 0; const D = App.cur.sel ? getData(App.cur.sel).data : null; for (let i = 0; i < s.data.length; i += 4) { const w = s.data[i + 3] * (D ? D[i + 3] / 255 : 1); r += s.data[i] * w; g += s.data[i + 1] * w; b += s.data[i + 2] * w; n += w; } for (let i = 0; i < s.data.length; i += 4) { d.data[i] = r / n; d.data[i + 1] = g / n; d.data[i + 2] = b / n; } }],
  blur: ['Rozmycie', [], (s, d) => boxBlur(s, d, 1)], blurMore: ['Rozmycie silniejsze', [], (s, d) => boxBlur(s, d, 1, 3)],
  box: ['Rozmycie pudełkowe', [N('r', 'Promień', 1, 500, 10, 1, 'px')], (s, d, v) => boxBlur(s, d, v.r | 0)],
  gaussian: ['Rozmycie gaussowskie', [N('r', 'Promień', 0.1, 250, 4, 0.1, 'px')], (s, d, v, c) => d.data.set(blurCanvasData(s, v.r, c.cache).data)],
  motion: ['Poruszenie', [N('a', 'Kąt', -90, 90, 0, 1, '°'), N('l', 'Odległość', 1, 500, 20, 1, 'px')], (s, d, v) => { const W = s.width, H = s.height, a = v.a * Math.PI / 180, n = Math.min(80, Math.max(2, v.l | 0)), dx = Math.cos(a) * v.l / n, dy = -Math.sin(a) * v.l / n; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, q = 0; for (let k = -n / 2; k <= n / 2; k++) { const i = (clamp(Math.round(y + dy * k), 0, H - 1) * W + clamp(Math.round(x + dx * k), 0, W - 1)) * 4, w = s.data[i + 3]; r += s.data[i] * w; g += s.data[i + 1] * w; b += s.data[i + 2] * w; q += w; } const o = (y * W + x) * 4; if (q) { d.data[o] = r / q; d.data[o + 1] = g / q; d.data[o + 2] = b / q; } d.data[o + 3] = q / (Math.floor(n / 2) * 2 + 1); } }, 1],
  radial: ['Rozmycie promieniste', [N('n', 'Wartość', 1, 100, 10), { key: 'm', type: 'select', label: 'Metoda', value: 'spin', options: [['spin', 'Obrót'], ['zoom', 'Powiększenie']] }], (s, d, v) => { const W = s.width, H = s.height, cx = W / 2, cy = H / 2, S = 24; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, a = 0; const dx = x - cx, dy = y - cy; for (let k = 0; k < S; k++) { const t = (k / (S - 1) - 0.5) * v.n / 100; let u, w; if (v.m === 'spin') { const q = t * 0.8, c = Math.cos(q), z = Math.sin(q); u = cx + dx * c - dy * z; w = cy + dx * z + dy * c; } else { const q = 1 + t; u = cx + dx * q; w = cy + dy * q; } const i = (clamp(Math.round(w), 0, H - 1) * W + clamp(Math.round(u), 0, W - 1)) * 4; r += s.data[i]; g += s.data[i + 1]; b += s.data[i + 2]; a += s.data[i + 3]; } const o = (y * W + x) * 4; d.data[o] = r / S; d.data[o + 1] = g / S; d.data[o + 2] = b / S; d.data[o + 3] = a / S; } }, 1],
  surface: ['Rozmycie powierzchniowe', [N('r', 'Promień', 1, 50, 8, 1, 'px'), N('t', 'Próg', 2, 255, 25)], (s, d, v) => bilateral(s, d, v.r | 0, v.t), 1],
  tilt: ['Tilt-Shift', [N('y', 'Położenie ostrości', 0, 100, 50, 1, '%'), N('w', 'Szerokość ostrości', 0, 100, 20, 1, '%'), N('f', 'Przejście', 1, 100, 25, 1, '%'), N('r', 'Rozmycie', 1, 60, 12, 1, 'px')], (s, d, v, c) => { const B = blurCanvasData(s, v.r, c.cache).data, B2 = blurCanvasData(s, v.r / 3, c.cache).data, W = s.width, H = s.height; for (let y = 0; y < H; y++) { const t = clamp((Math.abs(y / H * 100 - v.y) - v.w / 2) / v.f, 0, 1); for (let i = y * W * 4; i < (y + 1) * W * 4; i++) d.data[i] = t < 0.5 ? s.data[i] + (B2[i] - s.data[i]) * t * 2 : B2[i] + (B[i] - B2[i]) * (t * 2 - 1); } }],
  pinch: ['Ściśnięcie', [N('a', 'Wartość', -100, 100, 50, 1, '%')], (s, d, v) => { const { cx, cy } = polar(s.width, s.height); remap(s, d, (x, y) => { const dx = (x - cx) / cx, dy = (y - cy) / cy, r = Math.hypot(dx, dy); if (r >= 1 || !r) return [x, y]; const k = Math.pow(Math.sin(Math.PI / 2 * r), -v.a / 100); return [cx + dx * k * cx, cy + dy * k * cy]; }); }],
  polar: ['Współrzędne biegunowe', [{ key: 'm', type: 'select', label: 'Tryb', value: 'to', options: [['to', 'Prostokątne na biegunowe'], ['from', 'Biegunowe na prostokątne']] }], (s, d, v) => { const W = s.width, H = s.height, { cx, cy } = polar(W, H); remap(s, d, v.m === 'to' ? (x, y) => { const dx = (x - cx) / cx, dy = (y - cy) / cy; return [((Math.atan2(dx, -dy) / (2 * Math.PI)) + 0.5) * W, Math.hypot(dx, dy) * H]; } : (x, y) => { const a = (x / W - 0.5) * 2 * Math.PI, r = y / H; return [cx + Math.sin(a) * r * cx, cy - Math.cos(a) * r * cy]; }); }],
  ripple: ['Zmarszczki', [N('a', 'Wartość', -999, 999, 100, 1, '%'), { key: 'z', type: 'select', label: 'Rozmiar', value: '16', options: [['8', 'Mały'], ['16', 'Średni'], ['40', 'Duży']] }], (s, d, v) => { const k = 2 * Math.PI / v.z, a = v.a / 100 * v.z / 6; remap(s, d, (x, y) => [x + Math.sin(y * k + Math.sin(x * k * 0.7)) * a, y + Math.sin(x * k + Math.sin(y * k * 0.7)) * a]); }],
  spherize: ['Sferyzacja', [N('a', 'Wartość', -100, 100, 100, 1, '%')], (s, d, v) => { const { cx, cy } = polar(s.width, s.height), a = v.a / 100; remap(s, d, (x, y) => { const dx = (x - cx) / cx, dy = (y - cy) / cy, r = Math.hypot(dx, dy); if (r >= 1 || !r) return [x, y]; const q = a > 0 ? Math.asin(r) / (Math.PI / 2) : Math.sin(r * Math.PI / 2), k = 1 + (q / r - 1) * Math.abs(a); return [cx + dx * k * cx, cy + dy * k * cy]; }); }],
  twirl: ['Wir', [N('a', 'Kąt', -999, 999, 50, 1, '°')], (s, d, v) => { const { cx, cy } = polar(s.width, s.height), a = v.a * Math.PI / 180; remap(s, d, (x, y) => { const dx = (x - cx) / cx, dy = (y - cy) / cy, r = Math.hypot(dx, dy); if (r >= 1) return [x, y]; const t = a * (1 - r) * (1 - r), c = Math.cos(t), z = Math.sin(t); return [cx + (dx * c + dy * z) * cx, cy + (-dx * z + dy * c) * cy]; }); }],
  wave: ['Fala', [N('l', 'Długość fali', 5, 999, 120, 1, 'px'), N('ax', 'Amplituda pozioma', 0, 300, 10, 1, 'px'), N('ay', 'Amplituda pionowa', 0, 300, 10, 1, 'px'), { key: 't', type: 'select', label: 'Typ', value: 'sin', options: [['sin', 'Sinusoida'], ['tri', 'Trójkąt'], ['sq', 'Kwadrat']] }], (s, d, v) => { const f = q => { const z = Math.sin(q); return v.t === 'sin' ? z : v.t === 'sq' ? Math.sign(z) : Math.asin(z) / (Math.PI / 2); }, k = 2 * Math.PI / v.l; remap(s, d, (x, y) => [x + f(y * k) * v.ax, y + f(x * k) * v.ay]); }],
  zigzag: ['Zygzak', [N('a', 'Wartość', -100, 100, 15), N('n', 'Grzbiety', 1, 20, 5)], (s, d, v) => { const { cx, cy, R } = polar(s.width, s.height); remap(s, d, (x, y) => { const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy); if (r >= R || !r) return [x, y]; const q = Math.sin(r / R * v.n * Math.PI * 2) * v.a / 4 * (1 - r / R), k = 1 + q / r; return [cx + dx * k, cy + dy * k]; }); }],
  noise: ['Dodaj szum', [N('a', 'Wartość', 0.1, 400, 12, 0.1, '%'), { key: 'g', type: 'select', label: 'Rozkład', value: 'u', options: [['u', 'Jednorodny'], ['g', 'Gaussowski']] }, { key: 'm', label: 'Monochromatyczny', type: 'check', value: false }], (s, d, v) => { const q = mkRnd(4242), a = v.a * 1.28, r = v.g === 'g' ? () => (q() + q() + q() + q() - 2) * 1.2 * a : () => (q() * 2 - 1) * a; for (let i = 0; i < s.data.length; i += 4) { const n = r(); d.data[i] = s.data[i] + n; d.data[i + 1] = s.data[i + 1] + (v.m ? n : r()); d.data[i + 2] = s.data[i + 2] + (v.m ? n : r()); } }],
  despeckle: ['Usuń kurz (Despeckle)', [], (s, d) => median(s, d, 1, 0)],
  dust: ['Kurz i rysy', [N('r', 'Promień', 1, 40, 2, 1, 'px'), N('t', 'Próg', 0, 255, 10)], (s, d, v) => median(s, d, v.r | 0, v.t), 1],
  median: ['Mediana', [N('r', 'Promień', 1, 40, 2, 1, 'px')], (s, d, v) => median(s, d, v.r | 0, 0), 1],
  denoise: ['Redukuj szum', [N('s', 'Siła', 0, 10, 6), N('k', 'Zachowaj detale', 0, 100, 40, 1, '%')], (s, d, v) => { if (!v.s) return; bilateral(s, d, 5, 4 + v.s * 5); const k = v.k / 100 * 0.6, w4 = s.width * 4; for (let i = bandA(s.height) * w4, e = bandB(s.height) * w4; i < e; i++) d.data[i] += (s.data[i] - d.data[i]) * k; }, 1],
  halftone: ['Kolorowy raster', [N('r', 'Maks. promień', 3, 60, 8, 1, 'px')], (s, d, v) => { const W = s.width, H = s.height, A = [[108, 0], [162, 1], [90, 2]], a = s.data, o = d.data, p = v.r * 1.6; A.forEach(([deg, c]) => { const q = deg * Math.PI / 180, cs = Math.cos(q), sn = Math.sin(q); for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { const u = x * cs + y * sn, w = -x * sn + y * cs, cu = (Math.floor(u / p) + 0.5) * p, cw = (Math.floor(w / p) + 0.5) * p, sx = clamp(Math.round(cu * cs - cw * sn), 0, W - 1), sy = clamp(Math.round(cu * sn + cw * cs), 0, H - 1), dk = 1 - a[(sy * W + sx) * 4 + c] / 255, r = Math.sqrt(dk) * p * 0.72; o[(y * W + x) * 4 + c] = 255 * clamp(Math.hypot(u - cu, w - cw) - r + 0.5, 0, 1); } }); }],
  crystal: ['Krystalizacja', [N('z', 'Rozmiar komórki', 3, 300, 10)], (s, d, v) => cells(s, d, v.z)],
  fragment: ['Podziel na fragmenty', [], (s, d) => { const W = s.width, H = s.height; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { let q = 0; for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) q += s.data[(clamp(y + b, 0, H - 1) * W + clamp(x + a, 0, W - 1)) * 4 + c]; d.data[(y * W + x) * 4 + c] = q / 4; } }],
  mosaic: ['Mozaika', [N('z', 'Rozmiar komórki', 2, 200, 10, 1, ' kw.')], (s, d, v) => { const W = s.width, H = s.height, z = v.z | 0; for (let y = 0; y < H; y += z) for (let x = 0; x < W; x += z) { let r = 0, g = 0, b = 0, a = 0, n = 0; const x1 = Math.min(W, x + z), y1 = Math.min(H, y + z); for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) { const k = (j * W + i) * 4, w = s.data[k + 3]; r += s.data[k] * w; g += s.data[k + 1] * w; b += s.data[k + 2] * w; a += w; n++; } for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) { const k = (j * W + i) * 4; if (a) { d.data[k] = r / a; d.data[k + 1] = g / a; d.data[k + 2] = b / a; } d.data[k + 3] = a / n; } } }],
  pointillize: ['Puentylizm', [N('z', 'Rozmiar komórki', 3, 300, 6)], (s, d, v) => cells(s, d, v.z, hexToRgb(App.bg))],
  clouds: ['Chmury', [], (s, d) => { const q = clouds(s.width, s.height, Math.random() * 1e9 | 0), a = hexToRgb(App.fg), b = hexToRgb(App.bg); for (let i = 0; i < q.length; i++) { const t = q[i]; d.data[i * 4] = b.r + (a.r - b.r) * t; d.data[i * 4 + 1] = b.g + (a.g - b.g) * t; d.data[i * 4 + 2] = b.b + (a.b - b.b) * t; d.data[i * 4 + 3] = 255; } }],
  diffClouds: ['Chmury różnicowe', [], (s, d) => { const q = clouds(s.width, s.height, Math.random() * 1e9 | 0), a = hexToRgb(App.fg), b = hexToRgb(App.bg); for (let i = 0; i < q.length; i++) { const t = q[i], k = i * 4; d.data[k] = Math.abs(s.data[k] - (b.r + (a.r - b.r) * t)); d.data[k + 1] = Math.abs(s.data[k + 1] - (b.g + (a.g - b.g) * t)); d.data[k + 2] = Math.abs(s.data[k + 2] - (b.b + (a.b - b.b) * t)); d.data[k + 3] = Math.max(s.data[k + 3], 255); } }],
  flare: ['Flara obiektywu', [N('x', 'Położenie X', 0, 100, 30, 1, '%'), N('y', 'Położenie Y', 0, 100, 30, 1, '%'), N('b', 'Jasność', 10, 300, 100, 1, '%')], (s, d, v) => { const W = s.width, H = s.height, c = dataToCanvas(s), g = c.getContext('2d'), R = Math.max(W, H), x = W * v.x / 100, y = H * v.y / 100, k = v.b / 100, dx = W / 2 - x, dy = H / 2 - y; g.globalCompositeOperation = 'lighter'; const sp = (px, py, r, col, a, ring) => { const l = g.createRadialGradient(px, py, 0, px, py, r); if (ring) { l.addColorStop(0, `rgba(${col},0)`); l.addColorStop(0.8, `rgba(${col},${Math.min(1, a * k)})`); l.addColorStop(1, `rgba(${col},0)`); } else { l.addColorStop(0, `rgba(${col},${Math.min(1, a * k)})`); l.addColorStop(0.3, `rgba(${col},${Math.min(1, a * k) * 0.35})`); l.addColorStop(1, `rgba(${col},0)`); } g.fillStyle = l; g.fillRect(px - r, py - r, r * 2, r * 2); }; sp(x, y, R * 0.35 * Math.sqrt(k), '255,220,160', 0.9); sp(x, y, R * 0.06, '255,255,255', 1); sp(x, y, R * 0.16, '255,120,60', 0.3, 1); [[0.5, 0.03, '120,255,180'], [0.8, 0.02, '255,200,90'], [1.25, 0.05, '110,140,255'], [1.6, 0.1, '255,110,90'], [2, 0.06, '120,220,255']].forEach(([t, r, col]) => sp(x + dx * t, y + dy * t, R * r, col, 0.22, r > 0.04)); const o = getData(c).data; for (let i = 0; i < o.length; i += 4) { d.data[i] = o[i]; d.data[i + 1] = o[i + 1]; d.data[i + 2] = o[i + 2]; } }],
  sharpen: ['Wyostrz', [], (s, d) => convolve(s, d, [0, -1, 0, -1, 8, -1, 0, -1, 0], 3, 4, 0)],
  sharpenMore: ['Wyostrz mocniej', [], (s, d) => convolve(s, d, [0, -1, 0, -1, 5, -1, 0, -1, 0], 3, 1, 0)],
  unsharp: ['Maska wyostrzająca', [N('a', 'Wartość', 1, 500, 100, 1, '%'), N('r', 'Promień', 0.1, 250, 1.5, 0.1, 'px'), N('t', 'Próg', 0, 255, 0)], (s, d, v, c) => { const b = blurCanvasData(s, v.r, c.cache).data, a = v.a / 100; for (let i = 0; i < b.length; i += 4) for (let k = 0; k < 3; k++) { const q = s.data[i + k] - b[i + k]; d.data[i + k] = Math.abs(q) >= v.t ? s.data[i + k] + q * a : s.data[i + k]; } }],
  smartSharpen: ['Inteligentne wyostrzanie', [N('a', 'Wartość', 1, 500, 150, 1, '%'), N('r', 'Promień', 0.1, 64, 1.2, 0.1, 'px'), N('n', 'Redukcja szumu', 0, 100, 10, 1, '%')], (s, d, v, c) => { const b = blurCanvasData(s, v.r, c.cache).data, a = v.a / 100, n = v.n / 100 * 20; for (let i = 0; i < b.length; i += 4) { const q = lum3(s.data[i] - b[i], s.data[i + 1] - b[i + 1], s.data[i + 2] - b[i + 2]), w = Math.sign(q) * Math.max(0, Math.abs(q) - n) * a; for (let k = 0; k < 3; k++) d.data[i + k] = s.data[i + k] + clamp(w, -90, 90); } }],
  diffuse: ['Dyfuzja', [N('r', 'Promień', 1, 20, 2, 1, 'px')], (s, d, v) => { const q = mkRnd(7), W = s.width, H = s.height; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { const i = (clamp(Math.round(y + (q() * 2 - 1) * v.r), 0, H - 1) * W + clamp(Math.round(x + (q() * 2 - 1) * v.r), 0, W - 1)) * 4, o = (y * W + x) * 4; for (let c = 0; c < 4; c++) d.data[o + c] = s.data[i + c]; } }],
  emboss: ['Płaskorzeźba', [N('a', 'Kąt', -180, 180, 135, 1, '°'), N('hh', 'Wysokość', 1, 30, 3, 1, 'px'), N('k', 'Wartość', 1, 500, 100, 1, '%')], (s, d, v) => { const W = s.width, H = s.height, a = v.a * Math.PI / 180, dx = Math.round(Math.cos(a) * v.hh / 2), dy = Math.round(-Math.sin(a) * v.hh / 2); for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { const p = (clamp(y + dy, 0, H - 1) * W + clamp(x + dx, 0, W - 1)) * 4, q = (clamp(y - dy, 0, H - 1) * W + clamp(x - dx, 0, W - 1)) * 4, o = (y * W + x) * 4; for (let c = 0; c < 3; c++) d.data[o + c] = 128 + (s.data[q + c] - s.data[p + c]) * v.k / 100; } }],
  findEdges: ['Znajdź krawędzie', [], (s, d) => edgesOf(s, d, true)], glowEdges: ['Świecące krawędzie', [], (s, d) => edgesOf(s, d, false)],
  oil: ['Farba olejna', [N('r', 'Stylizacja', 1, 10, 4)], (s, d, v) => { const W = s.width, H = s.height, r = v.r | 0, a = s.data; for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { let best = 1e12, R = 0, G = 0, B = 0; for (let q = 0; q < 4; q++) { const sx = q & 1 ? 0 : -r, sy = q >> 1 ? 0 : -r; let mr = 0, mg = 0, mb = 0, l2 = 0, l1 = 0, n = 0; for (let j = 0; j <= r; j++) { const yy = clamp(y + sy + j, 0, H - 1) * W; for (let i = 0; i <= r; i++) { const k = (yy + clamp(x + sx + i, 0, W - 1)) * 4, l = lum3(a[k], a[k + 1], a[k + 2]); mr += a[k]; mg += a[k + 1]; mb += a[k + 2]; l1 += l; l2 += l * l; n++; } } const vr = l2 / n - (l1 / n) ** 2; if (vr < best) { best = vr; R = mr / n; G = mg / n; B = mb / n; } } const o = (y * W + x) * 4; d.data[o] = R; d.data[o + 1] = G; d.data[o + 2] = B; } }, 1],
  solarize: ['Solaryzacja', [], (s, d) => applyLUT(s, d, mkLUT(i => (i < 128 ? i : 255 - i) * 2))],
  wind: ['Wiatr', [N('l', 'Długość', 2, 100, 25, 1, 'px'), { key: 'dr', type: 'select', label: 'Kierunek', value: 'l', options: [['l', 'Z prawej'], ['r', 'Z lewej']] }], (s, d, v) => { const W = s.width, H = s.height, q = mkRnd(5), dir = v.dr === 'l' ? 1 : -1; for (let y = 0; y < H; y++) { const len = Math.max(1, v.l * q()) | 0; for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; let m = 0; for (let k = 1; k <= len; k += Math.max(1, len >> 3)) { const xx = x + k * dir; if (xx < 0 || xx >= W) break; const i = (y * W + xx) * 4, w = 1 - k / len, l = lum3(s.data[i] - s.data[o], s.data[i + 1] - s.data[o + 1], s.data[i + 2] - s.data[o + 2]) * w; if (l > m) { m = l; for (let c = 0; c < 3; c++) d.data[o + c] = s.data[o + c] + (s.data[i + c] - s.data[o + c]) * w; } } } } }],
  highpass: ['Górnoprzepustowy', [N('r', 'Promień', 0.1, 250, 10, 0.1, 'px')], (s, d, v, c) => { const b = blurCanvasData(s, v.r, c.cache).data; for (let i = 0; i < b.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = s.data[i + k] - b[i + k] + 128; }],
  maximum: ['Maksimum', [N('r', 'Promień', 1, 200, 1, 1, 'px')], (s, d, v) => minmax(s, d, v.r | 0, true)], minimum: ['Minimum', [N('r', 'Promień', 1, 200, 1, 1, 'px')], (s, d, v) => minmax(s, d, v.r | 0, false)],
  offset: ['Przesunięcie', [N('x', 'Poziomo', -4000, 4000, 100, 1, 'px'), N('y', 'Pionowo', -4000, 4000, 100, 1, 'px'), { key: 'wr', type: 'check', label: 'Zawijaj', value: true }], (s, d, v) => { const W = s.width, H = s.height, a = new Uint32Array(s.data.buffer), b = new Uint32Array(d.data.buffer); for (let y = bandA(H), yE = bandB(H); y < yE; y++) for (let x = 0; x < W; x++) { let u = x - v.x, w = y - v.y; if (v.wr) { u = ((u % W) + W) % W; w = ((w % H) + H) % H; } b[y * W + x] = u < 0 || w < 0 || u >= W || w >= H ? 0 : a[w * W + u]; } }],
  sepia: ['Sepia', [N('k', 'Siła', 0, 100, 100, 1, '%')], (s, d, v) => { const k = v.k / 100; eachPx(s, d, (r, g, b) => { PX[0] = r + (0.393 * r + 0.769 * g + 0.189 * b - r) * k; PX[1] = g + (0.349 * r + 0.686 * g + 0.168 * b - g) * k; PX[2] = b + (0.272 * r + 0.534 * g + 0.131 * b - b) * k; }); }],
};
function runFilter(id) {
  const [title, params, process, heavy] = FILTERS[id];
  if (!params.length) { if (id !== 'average' && useJobs(1e6)) pixelJob(title, ['filter', id], {}); else pixelProcess(title, (s, d, c) => process(s, d, {}, c)); App.lastFilter = { title, run: () => runFilter(id) }; }
  else adjustmentDialog({ title, params, process, job: ['filter', id], heavy: heavy || (App.cur && App.cur.width * App.cur.height > 3e6) });
}
function customFilter() {
  const T = editTarget(); if (!T) return;
  const ins = Array.from({ length: 25 }, (_, i) => h('input', { type: 'number', value: i === 12 ? 5 : [7, 11, 13, 17].includes(i) ? -1 : 0 })), sc = h('input', { type: 'number', value: 1 }), of = h('input', { type: 'number', value: 0 });
  openModal({ title: 'Własny filtr', width: 400, content: h('div', { class: 'form' }, h('div', { class: 'matrix' }, ins), h('div', { class: 'row' }, field('Skala', sc), field('Przesunięcie', of))), buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => { const k = ins.map(i => +i.value || 0), v = { k, n: 5, div: +sc.value || 1, bias: +of.value || 0 }, run = () => (useJobs(1e6) ? pixelJob('Własny filtr', ['conv', 'conv'], v) : pixelProcess('Własny filtr', (s, d) => convolve(s, d, v.k, v.n, v.div, v.bias))); run(); App.lastFilter = { title: 'Własny filtr', run }; } }] });
}
function fadeDialog() {
  const d = App.cur, f = d && d.fade;
  if (!f || (f.T.L ? !layerById(d, f.T.L.id) || layerById(d, f.T.L.id)[f.T.kind === 'mask' ? 'mask' : 'canvas'] !== f.after : d.quick !== f.after)) { toast('Osłabić można tylko ostatnią operację na pikselach', 'warn'); return; }
  const mode = blendOptions(h('select')); let o = 100;
  const make = () => { if (mode.value === 'source-over') return lerpCanvas(f.before, f.after, null, o / 100); const c = cloneCanvas(f.before); blendDraw(c.getContext('2d'), f.after, mode.value, o / 100, { x: 0, y: 0, w: c.width, h: c.height }); return c; };
  const prev = () => { d.live = { kind: f.T.kind, layerId: f.T.L && f.T.L.id, canvas: make(), mode: 'replace' }; markDirty(d); };
  mode.addEventListener('change', prev);
  openModal({ title: 'Osłab: ' + f.name, width: 360, className: 'side-modal', content: h('div', { class: 'form' }, slider({ label: 'Krycie', min: 0, max: 100, value: 100, unit: '%', onInput: v => { o = v; prev(); } }), field('Tryb', mode)), buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }], onClose: ok => { d.live = null; if (ok) commitTarget(f.T, 'Osłabienie: ' + f.name, make()); else markDirty(d); } });
}

/* ===== Skraplanie ===== */
function liquifyApply(S, O, { DX, DY, W, H, k }) {
  const DW = S.width, DH = S.height;
  const lerp = (A, u, v) => { const x0 = clamp(u | 0, 0, W - 1), y0 = clamp(v | 0, 0, H - 1), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), a = clamp(u - x0, 0, 1), b = clamp(v - y0, 0, 1); return (A[y0 * W + x0] * (1 - a) + A[y0 * W + x1] * a) * (1 - b) + (A[y1 * W + x0] * (1 - a) + A[y1 * W + x1] * a) * b; };
  for (let y = bandA(DH), yE = bandB(DH); y < yE; y++) for (let x = 0; x < DW; x++) sampleBilinear(S.data, DW, DH, x + lerp(DX, x * k, y * k) / k, y + lerp(DY, x * k, y * k) / k, O.data, (y * DW + x) * 4, true);
}
function openLiquify() {
  const T = editTarget(); if (!T) return;
  commitTool();
  const d = T.d, k = Math.min(1, 1000 / Math.max(d.width, d.height)), W = Math.max(1, Math.round(d.width * k)), H = Math.max(1, Math.round(d.height * k));
  const sm = newCanvas(W, H); { const g = sm.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(T.canvas, 0, 0, W, H); }
  const src = getData(sm), out = new ImageData(new Uint8ClampedArray(src.data), W, H), prev = newCanvas(W, H), ov = newCanvas(W, H); prev.className = 'cr-preview'; ov.className = 'cr-preview lq-ov'; putData(prev, src);
  const DX = new Float32Array(W * H), DY = new Float32Array(W * H), F = new Float32Array(W * H);
  let mode = 'push', size = 120, power = 50, last = null, cur = null, hold = 0;
  const redraw = (x0, y0, x1, y1) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1)); if (x1 <= x0 || y1 <= y0) return; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; out.data[i * 4 + 3] = 0; sampleBilinear(src.data, W, H, x + DX[i], y + DY[i], out.data, i * 4, true); if (F[i]) { const q = i * 4; out.data[q] += (255 - out.data[q]) * F[i] * 0.5; } } prev.getContext('2d').putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0); };
  const stamp = (p, dx, dy) => {
    const r = size / 2, x0 = Math.max(0, Math.floor(p.x - r)), x1 = Math.min(W, Math.ceil(p.x + r)), y0 = Math.max(0, Math.floor(p.y - r)), y1 = Math.min(H, Math.ceil(p.y + r)), pw = power / 100, nx = [], ny = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W + x, ux = x - p.x, uy = y - p.y, q = 1 - (ux * ux + uy * uy) / (r * r); if (q <= 0) { nx.push(DX[i]); ny.push(DY[i]); continue; }
      const w = q * q * pw * (1 - F[i]);
      if (mode === 'freeze' || mode === 'thaw') { F[i] = clamp(F[i] + (mode === 'freeze' ? 1 : -1) * q * pw, 0, 1); nx.push(DX[i]); ny.push(DY[i]); continue; }
      if (mode === 'undo') { nx.push(DX[i] * (1 - w * 0.3)); ny.push(DY[i] * (1 - w * 0.3)); continue; }
      let sx, sy; if (mode === 'push') { sx = -dx * w; sy = -dy * w; } else if (mode === 'pinch') { sx = ux * w * 0.08; sy = uy * w * 0.08; } else if (mode === 'bloat') { sx = -ux * w * 0.08; sy = -uy * w * 0.08; } else { const s = mode === 'twirl' ? 0.1 : -0.1; sx = uy * w * s; sy = -ux * w * s; }
      const a = clamp(Math.round(x + sx), 0, W - 1), b = clamp(Math.round(y + sy), 0, H - 1), j = b * W + a; nx.push(DX[j] + sx); ny.push(DY[j] + sy);
    }
    let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; DX[i] = nx[n]; DY[i] = ny[n++]; }
    redraw(x0, y0, x1, y1);
  };
  const pt = e => { const r = prev.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H); return { x: (e.clientX - r.left - (r.width - W * s) / 2) / s, y: (e.clientY - r.top - (r.height - H * s) / 2) / s }; };
  const ring = () => { const g = ov.getContext('2d'); g.clearRect(0, 0, W, H); if (!cur) return; g.strokeStyle = '#000'; g.lineWidth = 2.5; g.beginPath(); g.arc(cur.x, cur.y, size / 2, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); };
  ov.addEventListener('pointerdown', e => { ov.setPointerCapture(e.pointerId); last = pt(e); if (mode !== 'push') { stamp(last, 0, 0); hold = setInterval(() => last && stamp(last, 0, 0), 40); } });
  ov.addEventListener('pointermove', e => { cur = pt(e); if (last) { if (mode === 'push') { const dx = cur.x - last.x, dy = cur.y - last.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (size / 8))); for (let i = 1; i <= n; i++) stamp({ x: last.x + dx * i / n, y: last.y + dy * i / n }, dx / n, dy / n); } last = cur; } ring(); });
  const stop = () => { last = null; clearInterval(hold); }; ov.addEventListener('pointerup', stop); ov.addEventListener('pointercancel', stop); ov.addEventListener('pointerleave', () => { cur = null; ring(); });
  const tools = h('div', { class: 'seg vertical' });
  [['push', 'Wypaczenie do przodu'], ['undo', 'Rekonstrukcja'], ['twirl', 'Wir w prawo'], ['twirl2', 'Wir w lewo'], ['pinch', 'Ściągnięcie'], ['bloat', 'Wydęcie'], ['freeze', 'Zablokuj maską'], ['thaw', 'Odblokuj maskę']].forEach(([m, l]) => { const b = h('button', { class: m === mode ? 'on' : '', onclick: () => { mode = m; $$('button', tools).forEach(x => x.classList.toggle('on', x === b)); } }, l); tools.append(b); });
  openModal({
    title: 'Skraplanie', className: 'modal-cr', content: h('div', { class: 'cr-wrap' }, h('div', { class: 'cr-left lq' }, prev, ov), h('div', { class: 'cr-right' }, tools, slider({ label: 'Rozmiar pędzla', min: 5, max: 600, value: size, onInput: v => { size = v; } }), slider({ label: 'Nacisk', min: 1, max: 100, value: power, onInput: v => { power = v; } }), h('button', { class: 'btn small', onclick: () => { DX.fill(0); DY.fill(0); F.fill(0); redraw(0, 0, W, H); } }, 'Przywróć wszystko'))),
    buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }],
    onClose: async ok => {
      stop(); if (!ok || !DX.some(v => v) && !DY.some(v => v)) return;
      busy(true, 'Skraplanie…'); await nextFrame();
      try {
        const O = await jobPixels(T, ['liquify', 'liquify'], { DX, DY, W, H, k });
        commitTarget(T, 'Skraplanie', dataToCanvas(O));
      } finally { busy(false); }
    },
  });
}

/* ===== Korekcja zdjęcia ===== */
const CR_PARAMS = [
  ['Balans bieli', [['temp', 'Temperatura', -100, 100], ['tint', 'Odcień', -100, 100]]],
  ['Ton', [['exp', 'Ekspozycja', -5, 5, 0.05], ['con', 'Kontrast', -100, 100], ['hi', 'Światła', -100, 100], ['sh', 'Cienie', -100, 100], ['wh', 'Biele', -100, 100], ['bl', 'Czernie', -100, 100]]],
  ['Obecność', [['tex', 'Tekstura', -100, 100], ['cla', 'Przejrzystość', -100, 100], ['dehaze', 'Usuwanie zamglenia', -100, 100], ['vib', 'Jaskrawość', -100, 100], ['sat', 'Nasycenie', -100, 100]]],
  ['Szczegóły', [['shp', 'Wyostrzanie', 0, 150], ['nr', 'Redukcja szumu', 0, 100]]],
  ['Efekty', [['vig', 'Winieta', -100, 100], ['grain', 'Ziarno', 0, 100]]],
];
function crDefaults() { const o = {}; CR_PARAMS.forEach(([, ps]) => ps.forEach(p => { o[p[0]] = 0; })); return o; }
function crIsNeutral(P) { return Object.values(P).every(v => v === 0); }

/* blurBig – duży promień (przejrzystość), blurMid – tekstura, blurSmall – wyostrzanie/szum */
function crProcess(src, dst, P, blurBig, blurMid, blurSmall) {
  const W = src.width, H = src.height, s = src.data, o = dst.data;
  const bb = blurBig && blurBig.data, bm = blurMid && blurMid.data, bs = blurSmall && blurSmall.data;
  const expM = Math.pow(2, P.exp);
  const tR = 1 + P.temp * 0.0025, tB = 1 - P.temp * 0.0025, tG = 1 - P.tint * 0.002;
  const conK = P.con >= 0 ? 1 + P.con / 100 : 1 + P.con / 150;
  const wp = 1 - P.wh * 0.0025, bp = -P.bl * 0.0015;
  const hiK = P.hi / 100, shK = P.sh / 100;
  const claK = P.cla / 100 * 1.4, texK = P.tex / 100 * 1.2;
  const dh = P.dehaze / 100;
  const vibK = P.vib / 100, satK = P.sat / 100;
  const shpK = P.shp / 100 * 1.4, nrK = P.nr / 100 * 0.85;
  const vigK = P.vig / 100, grainK = P.grain / 100 * 0.18;
  const cx = W / 2, cy = H / 2, maxD = Math.hypot(cx, cy);
  let seed = 98765;
  const yA = bandA(H), yE = bandB(H);
  if (grainK) for (let i = yA * W; i > 0; i--) seed = (seed * 1103515245 + 12345) & 0x7fffffff; // to samo ziarno niezależnie od podziału na wątki
  for (let y = yA; y < yE; y++) {
    const dy = (y - cy) / maxD;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let r = s[i] / 255, g = s[i + 1] / 255, b = s[i + 2] / 255;
      // redukcja szumu (mieszanie z rozmyciem)
      if (nrK && bs) { r += (bs[i] / 255 - r) * nrK; g += (bs[i + 1] / 255 - g) * nrK; b += (bs[i + 2] / 255 - b) * nrK; }
      // balans bieli
      r *= tR; g *= tG; b *= tB;
      // ekspozycja
      r *= expM; g *= expM; b *= expM;
      // biele / czernie
      if (wp !== 1 || bp !== 0) { const k = 1 / (wp - bp); r = (r - bp) * k; g = (g - bp) * k; b = (b - bp) * k; }
      // kontrast
      if (conK !== 1) { r = (r - 0.5) * conK + 0.5; g = (g - 0.5) * conK + 0.5; b = (b - 0.5) * conK + 0.5; }
      // światła / cienie
      let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (hiK || shK) {
        const L = clamp(lum, 0, 1);
        let nl = L;
        if (hiK) { const w = L < 0.5 ? 0 : (L - 0.5) * 2; nl += hiK * 0.45 * w * w * (hiK > 0 ? 1 - L + 0.15 : L); }
        if (shK) { const w = L > 0.5 ? 0 : (0.5 - L) * 2; nl += shK * 0.45 * w * w * (shK > 0 ? 1 - L : L + 0.15); }
        if (lum > 0.0001) { const k = nl / lum; r *= k; g *= k; b *= k; } else { r += nl; g += nl; b += nl; }
        lum = nl;
      }
      // przejrzystość / tekstura (lokalny kontrast)
      if ((claK && bb) || (texK && bm)) {
        const l0 = (0.2126 * s[i] + 0.7152 * s[i + 1] + 0.0722 * s[i + 2]) / 255;
        let det = 0;
        if (claK && bb) { const lb = (0.2126 * bb[i] + 0.7152 * bb[i + 1] + 0.0722 * bb[i + 2]) / 255; const mid = 1 - Math.abs(clamp(lum, 0, 1) - 0.5) * 1.6; det += (l0 - lb) * claK * Math.max(0.1, mid); }
        if (texK && bm) { const lm = (0.2126 * bm[i] + 0.7152 * bm[i + 1] + 0.0722 * bm[i + 2]) / 255; det += (l0 - lm) * texK; }
        r += det; g += det; b += det;
      }
      // usuwanie zamglenia
      if (dh) {
        if (dh > 0) { const hz = dh * 0.22; const k = 1 / (1 - hz); r = (r - hz) * k + hz * 0.3; g = (g - hz) * k + hz * 0.3; b = (b - hz) * k + hz * 0.3; }
        else { const hz = -dh * 0.35; r = r * (1 - hz) + hz * 0.82; g = g * (1 - hz) + hz * 0.84; b = b * (1 - hz) + hz * 0.86; }
      }
      // jaskrawość / nasycenie
      if (vibK || satK || dh > 0) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const sat = clamp(mx - mn, 0, 1);
        let k = 1 + satK + (dh > 0 ? dh * 0.25 : 0);
        if (vibK) k += vibK * (vibK > 0 ? (1 - sat) * (1 - sat) * 1.3 : 1);
        k = Math.max(0, k);
        r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k;
      }
      // wyostrzanie
      if (shpK && bs) {
        r += (s[i] - bs[i]) / 255 * shpK; g += (s[i + 1] - bs[i + 1]) / 255 * shpK; b += (s[i + 2] - bs[i + 2]) / 255 * shpK;
      }
      // winieta
      if (vigK) {
        const dx = (x - cx) / maxD, dd = Math.sqrt(dx * dx + dy * dy);
        const t = clamp((dd - 0.35) / 0.65, 0, 1), f = t * t * (3 - 2 * t);
        if (vigK < 0) { const k = 1 + vigK * f; r *= k; g *= k; b *= k; }
        else { const k = vigK * f; r += (1 - r) * k; g += (1 - g) * k; b += (1 - b) * k; }
      }
      // ziarno
      if (grainK) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const n = (seed / 0x7fffffff - 0.5) * grainK; r += n; g += n; b += n; }
      o[i] = r * 255; o[i + 1] = g * 255; o[i + 2] = b * 255; o[i + 3] = s[i + 3];
    }
  }
}
function crBlurs(srcCanvas, scale, P) {
  const W = srcCanvas.width, H = srcCanvas.height;
  const blur = (r, key) => {
    const t = newCanvas(W, H), g = t.getContext('2d');
    g.filter = `blur(${Math.max(0.3, r)}px)`; g.drawImage(srcCanvas, 0, 0);
    return g.getImageData(0, 0, W, H);
  };
  const full = Math.max(W, H) / scale;
  return {
    big: P.cla ? blur(Math.max(3, full * 0.012) * scale, 'b') : null,
    mid: P.tex ? blur(Math.max(1.5, full * 0.0025) * scale, 'm') : null,
    small: (P.shp || P.nr) ? blur(Math.max(0.5, 1.1 * scale), 's') : null,
  };
}
function drawHistogram(c, img) {
  const g = c.getContext('2d'), W = c.width, H = c.height, a = img.data;
  const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
  for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 8) continue; hr[a[i]]++; hg[a[i + 1]]++; hb[a[i + 2]]++; }
  let mx = 1;
  for (let i = 2; i < 254; i++) mx = Math.max(mx, hr[i], hg[i], hb[i]);
  g.clearRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  [[hr, 'rgba(255,60,60,.75)'], [hg, 'rgba(60,220,60,.75)'], [hb, 'rgba(70,110,255,.85)']].forEach(([hh, col]) => {
    g.beginPath(); g.moveTo(0, H);
    for (let i = 0; i < 256; i++) g.lineTo(i / 255 * W, H - Math.min(1, hh[i] / mx) * H);
    g.lineTo(W, H); g.closePath(); g.fillStyle = col; g.fill();
  });
  g.globalCompositeOperation = 'source-over';
}

function openPhotoCorrection() {
  const d = App.cur;
  const T = editTarget();
  if (!T) return;
  commitTool();
  const P = crDefaults();
  const maxPrev = 1100;
  const scale = Math.min(1, maxPrev / Math.max(d.width, d.height));
  const pw = Math.max(1, Math.round(d.width * scale)), ph = Math.max(1, Math.round(d.height * scale));
  const small = newCanvas(pw, ph);
  { const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(T.canvas, 0, 0, pw, ph); }
  const smallData = getData(small);
  const prev = newCanvas(pw, ph);
  prev.className = 'cr-preview';
  const outData = new ImageData(pw, ph);
  const hist = newCanvas(256, 90); hist.className = 'cr-hist';
  let showBefore = false, pending = false, blurKey = '', blurs = { big: null, mid: null, small: null };
  const render = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (showBefore || crIsNeutral(P)) { putData(prev, smallData); drawHistogram(hist, smallData); return; }
      const key = [!!P.cla, !!P.tex, !!(P.shp || P.nr)].join();
      if (key !== blurKey) { blurs = crBlurs(small, scale, P); blurKey = key; }
      crProcess(smallData, outData, P, blurs.big, blurs.mid, blurs.small);
      putData(prev, outData);
      drawHistogram(hist, outData);
    });
  };
  const sliders = {};
  const groups = CR_PARAMS.map(([gname, ps]) => h('div', { class: 'cr-group' }, h('div', { class: 'cr-group-title' }, gname),
    ps.map(([k, label, mn, mx, step]) => {
      const s = slider({ label, min: mn, max: mx, step: step || 1, value: 0, className: 'cr-slider cr-' + k, onInput: v => { P[k] = v; render(); } });
      sliders[k] = s;
      return s;
    })));
  const beforeBtn = h('button', { class: 'btn small', title: 'Przytrzymaj, aby zobaczyć oryginał' }, 'Przed / Po');
  beforeBtn.addEventListener('pointerdown', () => { showBefore = true; render(); });
  ['pointerup', 'pointerleave'].forEach(ev => beforeBtn.addEventListener(ev, () => { if (showBefore) { showBefore = false; render(); } }));
  const resetAll = () => { Object.keys(P).forEach(k => { P[k] = 0; sliders[k].set(0); }); render(); };
  const auto = () => {
    const a = smallData.data; let sum = 0, n = 0; const hst = new Uint32Array(256);
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 8) continue; const l = (0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]) | 0; sum += l; n++; hst[l]++; }
    if (!n) return;
    const mean = sum / n / 255;
    P.exp = clamp(Math.round(Math.log2(0.46 / Math.max(0.02, mean)) * 20) / 20, -2, 2);
    let acc = 0, lo = 0, hi = 255;
    while (lo < 255 && (acc += hst[lo]) < n * 0.003) lo++;
    acc = 0; while (hi > 0 && (acc += hst[hi]) < n * 0.003) hi--;
    P.bl = -clamp(Math.round(lo / 255 * 300), 0, 60);
    P.wh = clamp(Math.round((255 - hi) / 255 * 300), 0, 60);
    P.vib = 15; P.cla = 8;
    Object.keys(sliders).forEach(k => sliders[k].set(P[k]));
    render();
  };
  const content = h('div', { class: 'cr-wrap' },
    h('div', { class: 'cr-left' }, prev),
    h('div', { class: 'cr-right' }, hist,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: auto }, 'Auto'), beforeBtn, h('button', { class: 'btn small', onclick: resetAll }, 'Resetuj wszystko')),
      h('div', { class: 'cr-groups' }, groups)));
  openModal({
    title: 'Korekcja zdjęcia', className: 'modal-cr',
    content,
    buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }],
    onClose: async ok => {
      if (!ok || crIsNeutral(P)) return;
      busy(true, 'Korekcja zdjęcia: przetwarzanie pełnej rozdzielczości…');
      await nextFrame();
      try {
        const bl = crBlurs(T.canvas, 1, P), sh = i => i && Pool.ok ? Pool.share(i) : i;
        const out = await jobPixels(T, ['cr', 'cr'], { P: Object.assign({}, P), big: sh(bl.big), mid: sh(bl.mid), small: sh(bl.small) });
        commitTarget(T, 'Korekcja zdjęcia', dataToCanvas(out)); App.lastFilter = { title: 'Korekcja zdjęcia', run: openPhotoCorrection };
      } finally { busy(false); }
    },
  });
  render();
}

