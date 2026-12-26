'use strict';
/* ===== Dopasowania: wspólne definicje dla poleceń Obraz > Dopasowania i warstw dopasowania ===== */

function applyLUT(src, dst, lr, lg = lr, lb = lr) {
  const s = src.data, o = dst.data;
  for (let i = 0; i < s.length; i += 4) { o[i] = lr[s[i]]; o[i + 1] = lg[s[i + 1]]; o[i + 2] = lb[s[i + 2]]; o[i + 3] = s[i + 3]; }
}
function eachPx(src, dst, fn) { // fn(r,g,b) -> zapisuje do PX
  const s = src.data, o = dst.data;
  for (let i = 0; i < s.length; i += 4) { fn(s[i], s[i + 1], s[i + 2]); o[i] = PX[0]; o[i + 1] = PX[1]; o[i + 2] = PX[2]; o[i + 3] = s[i + 3]; }
}
const PX = [0, 0, 0];
const mkLUT = f => { const l = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) l[i] = f(i); return l; };
/* Krzywa monotoniczna (Fritsch–Carlson) przez punkty [[x,y]...] */
function curveLUT(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0]), n = p.length;
  if (n < 2) return mkLUT(i => i);
  const dd = [], m = []; for (let i = 0; i < n - 1; i++) dd.push((p[i + 1][1] - p[i][1]) / Math.max(1, p[i + 1][0] - p[i][0]));
  m[0] = dd[0]; m[n - 1] = dd[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dd[i - 1] * dd[i] <= 0 ? 0 : 3 * 2 / (3 / dd[i - 1] + 3 / dd[i]);
  return mkLUT(x => {
    if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let k = 0; while (x > p[k + 1][0]) k++;
    const w = p[k + 1][0] - p[k][0], t = (x - p[k][0]) / w, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[k][1] + (t3 - 2 * t2 + t) * w * m[k] + (-2 * t3 + 3 * t2) * p[k + 1][1] + (t3 - t2) * w * m[k + 1];
  });
}
const chain = (a, b) => mkLUT(i => b[a[i]]);
const levLUT = v => { const [ib, g, iw, ob, ow] = v; return mkLUT(i => ob + Math.pow(clamp((i - ib) / Math.max(1, iw - ib), 0, 1), 1 / g) * (ow - ob)); };
const N = (key, label, min, max, value = 0, step = 1, unit = '') => ({ key, label, min, max, value, step, unit });
const HUES = [['r', 'Czerwienie', 0], ['y', 'Żółcie', 60], ['g', 'Zielenie', 120], ['c', 'Cyjany', 180], ['b', 'Niebieskie', 240], ['m', 'Karmazyny', 300]];
const RGBSEL = [['rgb', 'RGB'], ['r', 'Czerwony'], ['g', 'Zielony'], ['b', 'Niebieski']];

/* per:'pole' = wartość zapisywana osobno dla każdej opcji wskazanej listy (klucz@opcja) */
const ADJ = {
  brightnessContrast: { name: 'Jasność/Kontrast', icon: 'sun', params: [N('b', 'Jasność', -150, 150), N('c', 'Kontrast', -100, 100)],
    process(s, d, v) { const c = v.c * 1.275, f = (259 * (c + 255)) / (255 * (259 - c)); applyLUT(s, d, mkLUT(i => f * (i - 128) + 128 + v.b * 0.8)); } },
  levels: { name: 'Poziomy', icon: 'levels', params: [{ key: 'ch', type: 'select', label: 'Kanał', value: 'rgb', options: RGBSEL }, { key: 'v', type: 'levels', per: 'ch', value: [0, 1, 255, 0, 255] }],
    process(s, d, v) { const m = levLUT(pv(v, 'v', 'rgb', [0, 1, 255, 0, 255])), f = c => v['v@' + c] ? chain(levLUT(v['v@' + c]), m) : m; applyLUT(s, d, f('r'), f('g'), f('b')); } },
  curves: { name: 'Krzywe', icon: 'curve', params: [{ key: 'ch', type: 'select', label: 'Kanał', value: 'rgb', options: RGBSEL }, { key: 'v', type: 'curve', per: 'ch', value: [[0, 0], [255, 255]] }],
    process(s, d, v) { const m = curveLUT(pv(v, 'v', 'rgb', [[0, 0], [255, 255]])), f = c => v['v@' + c] ? chain(curveLUT(v['v@' + c]), m) : m; applyLUT(s, d, f('r'), f('g'), f('b')); } },
  exposure: { name: 'Ekspozycja', icon: 'exposure', params: [N('e', 'Ekspozycja', -8, 8, 0, 0.05), N('o', 'Przesunięcie', -0.5, 0.5, 0, 0.005), N('g', 'Korekta gamma', 0.1, 4, 1, 0.01)],
    process(s, d, v) { const k = Math.pow(2, v.e); applyLUT(s, d, mkLUT(i => 255 * Math.pow(clamp(Math.pow(Math.max(0, Math.pow(i / 255, 2.2) * k + v.o), 1 / 2.2), 0, 1), 1 / v.g))); } },
  vibrance: { name: 'Jaskrawość', icon: 'vibrance', params: [N('v', 'Jaskrawość', -100, 100), N('s', 'Nasycenie', -100, 100)],
    process(src, dst, v) { eachPx(src, dst, (r, g, b) => { const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255, l = 0.299 * r + 0.587 * g + 0.114 * b, k = Math.max(0, 1 + v.s / 100 + (v.v / 100) * (v.v > 0 ? (1 - sat) * 1.5 : 0.8)); PX[0] = l + (r - l) * k; PX[1] = l + (g - l) * k; PX[2] = l + (b - l) * k; }); } },
  hueSaturation: { name: 'Barwa/Nasycenie', icon: 'hue', params: [{ key: 'rng', type: 'select', label: 'Zakres', value: 'all', options: [['all', 'Wszystkie'], ...HUES] }, { ...N('h', 'Barwa', -180, 180, 0, 1, '°'), per: 'rng' }, { ...N('s', 'Nasycenie', -100, 100), per: 'rng' }, { ...N('l', 'Jasność', -100, 100), per: 'rng' }, { key: 'col', label: 'Koloruj', type: 'check', value: false }],
    process(src, dst, v) {
      const M = [pv(v, 'h', 'all', 0), pv(v, 's', 'all', 0), pv(v, 'l', 'all', 0)], rg = HUES.map(([k, , a]) => [a, v['h@' + k] || 0, v['s@' + k] || 0, v['l@' + k] || 0]).filter(x => x[1] || x[2] || x[3]);
      eachPx(src, dst, (r, g, b) => {
        let [hh, ss, ll] = rgbToHsl(r, g, b), dh = M[0], ds = M[1], dl = M[2];
        if (v.col) { hh = ((M[0] + 360) % 360) / 360; ss = clamp(0.5 + M[1] / 200, 0, 1); }
        else {
          if (rg.length && ss > 0) for (const q of rg) { let a = Math.abs(hh * 360 - q[0]); if (a > 180) a = 360 - a; const w = clamp((60 - a) / 30, 0, 1); dh += q[1] * w; ds += q[2] * w; dl += q[3] * w * ss; }
          hh = (hh + dh / 360 + 2) % 1; ds = clamp(ds / 100, -1, 1); ss = ds > 0 ? Math.min(1, ss / Math.max(0.01, 1 - ds * 0.95)) : ss * (1 + ds);
        }
        dl = clamp(dl / 100, -1, 1); ll = dl > 0 ? ll + (1 - ll) * dl : ll * (1 + dl);
        const o = hslToRgb(hh, ss, ll); PX[0] = o[0]; PX[1] = o[1]; PX[2] = o[2];
      });
    } },
  colorBalance: { name: 'Balans kolorów', icon: 'balance', params: [{ key: 't', type: 'select', label: 'Tony', value: 'm', options: [['s', 'Cienie'], ['m', 'Półcienie'], ['h', 'Podświetlenia']] }, { ...N('r', 'Cyjan ↔ Czerwony', -100, 100), per: 't' }, { ...N('g', 'Karmazyn ↔ Zielony', -100, 100), per: 't' }, { ...N('b', 'Żółty ↔ Niebieski', -100, 100), per: 't' }, { key: 'lum', label: 'Zachowaj luminancję', type: 'check', value: true }],
    process(src, dst, v) {
      const T = ['s', 'm', 'h'].map(t => ['r', 'g', 'b'].map(c => (v[c + '@' + t] || 0) * 0.7));
      eachPx(src, dst, (r, g, b) => {
        const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255, ws = clamp(1 - l * 2, 0, 1), wh = clamp(l * 2 - 1, 0, 1), wm = 1 - Math.abs(l - 0.5) * 1.2;
        let R = r + T[0][0] * ws + T[1][0] * wm + T[2][0] * wh, G = g + T[0][1] * ws + T[1][1] * wm + T[2][1] * wh, B = b + T[0][2] * ws + T[1][2] * wm + T[2][2] * wh;
        if (v.lum) { const k = l * 255 - (0.299 * R + 0.587 * G + 0.114 * B); R += k; G += k; B += k; }
        PX[0] = R; PX[1] = G; PX[2] = B;
      });
    } },
  blackWhite: { name: 'Czarno-biały', icon: 'bw', params: [N('r', 'Czerwienie', -200, 300, 40, 1, '%'), N('y', 'Żółcie', -200, 300, 60, 1, '%'), N('g', 'Zielenie', -200, 300, 40, 1, '%'), N('c', 'Cyjany', -200, 300, 60, 1, '%'), N('b', 'Niebieskie', -200, 300, 20, 1, '%'), N('m', 'Karmazyny', -200, 300, 80, 1, '%'), { key: 'tint', label: 'Zabarwienie', type: 'check', value: false }, { key: 'tc', label: 'Kolor zabarwienia', type: 'color', value: '#e1d3b3' }],
    process(src, dst, v) {
      const w = [v.r, v.y, v.g, v.c, v.b, v.m].map(x => x / 100), tc = hexToRgb(v.tc), ts = v.tint ? rgbToHsl(tc.r, tc.g, tc.b) : null;
      eachPx(src, dst, (r, g, b) => {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), md = r + g + b - mx - mn;
        const p = mx === r ? 0 : mx === g ? 2 : 4, s = mn === b ? 1 : mn === r ? 3 : 5;
        const l = clamp(mn + (md - mn) * w[s] + (mx - md) * w[p], 0, 255);
        if (ts) { const o = hslToRgb(ts[0], ts[1] * 0.6, l / 255); PX[0] = o[0]; PX[1] = o[1]; PX[2] = o[2]; } else PX[0] = PX[1] = PX[2] = l;
      });
    } },
  photoFilter: { name: 'Filtr fotograficzny', icon: 'camera', params: [{ key: 'pre', type: 'select', label: 'Filtr', value: '#ec8a00', options: [['#ec8a00', 'Filtr ocieplający (85)'], ['#fa9600', 'Filtr ocieplający (LBA)'], ['#ebb113', 'Filtr ocieplający (81)'], ['#006dff', 'Filtr ochładzający (80)'], ['#005dff', 'Filtr ochładzający (LBB)'], ['#00b5ff', 'Filtr ochładzający (82)'], ['#ea1a1a', 'Czerwony'], ['#f9e31c', 'Żółty'], ['#19c919', 'Zielony'], ['#ac7a33', 'Sepia'], ['#009999', 'Pod wodą'], ['', 'Własny kolor']] }, { key: 'c', type: 'color', label: 'Własny kolor', value: '#ec8a00' }, N('d', 'Gęstość', 1, 100, 25, 1, '%'), { key: 'lum', type: 'check', label: 'Zachowaj luminancję', value: true }],
    process(src, dst, v) { const c = hexToRgb(v.pre || v.c), k = v.d / 100; eachPx(src, dst, (r, g, b) => { let R = r * (1 - k + k * c.r / 255), G = g * (1 - k + k * c.g / 255), B = b * (1 - k + k * c.b / 255); if (v.lum) { const q = lum3(r, g, b) - lum3(R, G, B); R += q; G += q; B += q; } PX[0] = R; PX[1] = G; PX[2] = B; }); } },
  channelMixer: { name: 'Mieszanie kanałów', icon: 'mixer', params: [{ key: 'ch', type: 'select', label: 'Kanał wyjściowy', value: 'r', options: RGBSEL.slice(1) }, { ...N('r', 'Czerwony', -200, 200, 0, 1, '%'), per: 'ch', dflt: o => (o === 'r' ? 100 : 0) }, { ...N('g', 'Zielony', -200, 200, 0, 1, '%'), per: 'ch', dflt: o => (o === 'g' ? 100 : 0) }, { ...N('b', 'Niebieski', -200, 200, 0, 1, '%'), per: 'ch', dflt: o => (o === 'b' ? 100 : 0) }, { ...N('k', 'Stała', -200, 200, 0, 1, '%'), per: 'ch' }, { key: 'mono', type: 'check', label: 'Monochromatyczny (używa kanału czerwonego)', value: false }],
    process(src, dst, v) { const f = o => ['r', 'g', 'b', 'k'].map(c => (v[c + '@' + o] != null ? v[c + '@' + o] : c === o ? 100 : 0) / 100), R = f('r'), G = v.mono ? R : f('g'), B = v.mono ? R : f('b'), q = (m, r, g, b) => m[0] * r + m[1] * g + m[2] * b + m[3] * 255; eachPx(src, dst, (r, g, b) => { PX[0] = q(R, r, g, b); PX[1] = q(G, r, g, b); PX[2] = q(B, r, g, b); }); } },
  colorLookup: { name: 'Wyszukiwanie kolorów (LUT)', icon: 'lut', params: [{ key: 'lut', type: 'cube', label: 'Plik 3D LUT (.cube)', value: null }, N('m', 'Siła', 0, 100, 100, 1, '%')],
    process(src, dst, v) {
      if (!v.lut) { dst.data.set(src.data); return; }
      const n = v.lut.n, T = v.lut.t, k = v.m / 100, s = (n - 1) / 255;
      eachPx(src, dst, (r, g, b) => {
        const R = r * s, G = g * s, B = b * s, r0 = R | 0, g0 = G | 0, b0 = B | 0, o = [0, 0, 0];
        for (let c = 0; c < 8; c++) { const x = Math.min(n - 1, r0 + (c & 1)), y = Math.min(n - 1, g0 + (c >> 1 & 1)), z = Math.min(n - 1, b0 + (c >> 2)), w = (c & 1 ? R - r0 : 1 - R + r0) * (c >> 1 & 1 ? G - g0 : 1 - G + g0) * (c >> 2 ? B - b0 : 1 - B + b0); if (!w) continue; const i = (z * n * n + y * n + x) * 3; o[0] += T[i] * w; o[1] += T[i + 1] * w; o[2] += T[i + 2] * w; }
        PX[0] = r + (o[0] * 255 - r) * k; PX[1] = g + (o[1] * 255 - g) * k; PX[2] = b + (o[2] * 255 - b) * k;
      });
    } },
  invert: { name: 'Odwróć', icon: 'invert', params: [], process(s, d) { applyLUT(s, d, mkLUT(i => 255 - i)); } },
  posterize: { name: 'Posteryzuj', icon: 'poster', params: [N('n', 'Poziomy', 2, 64, 4)], process(s, d, v) { const n = v.n - 1; applyLUT(s, d, mkLUT(i => Math.round(i / 255 * n) / n * 255)); } },
  threshold: { name: 'Próg', icon: 'threshold', params: [N('t', 'Poziom progu', 1, 255, 128)], process(s, d, v) { eachPx(s, d, (r, g, b) => { PX[0] = PX[1] = PX[2] = 30 * r + 59 * g + 11 * b >= v.t * 100 ? 255 : 0; }); } },
  gradientMap: { name: 'Mapa gradientu', icon: 'gradient', params: [{ key: 'g', type: 'gradient', label: 'Gradient', value: () => defaultGradient() }, { key: 'rev', type: 'check', label: 'Odwróć\u200b', value: false }],
    process(s, d, v) { const L = gradLUT(v.g, v.rev); eachPx(s, d, (r, g, b) => { const i = ((30 * r + 59 * g + 11 * b) / 100 | 0) * 4; PX[0] = L[i]; PX[1] = L[i + 1]; PX[2] = L[i + 2]; }); } },
  selectiveColor: { name: 'Kolor selektywny', icon: 'selective', params: [{ key: 'c', type: 'select', label: 'Kolory', value: 'r', options: [...HUES, ['w', 'Biele'], ['n', 'Neutralne'], ['k', 'Czernie']] }, { ...N('C', 'Cyjan', -100, 100, 0, 1, '%'), per: 'c' }, { ...N('M', 'Karmazyn', -100, 100, 0, 1, '%'), per: 'c' }, { ...N('Y', 'Żółty', -100, 100, 0, 1, '%'), per: 'c' }, { ...N('K', 'Czarny', -100, 100, 0, 1, '%'), per: 'c' }],
    process(src, dst, v) {
      const A = ['r', 'y', 'g', 'c', 'b', 'm', 'w', 'n', 'k'].map(k => ['C', 'M', 'Y', 'K'].map(x => (v[x + '@' + k] || 0) / 100)), on = A.map(a => a.some(x => x));
      eachPx(src, dst, (r, g, b) => {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), md = r + g + b - mx - mn, W = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        W[mx === r ? 0 : mx === g ? 2 : 4] = mx - md; W[mn === b ? 1 : mn === r ? 3 : 5] = md - mn;
        W[6] = mn > 128 ? (mn - 128) * 2 : 0; W[7] = 255 - Math.abs(mx - 128) - Math.abs(mn - 128); W[8] = mx < 128 ? (128 - mx) * 2 : 0;
        let R = r, G = g, B = b;
        for (let i = 0; i < 9; i++) if (on[i] && W[i] > 0) { const a = A[i], w = W[i], f = (x, c) => { const q = clamp(-c - a[3] * (1 + c), -1, 1); return q * w * (q < 0 ? x / 255 : 1 - x / 255) ; }; R += f(r, a[0]); G += f(g, a[1]); B += f(b, a[2]); }
        PX[0] = R; PX[1] = G; PX[2] = B;
      });
    } },
  // tylko polecenia (niedostępne jako warstwy, tak jak w Photoshopie)
  shadowsHighlights: { name: 'Cienie/Podświetlenia', cmd: true, params: [N('s', 'Cienie', 0, 100, 35, 1, '%'), N('h', 'Podświetlenia', 0, 100, 0, 1, '%'), N('r', 'Promień', 1, 200, 30, 1, 'px'), N('c', 'Kolor', -100, 100, 20)],
    process(src, dst, v, cx) { const B = blurCanvasData(src, v.r, cx.cache).data; let i = 0; eachPx(src, dst, (r, g, b) => { const l = lum3(B[i], B[i + 1], B[i + 2]) / 255; i += 4; const u = v.s / 100 * Math.pow(1 - l, 3) * 1.6, w = v.h / 100 * Math.pow(l, 3) * 0.8, f = x => { const a = x / 255; return 255 * (a + (Math.pow(a, 0.45) - a) * Math.min(1, u) - a * a * w * 0.6); }; const L = lum3(r, g, b), n = f(L), k = L > 0.5 ? n / L : 1, sat = 1 + v.c / 100 * Math.min(1, u + w); PX[0] = n + (r * k - n) * sat; PX[1] = n + (g * k - n) * sat; PX[2] = n + (b * k - n) * sat; }); } },
  replaceColor: { name: 'Zastąp kolor', cmd: true, params: [{ key: 'c', type: 'color', label: 'Zastępowany kolor (domyślnie pierwszoplanowy)', value: () => App.fg }, N('f', 'Tolerancja', 0, 200, 40), N('h', 'Barwa', -180, 180, 0, 1, '°'), N('s', 'Nasycenie', -100, 100), N('l', 'Jasność', -100, 100)],
    process(src, dst, v) { const c = hexToRgb(v.c); eachPx(src, dst, (r, g, b) => { const w = clamp(1.5 - Math.hypot(r - c.r, g - c.g, b - c.b) / Math.max(1, v.f * 1.5), 0, 1); if (w <= 0) { PX[0] = r; PX[1] = g; PX[2] = b; return; } let [hh, s, l] = rgbToHsl(r, g, b); hh = (hh + v.h / 360 + 1) % 1; s = clamp(s * (1 + v.s / 100), 0, 1); l = v.l > 0 ? l + (1 - l) * v.l / 100 : l * (1 + v.l / 100); const o = hslToRgb(hh, s, l); PX[0] = r + (o[0] - r) * w; PX[1] = g + (o[1] - g) * w; PX[2] = b + (o[2] - b) * w; }); } },
};
const ADJ_ORDER = [['brightnessContrast', 'levels', 'curves', 'exposure'], ['vibrance', 'hueSaturation', 'colorBalance', 'blackWhite', 'photoFilter', 'channelMixer', 'colorLookup'], ['invert', 'posterize', 'threshold', 'gradientMap', 'selectiveColor']];
function pv(v, k, o, def) { const x = v[k + '@' + o]; return x != null ? x : def; }
function paramDefaults(spec) { const v = {}; spec.forEach(p => { if (!p.per) v[p.key] = typeof p.value === 'function' ? p.value() : p.value; }); return v; }

/* ===== Kontrolki parametrów ===== */
function buildParams(spec, vals, onChange, hist) {
  const root = h('div', { class: 'form' });
  const draw = () => {
    root.innerHTML = '';
    spec.forEach(p => {
      const key = p.per ? p.key + '@' + vals[p.per] : p.key;
      const def = () => p.dflt ? p.dflt(vals[p.per]) : typeof p.value === 'function' ? p.value() : p.value;
      const val = vals[key] !== undefined ? vals[key] : def();
      const set = (v, final) => { vals[key] = v; onChange(final !== false); };
      if (p.type === 'check') { const c = h('input', { type: 'checkbox', checked: val, onchange: () => set(c.checked) }); root.append(h('label', { class: 'opt-check' }, c, p.label)); }
      else if (p.type === 'select') { const s = h('select', { onchange: () => { vals[key] = s.value; if (spec.some(q => q.per === p.key)) draw(); onChange(true); } }, p.options.map(o => h('option', { value: o[0] }, o[1]))); s.value = val; root.append(field(p.label, s)); }
      else if (p.type === 'color') { const c = h('input', { type: 'color', value: val, oninput: () => set(c.value, false), onchange: () => set(c.value) }); root.append(h('label', { class: 'field inline' }, h('span', null, p.label), c)); }
      else if (p.type === 'curve') root.append(curveWidget(val, set, hist, vals[p.per]));
      else if (p.type === 'levels') root.append(levelsWidget(val, set, hist, vals[p.per]));
      else if (p.type === 'gradient') { const b = h('button', { class: 'grad-btn', title: 'Kliknij, aby edytować gradient', onclick: () => gradientEditor(vals[key] || val, g => { set(g); b.firstChild.style.background = gradCss(g); }) }, h('span', { style: { background: gradCss(val) } })); root.append(field(p.label, b)); }
      else if (p.type === 'cube') { const n = h('span', { class: 'muted small' }, val ? val.name : 'nie wczytano'); root.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: async () => { const f = (await api.openDialog({ title: 'Wczytaj LUT', filters: [{ name: '3D LUT', extensions: ['cube'] }] }))[0]; if (!f) return; try { const l = parseCube(new TextDecoder().decode(f.data)); l.name = f.name; set(l); n.textContent = f.name; } catch (e) { toast(e.message, 'error'); } } }, 'Wczytaj .cube…'), n)); }
      else { const s = slider({ label: p.label, min: p.min, max: p.max, step: p.step, value: def(), unit: p.unit, onInput: v => set(v, false), onChange: v => set(v) }); s.set(val); root.append(s); }
    });
  };
  draw();
  root.redraw = draw;
  return root;
}
function parseCube(t) {
  let n = 0; const o = [];
  t.split(/\r?\n/).forEach(l => { const m = /^LUT_3D_SIZE\s+(\d+)/.exec(l); if (m) { n = +m[1]; return; } if (/^\s*[-\d.]/.test(l)) l.trim().split(/\s+/).slice(0, 3).forEach(x => o.push(Math.round(+x * 1e4) / 1e4)); });
  if (!n || o.length !== n * n * n * 3) throw new Error('Nieprawidłowy plik 3D LUT');
  return { n, t: o };
}
/* Histogram kanwy z próbki pikseli – bez odczytywania całego dużego obrazu */
function histCanvas(c) {
  const k = Math.min(1, Math.sqrt(1e6 / (c.width * c.height))); if (k === 1) return histOf(getData(c));
  const t = newCanvas(c.width * k, c.height * k), g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, t.width, t.height); return histOf(getData(t));
}
function histOf(img) { const r = { r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256), rgb: new Uint32Array(256) }, a = img.data, st = Math.max(1, a.length / 4 / 400000 | 0) * 4; for (let i = 0; i < a.length; i += st) { if (a[i + 3] < 8) continue; r.r[a[i]]++; r.g[a[i + 1]]++; r.b[a[i + 2]]++; r.rgb[lum3(a[i], a[i + 1], a[i + 2]) | 0]++; } return r; }
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n);
function drawHist(g, W, H, hs, ch) { if (!hs) return; const a = hs[ch || 'rgb']; let mx = 1; for (let i = 1; i < 255; i++) mx = Math.max(mx, a[i]); g.fillStyle = { r: '#d66', g: '#6b6', b: '#77e' }[ch] || 'rgba(140,140,140,.8)'; for (let i = 0; i < 256; i++) { const q = Math.min(1, a[i] / mx) * H; g.fillRect(i / 256 * W, H - q, W / 256 + 0.5, q); } }
function curveWidget(val, set, hist, ch) {
  const S = 256, c = newCanvas(S, S); c.className = 'curve-cv'; c.tabIndex = 0;
  let pts = val.map(p => p.slice()), sel = -1;
  const col = { r: '#f55', g: '#4c4', b: '#69f' }[ch] || css('--tx');
  const io = h('span', { class: 'muted small' }, '');
  const draw = () => {
    const g = c.getContext('2d'); g.clearRect(0, 0, S, S); drawHist(g, S, S, hist && hist(), ch);
    g.strokeStyle = 'rgba(128,128,128,.4)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 4; i++) { g.moveTo(i * 64 + 0.5, 0); g.lineTo(i * 64 + 0.5, S); g.moveTo(0, i * 64 + 0.5); g.lineTo(S, i * 64 + 0.5); } g.moveTo(0, S); g.lineTo(S, 0); g.stroke();
    const l = curveLUT(pts); g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 256; i++) g.lineTo(i, 255 - l[i]); g.stroke();
    pts.forEach((p, i) => { g.fillStyle = i === sel ? col : css('--bg1'); g.strokeStyle = col; g.beginPath(); g.rect(p[0] - 3.5, 255 - p[1] - 3.5, 7, 7); g.fill(); g.stroke(); });
    io.textContent = sel >= 0 && pts[sel] ? `Wejście: ${pts[sel][0]}  Wyjście: ${pts[sel][1]}` : 'Kliknij, aby dodać punkt. Wyciągnij lub Delete = usuń';
  };
  const at = e => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 255), Math.round(255 - (e.clientY - r.top) / r.height * 255)]; };
  let drag = false;
  c.addEventListener('pointerdown', e => { c.focus(); c.setPointerCapture(e.pointerId); const p = at(e); sel = pts.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 11); if (sel < 0) { pts.push([clamp(p[0], 0, 255), clamp(p[1], 0, 255)]); pts.sort((a, b) => a[0] - b[0]); sel = pts.findIndex(q => q[0] === clamp(p[0], 0, 255)); } drag = true; draw(); set(pts.map(q => q.slice()), false); });
  c.addEventListener('pointermove', e => { if (!drag || sel < 0) return; const p = at(e); if (pts.length > 2 && (p[0] < -25 || p[0] > 280 || p[1] < -25 || p[1] > 280)) { pts.splice(sel, 1); sel = -1; draw(); set(pts.map(q => q.slice()), false); return; } const lo = sel ? pts[sel - 1][0] + 2 : 0, hi = sel < pts.length - 1 ? pts[sel + 1][0] - 2 : 255; pts[sel] = [clamp(p[0], lo, hi), clamp(p[1], 0, 255)]; draw(); set(pts.map(q => q.slice()), false); });
  c.addEventListener('pointerup', () => { if (drag) { drag = false; set(pts.map(q => q.slice())); } });
  c.addEventListener('keydown', e => { if (sel < 0) return; const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (m) { pts[sel] = [clamp(pts[sel][0] + m[0], sel ? pts[sel - 1][0] + 1 : 0, sel < pts.length - 1 ? pts[sel + 1][0] - 1 : 255), clamp(pts[sel][1] + m[1], 0, 255)]; } else if ((e.key === 'Delete' || e.key === 'Backspace') && pts.length > 2) { pts.splice(sel, 1); sel = -1; } else return; e.preventDefault(); e.stopPropagation(); draw(); set(pts.map(q => q.slice())); });
  draw();
  return h('div', { class: 'curve-box' }, c, io);
}
function levelsWidget(val, set, hist, ch) {
  let v = val.slice();
  const c = newCanvas(256, 90); c.className = 'levels-cv'; drawHist(c.getContext('2d'), 256, 90, hist && hist(), ch);
  const track = (idx, grad) => {
    const t = h('div', { class: 'lev-track', style: { background: grad } });
    const pos = i => i === 1 ? v[0] + (v[2] - v[0]) * Math.pow(0.5, v[1]) : v[i];
    const hs = idx.map(i => { const k = h('i', { class: 'lev-h lev-' + i }); k.addEventListener('pointerdown', e => { e.preventDefault(); k.setPointerCapture(e.pointerId); const mv = ev => { const r = t.getBoundingClientRect(), x = clamp((ev.clientX - r.left) / r.width * 255, 0, 255); if (i === 1) v[1] = clamp(Math.round(Math.log(clamp((x - v[0]) / (v[2] - v[0]), 0.001, 0.999)) / Math.log(0.5) * 100) / 100, 0.1, 9.99); else if (i === 0) v[0] = Math.min(Math.round(x), v[2] - 2); else if (i === 2) v[2] = Math.max(Math.round(x), v[0] + 2); else v[i] = Math.round(x); upd(); set(v.slice(), false); }; k.addEventListener('pointermove', mv); k.addEventListener('pointerup', () => { k.removeEventListener('pointermove', mv); set(v.slice()); }, { once: true }); }); return k; });
    t.append(...hs); t.upd = () => hs.forEach((k, j) => { k.style.left = pos(idx[j]) / 255 * 100 + '%'; });
    return t;
  };
  const t1 = track([0, 1, 2], 'linear-gradient(90deg,#000,#fff)'), t2 = track([3, 4], 'linear-gradient(90deg,#000,#fff)');
  const num = (i, mn, mx, st) => { const n = h('input', { type: 'number', class: 'num', min: mn, max: mx, step: st, onchange: () => { v[i] = clamp(+n.value || 0, mn, mx); upd(); set(v.slice()); } }); n.i = i; return n; };
  const ns = [num(0, 0, 253, 1), num(1, 0.1, 9.99, 0.01), num(2, 2, 255, 1), num(3, 0, 255, 1), num(4, 0, 255, 1)];
  const upd = () => { t1.upd(); t2.upd(); ns.forEach(n => { n.value = v[n.i]; }); };
  upd();
  return h('div', { class: 'levels-box' }, h('span', { class: 'muted small' }, 'Poziomy wejścia'), c, t1, h('div', { class: 'row between' }, ns.slice(0, 3)), h('span', { class: 'muted small' }, 'Poziomy wyjścia'), t2, h('div', { class: 'row between' }, ns.slice(3)));
}

/* ===== Edytor gradientu ===== */
function gradientEditor(gr, onOk) {
  let g = { c: gr.c.map(x => x.slice()), a: (gr.a || [[0, 100], [1, 100]]).map(x => x.slice()) }, sel = { k: 'c', i: 0 };
  const bar = h('div', { class: 'ge-bar' }), top = h('div', { class: 'ge-stops top' }), bot = h('div', { class: 'ge-stops' }), props = h('div', { class: 'row ge-props' });
  const draw = () => {
    bar.innerHTML = ''; bar.append(h('span', { style: { background: gradCss(g) } }));
    [[top, 'a'], [bot, 'c']].forEach(([box, k]) => {
      box.innerHTML = '';
      g[k].forEach((s, i) => {
        const e = h('i', { class: 'ge-stop' + (sel.k === k && sel.i === i ? ' on' : ''), style: { left: s[0] * 100 + '%', background: k === 'c' ? s[1] : `rgb(${Array(3).fill(Math.round(255 - s[1] * 2.55)).join()})` } });
        e.addEventListener('pointerdown', ev => {
          ev.preventDefault(); ev.stopPropagation(); sel = { k, i };
          const mv = m => { const r = box.getBoundingClientRect(); if (g[k].length > 2 && Math.abs(m.clientY - r.top) > 50) { g[k].splice(sel.i, 1); sel.i = 0; up(); draw(); return; } s[0] = clamp((m.clientX - r.left) / r.width, 0, 1); draw(); };
          const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
          window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); draw();
        });
        if (k === 'c') e.addEventListener('dblclick', () => props.querySelector('input[type=color]').click());
        box.append(e);
      });
    });
    const s = g[sel.k][sel.i] || g[sel.k][0];
    props.innerHTML = '';
    const loc = h('input', { type: 'number', min: 0, max: 100, value: Math.round(s[0] * 100), onchange: () => { s[0] = clamp(loc.value / 100, 0, 1); draw(); } });
    if (sel.k === 'c') { const c = h('input', { type: 'color', value: s[1], oninput: () => { s[1] = c.value; bar.firstChild.style.background = gradCss(g); bot.children[sel.i].style.background = c.value; } }); props.append(field('Kolor', c)); } else { const o = h('input', { type: 'number', min: 0, max: 100, value: s[1], onchange: () => { s[1] = clamp(+o.value, 0, 100); draw(); } }); props.append(field('Krycie (%)', o)); }
    props.append(field('Położenie (%)', loc), h('button', { class: 'btn small', disabled: g[sel.k].length < 3, onclick: () => { g[sel.k].splice(sel.i, 1); sel.i = 0; draw(); } }, 'Usuń'));
  };
  const add = (box, k) => box.addEventListener('pointerdown', e => { const r = box.getBoundingClientRect(), p = clamp((e.clientX - r.left) / r.width, 0, 1), st = gradStops(g), L = gradLUT(g), i = Math.round(p * 255) * 4; g[k].push([p, k === 'c' ? rgbToHex(L[i], L[i + 1], L[i + 2]) : 100]); sel = { k, i: g[k].length - 1 }; draw(); });
  add(top, 'a'); add(bot, 'c');
  const pre = h('div', { class: 'ge-presets' }, GRADIENTS.map((p, i) => h('button', { title: p[0], onclick: () => { g = gradPreset(i); sel = { k: 'c', i: 0 }; draw(); } }, h('span', { style: { background: gradCss(gradPreset(i)) } }))));
  draw();
  openModal({ title: 'Edytor gradientu', width: 460, content: h('div', { class: 'form' }, h('span', { class: 'muted small' }, 'Ustawienia predefiniowane'), pre, h('span', { class: 'muted small' }, 'Góra: krycie, dół: kolory. Kliknij pasek, aby dodać, odciągnij, aby usunąć.'), h('div', { class: 'ge' }, top, bar, bot), props), buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => { g.c.sort((a, b) => a[0] - b[0]); g.a.sort((a, b) => a[0] - b[0]); onOk(g); } }] });
}

/* ===== Okno z podglądem na żywo: dopasowania i filtry ===== */
function blendByMask(orig, out, maskData) {
  const o = orig.data, r = out.data, m = maskData.data, w4 = orig.width * 4;
  for (let i = bandA(orig.height) * w4, e = bandB(orig.height) * w4; i < e; i += 4) {
    const a = m[i + 3] / 255; if (a >= 1) continue;
    const ao = o[i + 3] * (1 - a) + r[i + 3] * a;
    if (ao <= 0) { r[i + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) r[i + c] = (o[i + c] * o[i + 3] * (1 - a) + r[i + c] * r[i + 3] * a) / ao;
    r[i + 3] = ao;
  }
}
function adjustmentDialog({ title, params, process, width = 340, heavy, extra, initial, type, job }) {
  const T = editTarget(); if (!T) return;
  commitTool();
  const d = T.d, selC = d.sel && T.kind !== 'quick' ? d.sel : null, values = Object.assign(paramDefaults(params), initial), live = newCanvas(T.canvas.width, T.canvas.height);
  const cx = { cache: {}, x: 0, y: 0 }, px = live.width * live.height; job = job || (type && ['adj', type]);
  let shared = null, orig, out, maskData, pending = false, tm, hs = null, ready = '', work = null, again = false;
  const prevBox = h('input', { type: 'checkbox', checked: true }), key = () => JSON.stringify(values);
  // liczy podgląd w pełnej rozdzielczości: karta graficzna, wątki pomocnicze albo zwykła pętla
  const runSync = () => {
    if (!orig) { orig = getData(T.canvas); out = new ImageData(orig.width, orig.height); maskData = selC && getData(selC); }
    out.data.set(orig.data); process(orig, out, values, cx); if (maskData) blendByMask(orig, out, maskData); putData(live, out);
  };
  const threads = () => job && Pool.ok && px > 1e5 && !(type && GPU.active && GPU.can(type));
  const compute = async () => {
    const k = key();
    if (!threads()) runSync();
    else {
      try {
        if (!shared) shared = { s: Pool.share(getData(T.canvas)), m: selC && Pool.share(getData(selC)) };
        const r = await Pool.run(shared.s, job[0], job[1], JSON.parse(k), shared.m); putData(live, r);
      } catch (e) { if (m.closed && !m.okd) return; console.warn('Wątki:', e.message); runSync(); }
    }
    ready = k;
  };
  const show = () => { d.live = prevBox.checked ? { kind: T.kind, layerId: T.L && T.L.id, canvas: live, mode: 'replace' } : null; markDirty(d); };
  const update = () => { // najnowsze ustawienia wygrywają; suwak nie czeka na poprzedni podgląd
    if (m.closed) return;
    if (gpuAdjust(type, values, T.canvas, selC, live)) { ready = 'gpu'; show(); return; }
    if (work) { again = true; return; }
    work = (async () => { do { again = false; await compute(); if (!m.closed) show(); } while (again && !m.closed); })().catch(e => toast(e.message, 'error')).finally(() => { work = null; });
  };
  const preview = () => { if (heavy && !threads()) { clearTimeout(tm); tm = setTimeout(update, 180); } else if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; update(); }); } };
  prevBox.addEventListener('change', () => { if (ready) show(); });
  const ui = buildParams(params, values, preview, () => hs || (hs = histCanvas(T.canvas)));
  const m = openModal({
    title, width, className: 'side-modal',
    content: h('div', { class: 'form' }, extra || null, ui, h('div', { class: 'row between' }, h('label', { class: 'opt-check' }, prevBox, 'Podgląd'), h('button', { class: 'btn small', onclick: () => { Object.keys(values).forEach(k => delete values[k]); Object.assign(values, paramDefaults(params)); ui.redraw(); preview(); } }, 'Wyzeruj'))),
    buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }],
    onClose: ok => {
      m.closed = true; m.okd = ok; clearTimeout(tm);
      if (!ok) { if (work) Pool.cancel(); d.live = null; markDirty(d); return; }
      const finish = () => { d.live = null; commitTarget(T, title, live); App.lastFilter = { title, run: () => (threads() ? pixelJob(title, job, values) : pixelProcess(title, (s, o, c) => process(s, o, values, c), type, values)) }; };
      if (gpuAdjust(type, values, T.canvas, selC, live)) { finish(); return; }
      if (!work && (ready === key() || !threads())) { if (ready !== key()) runSync(); finish(); return; }
      busy(true, title + '…');
      (async () => { try { if (work) await work; if (ready !== key()) await compute(); finish(); } catch (e) { d.live = null; markDirty(d); toast(e.message, 'error'); } finally { busy(false); } })();
    },
  });
  preview();
}
const useJobs = min => { const d = App.cur; return !!d && Pool.ok && d.width * d.height >= min; };
/* Piksele celu przeliczone zadaniem z JOBS (z uwzględnieniem zaznaczenia) */
async function jobPixels(T, [kind, id], v) {
  const sel = T.d.sel && T.kind !== 'quick' ? getData(T.d.sel) : null, orig = getData(T.canvas);
  if (Pool.ok) try { return await Pool.run(Pool.share(orig), kind, id, v, sel && Pool.share(sel)); } catch (e) { console.warn('Wątki:', e.message); }
  const out = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height); JOBS[kind](orig, out, id, v, { cache: {}, x: 0, y: 0 }); if (sel) blendByMask(orig, out, sel); return out;
}
async function pixelJob(name, job, v) {
  const T = editTarget(); if (!T) return;
  commitTool(); busy(true, name + '…');
  try { await nextFrame(); commitTarget(T, name, dataToCanvas(await jobPixels(T, job, v))); } catch (e) { toast(e.message, 'error'); } finally { busy(false); }
}
/* Dopasowanie policzone na karcie graficznej i zapisane w kanwie to; false = trzeba liczyć na procesorze */
function gpuAdjust(type, v, from, sel, to) {
  const hw = type && GPU.adjust(from, { x: 0, y: 0, w: from.width, h: from.height }, type, v, sel); if (!hw) return false;
  const g = to.getContext('2d'); resetCtx(g); g.clearRect(0, 0, to.width, to.height); g.drawImage(hw, 0, 0, to.width, to.height, 0, 0, to.width, to.height); return true;
}
/* Natychmiastowa operacja na pikselach (z uwzględnieniem zaznaczenia) */
function pixelProcess(name, process, type, values) {
  const T = editTarget(); if (!T) return;
  commitTool();
  if (type) { const c = newCanvas(T.canvas.width, T.canvas.height); if (gpuAdjust(type, values || {}, T.canvas, T.d.sel && T.kind !== 'quick' ? T.d.sel : null, c)) { commitTarget(T, name, c); return; } }
  const d = T.d, orig = getData(T.canvas), out = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
  process(orig, out, { cache: {}, x: 0, y: 0 });
  if (d.sel && T.kind !== 'quick') blendByMask(orig, out, getData(d.sel));
  commitTarget(T, name, dataToCanvas(out));
}
function adjustCommand(type) { const A = ADJ[type]; if (!A.params.length) pixelProcess(A.name, (s, o) => A.process(s, o, {}), type); else adjustmentDialog({ title: A.name, params: A.params, process: A.process, type }); }
const Auto = {
  range(img, chans) { const H = histOf(img), res = {}; chans.forEach(k => { let n = 0; H[k].forEach(v => { n += v; }); const cut = n * 0.002; let lo = 0, hi = 255, a = 0; while (lo < 254 && (a += H[k][lo]) <= cut) lo++; a = 0; while (hi > lo + 1 && (a += H[k][hi]) <= cut) hi--; res[k] = [lo, hi]; }); return res; },
  tone() { pixelProcess('Autoodcień', (s, o) => { const r = Auto.range(s, ['r', 'g', 'b']), f = k => mkLUT(i => (i - r[k][0]) / (r[k][1] - r[k][0]) * 255); applyLUT(s, o, f('r'), f('g'), f('b')); }); },
  contrast() { pixelProcess('Autokontrast', (s, o) => { const [a, b] = Auto.range(s, ['rgb']).rgb; applyLUT(s, o, mkLUT(i => (i - a) / (b - a) * 255)); }); },
  color() { pixelProcess('Autokolor', (s, o) => { const H = histOf(s), r = Auto.range(s, ['r', 'g', 'b']), f = k => { const [a, b] = r[k]; let n = 0, q = 0; H[k].forEach((v, i) => { n += v; q += v * clamp((i - a) / (b - a), 0, 1); }); const m = clamp(q / Math.max(1, n), 0.05, 0.95), g = clamp(Math.log(0.5) / Math.log(m), 0.6, 1.6); return mkLUT(i => 255 * Math.pow(clamp((i - a) / (b - a), 0, 1), g)); }; applyLUT(s, o, f('r'), f('g'), f('b')); }); },
  equalize() { pixelProcess('Wyrównaj', (s, o) => { const H = histOf(s).rgb; let n = 0, a = 0; H.forEach(v => { n += v; }); applyLUT(s, o, mkLUT(i => { a += H[i]; return a / Math.max(1, n) * 255; })); }); },
  desaturate() { pixelProcess('Zmniejsz nasycenie', (s, o) => eachPx(s, o, (r, g, b) => { PX[0] = PX[1] = PX[2] = (Math.max(r, g, b) + Math.min(r, g, b)) / 2; })); },
};
