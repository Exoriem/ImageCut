'use strict';
/* ===== Korekty, filtry, Camera Raw, operacje na obrazie ===== */

/* Uniwersalne okno korekty z podglądem na żywo na płótnie */
function adjustmentDialog({ title, params, process, width = 420, extra }) {
  const d = App.cur;
  const L = editableLayer();
  if (!L) return;
  commitTool();
  const orig = getData(L.canvas);
  const before = cloneCanvas(L.canvas);
  const out = new ImageData(orig.width, orig.height);
  const maskData = d.sel ? getData(d.sel) : null;
  const cache = {};
  const values = {};
  params.forEach(p => { values[p.key] = p.value; });
  let pending = false;
  const previewBox = h('input', { type: 'checkbox', checked: true });
  const run = () => {
    out.data.set(orig.data);
    process(orig, out, values, cache);
    if (maskData) blendByMask(orig, out, maskData);
    putData(L.canvas, out);
  };
  const preview = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (previewBox.checked) run(); else putData(L.canvas, orig);
      markDirty(d);
    });
  };
  previewBox.addEventListener('change', preview);
  const controls = params.map(p => {
    if (p.type === 'check') {
      const c = h('input', { type: 'checkbox', checked: p.value, onchange: () => { values[p.key] = c.checked; preview(); } });
      return h('label', { class: 'opt-check' }, c, p.label);
    }
    if (p.type === 'select') {
      const s = h('select', { onchange: () => { values[p.key] = s.value; preview(); } }, p.options.map(([v, l]) => h('option', { value: v }, l)));
      s.value = p.value;
      return field(p.label, s);
    }
    const s = slider({ label: p.label, min: p.min, max: p.max, step: p.step || 1, value: p.value, unit: p.unit || '', onInput: v => { values[p.key] = v; preview(); } });
    p._el = s;
    return s;
  });
  const resetBtn = h('button', { class: 'btn small', onclick: () => { params.forEach(p => { if (p._el) { p._el.reset(); values[p.key] = p.value; } }); preview(); } }, 'Resetuj');
  openModal({
    title, width, className: 'side-modal',
    content: h('div', { class: 'form' }, extra || null, controls, h('div', { class: 'row between' }, h('label', { class: 'opt-check' }, previewBox, 'Podgląd'), resetBtn)),
    buttons: [{ label: 'Anuluj' }, { label: 'Zastosuj', primary: true }],
    onClose: ok => {
      if (ok) {
        run();
        pushPixelHistory(d, L, before, title);
      } else {
        putData(L.canvas, orig);
        markDirty(d);
      }
    },
  });
  preview();
}

/* Natychmiastowa operacja na pikselach (z uwzględnieniem zaznaczenia) */
function instantPixel(name, process) {
  const d = App.cur;
  const L = editableLayer();
  if (!L) return;
  commitTool();
  const orig = getData(L.canvas);
  const out = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
  process(orig, out);
  if (d.sel) blendByMask(orig, out, getData(d.sel));
  pixelAction(name, L, () => { putData(L.canvas, out); });
}

function applyLUT(src, dst, lut, lutG, lutB) {
  const s = src.data, o = dst.data;
  lutG = lutG || lut; lutB = lutB || lut;
  for (let i = 0; i < s.length; i += 4) { o[i] = lut[s[i]]; o[i + 1] = lutG[s[i + 1]]; o[i + 2] = lutB[s[i + 2]]; o[i + 3] = s[i + 3]; }
}

/* ---- Korekty ---- */
const Adjust = {
  brightnessContrast() {
    adjustmentDialog({
      title: 'Jasność / Kontrast',
      params: [{ key: 'b', label: 'Jasność', min: -150, max: 150, value: 0 }, { key: 'c', label: 'Kontrast', min: -100, max: 100, value: 0 }],
      process(src, dst, v) {
        const c = v.c * 1.275;
        const f = (259 * (c + 255)) / (255 * (259 - c));
        const lut = new Uint8ClampedArray(256);
        for (let i = 0; i < 256; i++) lut[i] = f * (i - 128) + 128 + v.b;
        applyLUT(src, dst, lut);
      },
    });
  },
  hueSaturation() {
    adjustmentDialog({
      title: 'Barwa / Nasycenie',
      params: [
        { key: 'h', label: 'Barwa', min: -180, max: 180, value: 0, unit: '°' },
        { key: 's', label: 'Nasycenie', min: -100, max: 100, value: 0 },
        { key: 'l', label: 'Jasność', min: -100, max: 100, value: 0 },
        { key: 'col', label: 'Koloryzuj', type: 'check', value: false },
      ],
      process(src, dst, v) {
        const s = src.data, o = dst.data;
        const hs = v.h / 360, sf = v.s / 100, lf = v.l / 100;
        for (let i = 0; i < s.length; i += 4) {
          let [hh, ss, ll] = rgbToHsl(s[i], s[i + 1], s[i + 2]);
          if (v.col) { hh = ((v.h + 360) % 360) / 360; ss = clamp(0.5 + sf * 0.5, 0, 1); }
          else { hh = (hh + hs + 1) % 1; ss = clamp(sf > 0 ? ss + (1 - ss) * sf * ss * 1.2 + ss * sf * 0.4 : ss * (1 + sf), 0, 1); }
          ll = lf > 0 ? ll + (1 - ll) * lf : ll * (1 + lf);
          const [r, g, b] = hslToRgb(hh, ss, ll);
          o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = s[i + 3];
        }
      },
    });
  },
  levels() {
    adjustmentDialog({
      title: 'Poziomy',
      params: [
        { key: 'ib', label: 'Wejście: czerń', min: 0, max: 253, value: 0 },
        { key: 'g', label: 'Gamma', min: 0.1, max: 5, step: 0.01, value: 1 },
        { key: 'iw', label: 'Wejście: biel', min: 2, max: 255, value: 255 },
        { key: 'ob', label: 'Wyjście: czerń', min: 0, max: 255, value: 0 },
        { key: 'ow', label: 'Wyjście: biel', min: 0, max: 255, value: 255 },
      ],
      process(src, dst, v) {
        const lut = new Uint8ClampedArray(256);
        const iw = Math.max(v.iw, v.ib + 1);
        for (let i = 0; i < 256; i++) {
          let x = clamp((i - v.ib) / (iw - v.ib), 0, 1);
          x = Math.pow(x, 1 / v.g);
          lut[i] = v.ob + x * (v.ow - v.ob);
        }
        applyLUT(src, dst, lut);
      },
    });
  },
  curves() {
    // Prosta krzywa tonalna: cienie / półcienie / światła
    adjustmentDialog({
      title: 'Krzywe (tonalne)',
      params: [
        { key: 'sh', label: 'Cienie (25%)', min: -60, max: 60, value: 0 },
        { key: 'mid', label: 'Półcienie (50%)', min: -60, max: 60, value: 0 },
        { key: 'hi', label: 'Światła (75%)', min: -60, max: 60, value: 0 },
        { key: 'ch', label: 'Kanał', type: 'select', value: 'rgb', options: [['rgb', 'RGB'], ['r', 'Czerwony'], ['g', 'Zielony'], ['b', 'Niebieski']] },
      ],
      process(src, dst, v) {
        const xs = [0, 64, 128, 192, 255], ys = [0, 64 + v.sh, 128 + v.mid, 192 + v.hi, 255];
        const lut = new Uint8ClampedArray(256);
        const n = xs.length, m = new Array(n).fill(0), dd = [];
        for (let i = 0; i < n - 1; i++) dd.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
        m[0] = dd[0]; m[n - 1] = dd[n - 2];
        for (let i = 1; i < n - 1; i++) m[i] = dd[i - 1] * dd[i] <= 0 ? 0 : (dd[i - 1] + dd[i]) / 2;
        for (let x = 0; x < 256; x++) {
          let k = 0; while (k < n - 2 && x > xs[k + 1]) k++;
          const hh = xs[k + 1] - xs[k], t = (x - xs[k]) / hh, t2 = t * t, t3 = t2 * t;
          lut[x] = (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * hh * m[k] + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * hh * m[k + 1];
        }
        const id = new Uint8ClampedArray(256).map((_, i) => i);
        applyLUT(src, dst, v.ch === 'rgb' || v.ch === 'r' ? lut : id, v.ch === 'rgb' || v.ch === 'g' ? lut : id, v.ch === 'rgb' || v.ch === 'b' ? lut : id);
      },
    });
  },
  colorBalance() {
    adjustmentDialog({
      title: 'Balans kolorów',
      params: [
        { key: 'r', label: 'Cyjan ↔ Czerwony', min: -100, max: 100, value: 0 },
        { key: 'g', label: 'Magenta ↔ Zielony', min: -100, max: 100, value: 0 },
        { key: 'b', label: 'Żółty ↔ Niebieski', min: -100, max: 100, value: 0 },
        { key: 'lum', label: 'Zachowaj jasność', type: 'check', value: true },
      ],
      process(src, dst, v) {
        const s = src.data, o = dst.data;
        for (let i = 0; i < s.length; i += 4) {
          let r = s[i] + v.r * 0.6, g = s[i + 1] + v.g * 0.6, b = s[i + 2] + v.b * 0.6;
          if (v.lum) {
            const l0 = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
            const l1 = 0.299 * r + 0.587 * g + 0.114 * b;
            const dl = l0 - l1; r += dl; g += dl; b += dl;
          }
          o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = s[i + 3];
        }
      },
    });
  },
  vibrance() {
    adjustmentDialog({
      title: 'Jaskrawość',
      params: [{ key: 'v', label: 'Jaskrawość', min: -100, max: 100, value: 0 }, { key: 's', label: 'Nasycenie', min: -100, max: 100, value: 0 }],
      process(src, dst, v) {
        const s = src.data, o = dst.data;
        for (let i = 0; i < s.length; i += 4) {
          const r = s[i], g = s[i + 1], b = s[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / 255;
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          const k = 1 + v.s / 100 + (v.v / 100) * (1 - sat) * 1.5;
          o[i] = l + (r - l) * k; o[i + 1] = l + (g - l) * k; o[i + 2] = l + (b - l) * k; o[i + 3] = s[i + 3];
        }
      },
    });
  },
  threshold() {
    adjustmentDialog({
      title: 'Próg', params: [{ key: 't', label: 'Poziom progu', min: 1, max: 255, value: 128 }],
      process(src, dst, v) {
        const s = src.data, o = dst.data;
        for (let i = 0; i < s.length; i += 4) { const l = 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2]; const x = l >= v.t ? 255 : 0; o[i] = o[i + 1] = o[i + 2] = x; o[i + 3] = s[i + 3]; }
      },
    });
  },
  posterize() {
    adjustmentDialog({
      title: 'Posteryzacja', params: [{ key: 'n', label: 'Poziomy', min: 2, max: 32, value: 6 }],
      process(src, dst, v) {
        const lut = new Uint8ClampedArray(256), n = v.n - 1;
        for (let i = 0; i < 256; i++) lut[i] = Math.round(Math.round((i / 255) * n) / n * 255);
        applyLUT(src, dst, lut);
      },
    });
  },
  invert() {
    instantPixel('Odwrócenie kolorów', (s, d) => { const a = s.data, o = d.data; for (let i = 0; i < a.length; i += 4) { o[i] = 255 - a[i]; o[i + 1] = 255 - a[i + 1]; o[i + 2] = 255 - a[i + 2]; } });
  },
  desaturate() {
    instantPixel('Desaturacja', (s, d) => { const a = s.data, o = d.data; for (let i = 0; i < a.length; i += 4) { const l = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]; o[i] = o[i + 1] = o[i + 2] = l; } });
  },
  sepia() {
    instantPixel('Sepia', (s, d) => {
      const a = s.data, o = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i], g = a[i + 1], b = a[i + 2];
        o[i] = 0.393 * r + 0.769 * g + 0.189 * b; o[i + 1] = 0.349 * r + 0.686 * g + 0.168 * b; o[i + 2] = 0.272 * r + 0.534 * g + 0.131 * b;
      }
    });
  },
  autoContrast() {
    instantPixel('Autokontrast', (s, d) => {
      const a = s.data, o = d.data;
      const hist = new Uint32Array(256);
      let n = 0;
      for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 8) continue; hist[(0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]) | 0]++; n++; }
      if (!n) return;
      const cut = n * 0.005;
      let lo = 0, hi = 255, acc = 0;
      while (lo < 255 && (acc += hist[lo]) < cut) lo++;
      acc = 0;
      while (hi > 0 && (acc += hist[hi]) < cut) hi--;
      if (hi <= lo) return;
      const lut = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) lut[i] = ((i - lo) / (hi - lo)) * 255;
      for (let i = 0; i < a.length; i += 4) { o[i] = lut[a[i]]; o[i + 1] = lut[a[i + 1]]; o[i + 2] = lut[a[i + 2]]; }
    });
  },
};

/* ---- Filtry ---- */
function blurCanvasData(src, radius, cache) {
  if (!cache.srcCanvas) cache.srcCanvas = dataToCanvas(src);
  const t = temp('blurTmp', src.width, src.height);
  const g = t.getContext('2d');
  g.filter = `blur(${radius}px)`;
  g.drawImage(cache.srcCanvas, 0, 0);
  g.filter = 'none';
  return g.getImageData(0, 0, src.width, src.height);
}
function isOpaque(img) { const a = img.data; for (let i = 3; i < a.length; i += 4) if (a[i] < 255) return false; return true; }
function convolve(src, dst, k, div = 1, bias = 0) {
  const W = src.width, H = src.height, s = src.data, o = dst.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, ki = 0;
    for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++, ki++) {
      const xx = clamp(x + kx, 0, W - 1), yy = clamp(y + ky, 0, H - 1), j = (yy * W + xx) * 4, w = k[ki];
      r += s[j] * w; g += s[j + 1] * w; b += s[j + 2] * w;
    }
    const i = (y * W + x) * 4;
    o[i] = r / div + bias; o[i + 1] = g / div + bias; o[i + 2] = b / div + bias; o[i + 3] = s[i + 3];
  }
}
const Filters = {
  gaussian() {
    adjustmentDialog({
      title: 'Rozmycie gaussowskie', params: [{ key: 'r', label: 'Promień', min: 0, max: 100, step: 0.1, value: 4, unit: 'px' }],
      process(src, dst, v, cache) {
        if (v.r <= 0) return;
        if (cache.opaque === undefined) cache.opaque = isOpaque(src);
        const b = blurCanvasData(src, v.r, cache);
        dst.data.set(b.data);
        if (cache.opaque) for (let i = 3; i < dst.data.length; i += 4) dst.data[i] = 255;
      },
    });
  },
  unsharp() {
    adjustmentDialog({
      title: 'Wyostrzanie (maska wyostrzająca)',
      params: [
        { key: 'a', label: 'Ilość', min: 0, max: 500, value: 100, unit: '%' },
        { key: 'r', label: 'Promień', min: 0.1, max: 50, step: 0.1, value: 1.5, unit: 'px' },
        { key: 't', label: 'Próg', min: 0, max: 255, value: 2 },
      ],
      process(src, dst, v, cache) {
        const b = blurCanvasData(src, v.r, cache).data, s = src.data, o = dst.data, a = v.a / 100;
        for (let i = 0; i < s.length; i += 4) {
          for (let c = 0; c < 3; c++) { const diff = s[i + c] - b[i + c]; o[i + c] = Math.abs(diff) >= v.t ? s[i + c] + diff * a : s[i + c]; }
          o[i + 3] = s[i + 3];
        }
      },
    });
  },
  noise() {
    adjustmentDialog({
      title: 'Dodaj szum',
      params: [{ key: 'a', label: 'Ilość', min: 0, max: 100, value: 12, unit: '%' }, { key: 'm', label: 'Monochromatyczny', type: 'check', value: true }],
      process(src, dst, v) {
        const s = src.data, o = dst.data, amt = v.a * 2.55;
        let seed = 1234567;
        const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
        for (let i = 0; i < s.length; i += 4) {
          if (v.m) { const n = rnd() * amt; o[i] = s[i] + n; o[i + 1] = s[i + 1] + n; o[i + 2] = s[i + 2] + n; }
          else { o[i] = s[i] + rnd() * amt; o[i + 1] = s[i + 1] + rnd() * amt; o[i + 2] = s[i + 2] + rnd() * amt; }
          o[i + 3] = s[i + 3];
        }
      },
    });
  },
  pixelate() {
    adjustmentDialog({
      title: 'Pikselizacja', params: [{ key: 's', label: 'Rozmiar komórki', min: 2, max: 200, value: 10, unit: 'px' }],
      process(src, dst, v, cache) {
        if (!cache.srcCanvas) cache.srcCanvas = dataToCanvas(src);
        const W = src.width, H = src.height, sw = Math.max(1, Math.ceil(W / v.s)), sh = Math.max(1, Math.ceil(H / v.s));
        const small = temp('pixSmall', sw, sh); small.getContext('2d').drawImage(cache.srcCanvas, 0, 0, sw, sh);
        const t = temp('pixBig', W, H); const g = t.getContext('2d'); g.imageSmoothingEnabled = false;
        g.drawImage(small, 0, 0, sw * v.s, sh * v.s);
        dst.data.set(g.getImageData(0, 0, W, H).data);
      },
    });
  },
  emboss() { instantPixel('Płaskorzeźba', (s, d) => convolve(s, d, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 0)); },
  edges() { instantPixel('Wykrywanie krawędzi', (s, d) => convolve(s, d, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 1, 0)); },
  sharpenQuick() { instantPixel('Wyostrz', (s, d) => convolve(s, d, [0, -1, 0, -1, 5, -1, 0, -1, 0], 1, 0)); },
  motionBlur() {
    adjustmentDialog({
      title: 'Rozmycie ruchu',
      params: [{ key: 'd', label: 'Odległość', min: 1, max: 150, value: 20, unit: 'px' }, { key: 'a', label: 'Kąt', min: -180, max: 180, value: 0, unit: '°' }],
      process(src, dst, v, cache) {
        if (!cache.srcCanvas) cache.srcCanvas = dataToCanvas(src);
        const W = src.width, H = src.height, t = temp('mb', W, H), g = t.getContext('2d');
        const n = Math.min(48, Math.max(4, Math.round(v.d / 2))), rad = v.a * Math.PI / 180;
        for (let i = 0; i < n; i++) {
          const k = i / (n - 1) - 0.5;
          g.globalAlpha = 1 / (i + 1);
          g.drawImage(cache.srcCanvas, Math.cos(rad) * v.d * k, Math.sin(rad) * v.d * k);
        }
        dst.data.set(g.getImageData(0, 0, W, H).data);
      },
    });
  },
};

/* ===== Camera Raw ===== */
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
  for (let y = 0; y < H; y++) {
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

function openCameraRaw() {
  const d = App.cur;
  const L = editableLayer();
  if (!L) return;
  commitTool();
  const P = crDefaults();
  const maxPrev = 1100;
  const scale = Math.min(1, maxPrev / Math.max(d.width, d.height));
  const pw = Math.max(1, Math.round(d.width * scale)), ph = Math.max(1, Math.round(d.height * scale));
  const small = newCanvas(pw, ph);
  { const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(L.canvas, 0, 0, pw, ph); }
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
    title: 'Filtr Camera Raw', className: 'modal-cr',
    content,
    buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }],
    onClose: async ok => {
      if (!ok || crIsNeutral(P)) return;
      busy(true, 'Camera Raw: przetwarzanie pełnej rozdzielczości…');
      await nextFrame();
      try {
        const orig = getData(L.canvas);
        const bl = crBlurs(L.canvas, 1, P);
        const out = new ImageData(orig.width, orig.height);
        crProcess(orig, out, P, bl.big, bl.mid, bl.small);
        if (d.sel) blendByMask(orig, out, getData(d.sel));
        pixelAction('Camera Raw', L, () => putData(L.canvas, out), d);
      } finally { busy(false); }
    },
  });
  render();
}

/* ===== Operacje na obrazie ===== */
const ImageOps = {
  resizeDialog() {
    const d = App.cur; if (!d) return;
    const ratio = d.width / d.height;
    const wI = h('input', { type: 'number', min: 1, max: 30000, value: d.width });
    const hI = h('input', { type: 'number', min: 1, max: 30000, value: d.height });
    const pI = h('input', { type: 'number', min: 1, max: 2000, value: 100 });
    const lock = h('input', { type: 'checkbox', checked: true });
    const q = h('select', null, h('option', { value: 'high' }, 'Wysoka (dwusześcienna)'), h('option', { value: 'medium' }, 'Średnia'), h('option', { value: 'pixel' }, 'Najbliższy sąsiad (piksele)'));
    wI.addEventListener('input', () => { if (lock.checked) hI.value = Math.max(1, Math.round(wI.value / ratio)); pI.value = Math.round(wI.value / d.width * 100); });
    hI.addEventListener('input', () => { if (lock.checked) wI.value = Math.max(1, Math.round(hI.value * ratio)); pI.value = Math.round(hI.value / d.height * 100); });
    pI.addEventListener('input', () => { wI.value = Math.max(1, Math.round(d.width * pI.value / 100)); hI.value = Math.max(1, Math.round(d.height * pI.value / 100)); });
    openModal({
      title: 'Rozmiar obrazu', width: 380,
      content: h('div', { class: 'form' }, h('div', { class: 'row' }, field('Szerokość (px)', wI), field('Wysokość (px)', hI)), field('Skala (%)', pI), h('label', { class: 'opt-check' }, lock, 'Zachowaj proporcje'), field('Jakość', q)),
      buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => { ImageOps.resize(+wI.value | 0, +hI.value | 0, q.value); } }],
    });
  },
  resize(w, hh, quality = 'high') {
    if (w < 1 || hh < 1) return;
    docAction('Rozmiar obrazu', d => {
      d.layers.forEach(L => {
        const c = newCanvas(w, hh), g = c.getContext('2d');
        if (quality === 'pixel') g.imageSmoothingEnabled = false; else g.imageSmoothingQuality = quality;
        // stopniowe zmniejszanie dla lepszej jakości
        let src = L.canvas;
        if (quality !== 'pixel') {
          while (src.width / 2 > w && src.height / 2 > hh) {
            const t = newCanvas(Math.round(src.width / 2), Math.round(src.height / 2));
            const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, t.width, t.height);
            src = t;
          }
        }
        g.drawImage(src, 0, 0, w, hh);
        L.canvas = c;
        if (L.text) L.text = null;
      });
      d.width = w; d.height = hh; d.composite = newCanvas(w, hh);
      setSelection(d, null);
    });
    fitView();
  },
  canvasSizeDialog() {
    const d = App.cur; if (!d) return;
    const wI = h('input', { type: 'number', min: 1, max: 30000, value: d.width });
    const hI = h('input', { type: 'number', min: 1, max: 30000, value: d.height });
    let anchor = 4;
    const grid = h('div', { class: 'anchor-grid' });
    for (let i = 0; i < 9; i++) {
      const b = h('button', { class: i === anchor ? 'on' : '' });
      b.addEventListener('click', () => { anchor = i; $$('button', grid).forEach((x, j) => x.classList.toggle('on', j === i)); });
      grid.append(b);
    }
    openModal({
      title: 'Rozmiar płótna', width: 380,
      content: h('div', { class: 'form' }, h('div', { class: 'row' }, field('Szerokość (px)', wI), field('Wysokość (px)', hI)), field('Zakotwiczenie', grid)),
      buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => ImageOps.canvasSize(+wI.value | 0, +hI.value | 0, anchor) }],
    });
  },
  canvasSize(w, hh, anchor) {
    if (w < 1 || hh < 1) return;
    docAction('Rozmiar płótna', d => {
      const ax = anchor % 3, ay = (anchor / 3) | 0;
      const ox = Math.round((w - d.width) * ax / 2), oy = Math.round((hh - d.height) * ay / 2);
      d.layers.forEach(L => { const c = newCanvas(w, hh); c.getContext('2d').drawImage(L.canvas, ox, oy); L.canvas = c; L.text = null; });
      d.width = w; d.height = hh; d.composite = newCanvas(w, hh);
      setSelection(d, null);
    });
    fitView();
  },
  rotate(deg) {
    docAction(deg === 180 ? 'Obrót 180°' : deg > 0 ? 'Obrót 90° w prawo' : 'Obrót 90° w lewo', d => {
      const sw = deg === 180 ? d.width : d.height, sh = deg === 180 ? d.height : d.width;
      d.layers.forEach(L => {
        const c = newCanvas(sw, sh), g = c.getContext('2d');
        g.translate(sw / 2, sh / 2); g.rotate(deg * Math.PI / 180); g.drawImage(L.canvas, -d.width / 2, -d.height / 2);
        L.canvas = c; L.text = null;
      });
      d.width = sw; d.height = sh; d.composite = newCanvas(sw, sh);
      setSelection(d, null);
    });
    fitView();
  },
  flip(horizontal) {
    docAction(horizontal ? 'Odbicie w poziomie' : 'Odbicie w pionie', d => {
      d.layers.forEach(L => {
        const c = newCanvas(d.width, d.height), g = c.getContext('2d');
        if (horizontal) { g.translate(d.width, 0); g.scale(-1, 1); } else { g.translate(0, d.height); g.scale(1, -1); }
        g.drawImage(L.canvas, 0, 0); L.canvas = c; L.text = null;
      });
      setSelection(d, null);
    });
  },
  cropToSelection() {
    const d = App.cur;
    if (!d || !d.selBounds) { toast('Najpierw zaznacz obszar', 'warn'); return; }
    const b = d.selBounds;
    applyCrop(b.x, b.y, b.w, b.h);
  },
  trim() {
    const d = App.cur; if (!d) return;
    const b = alphaBounds(flatten(d));
    if (!b) { toast('Obraz jest całkowicie przezroczysty', 'warn'); return; }
    if (b.w === d.width && b.h === d.height) { toast('Brak przezroczystych krawędzi do przycięcia'); return; }
    applyCrop(b.x, b.y, b.w, b.h);
  },
};

/* ===== Operacje na warstwach ===== */
const LayerOps = {
  add() {
    docAction('Nowa warstwa', d => { insertLayer(d, createLayer(d.width, d.height, nextLayerName(d)), d.activeId); });
  },
  duplicate() {
    const d = App.cur; const L = activeLayer(d); if (!L) return;
    if (d.sel) { this.viaCopy(); return; }
    docAction('Duplikat warstwy', dd => {
      const N = Object.assign({}, L, { id: uid(), name: L.name + ' kopia', canvas: cloneCanvas(L.canvas) });
      insertLayer(dd, N, L.id);
    });
  },
  viaCopy(cut) {
    const d = App.cur; const L = activeLayer(d); if (!L || !d.sel) return;
    const piece = maskedCopy(L.canvas, d);
    docAction(cut ? 'Warstwa przez wycięcie' : 'Warstwa przez kopiowanie', dd => {
      if (cut) {
        if (L.locked) return false;
        const c = cloneCanvas(L.canvas), g = c.getContext('2d'); g.globalCompositeOperation = 'destination-out'; g.drawImage(dd.sel, 0, 0);
        const LL = dd.layers.find(x => x.id === L.id); LL.canvas = c;
      }
      const N = createLayer(dd.width, dd.height, nextLayerName(dd)); N.canvas = piece;
      insertLayer(dd, N, L.id);
    });
  },
  remove() {
    const d = App.cur; const L = activeLayer(d); if (!L) return;
    if (d.layers.length <= 1) { toast('Dokument musi mieć co najmniej jedną warstwę', 'warn'); return; }
    docAction('Usunięcie warstwy', dd => {
      const i = layerIndex(dd, L.id);
      dd.layers.splice(i, 1);
      dd.activeId = dd.layers[Math.max(0, i - 1)].id;
    });
  },
  mergeDown() {
    const d = App.cur; const L = activeLayer(d); if (!L) return;
    const i = layerIndex(d, L.id);
    if (i <= 0) { toast('Brak warstwy poniżej', 'warn'); return; }
    docAction('Scalenie w dół', dd => {
      const below = dd.layers[i - 1];
      const c = cloneCanvas(below.canvas), g = c.getContext('2d');
      // warstwa dolna: zastosuj jej krycie, aby wynik wyglądał tak samo
      if (below.opacity < 1) { const t = newCanvas(c.width, c.height), tg = t.getContext('2d'); tg.globalAlpha = below.opacity; tg.drawImage(below.canvas, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(t, 0, 0); }
      if (L.visible) { g.globalAlpha = L.opacity; g.globalCompositeOperation = L.blend; g.drawImage(L.canvas, 0, 0); }
      const nb = Object.assign({}, below, { canvas: c, opacity: 1, text: null });
      dd.layers.splice(i - 1, 2, nb);
      dd.activeId = nb.id;
    });
  },
  mergeVisible() {
    const d = App.cur; if (!d) return;
    docAction('Scalenie widocznych', dd => {
      const c = flatten(dd);
      const vis = dd.layers.filter(l => l.visible);
      if (vis.length < 2) return false;
      const firstIdx = layerIndex(dd, vis[0].id);
      const N = createLayer(dd.width, dd.height, 'Scalone'); N.canvas = c;
      dd.layers = dd.layers.filter(l => !l.visible);
      dd.layers.splice(Math.min(firstIdx, dd.layers.length), 0, N);
      dd.activeId = N.id;
    });
  },
  flattenImage() {
    docAction('Spłaszczenie obrazu', dd => {
      const N = createLayer(dd.width, dd.height, 'Tło'); N.canvas = flatten(dd);
      dd.layers = [N]; dd.activeId = N.id;
    });
  },
  move(dir) {
    const d = App.cur; const L = activeLayer(d); if (!L) return;
    const i = layerIndex(d, L.id), j = i + dir;
    if (j < 0 || j >= d.layers.length) return;
    docAction(dir > 0 ? 'Warstwa wyżej' : 'Warstwa niżej', dd => { const a = dd.layers; [a[i], a[j]] = [a[j], a[i]]; });
  },
  moveTo(id, targetIndex) {
    docAction('Zmiana kolejności warstw', dd => {
      const i = layerIndex(dd, id); if (i < 0) return false;
      const [L] = dd.layers.splice(i, 1);
      dd.layers.splice(clamp(targetIndex, 0, dd.layers.length), 0, L);
      if (layerIndex(dd, id) === i) return false;
    });
  },
  setProp(id, prop, value, name) {
    docAction(name, dd => { const L = dd.layers.find(l => l.id === id); if (!L || L[prop] === value) return false; L[prop] = value; });
  },
  async rename(id) {
    const d = App.cur; const L = d.layers.find(l => l.id === id); if (!L) return;
    const n = await promptDialog('Zmień nazwę warstwy', 'Nazwa', L.name);
    if (n && n.trim()) this.setProp(id, 'name', n.trim(), 'Zmiana nazwy');
  },
  clear() {
    const d = App.cur; const L = editableLayer(); if (!L) return;
    pixelAction(d.sel ? 'Usunięcie zaznaczonego' : 'Wyczyszczenie warstwy', L, (g, c) => {
      if (d.sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0); }
      else g.clearRect(0, 0, c.width, c.height);
    });
  },
  fillWith(color) {
    const d = App.cur; const L = editableLayer(); if (!L) return;
    const t = newCanvas(d.width, d.height), tg = t.getContext('2d'); tg.fillStyle = color; tg.fillRect(0, 0, d.width, d.height);
    const src = maskedCopy(t, d);
    pixelAction('Wypełnienie', L, g => g.drawImage(src, 0, 0));
  },
  strokeSelection() {
    const d = App.cur; const L = editableLayer(); if (!L) return;
    if (!d.selPath) { toast('Najpierw zaznacz obszar', 'warn'); return; }
    const wI = slider({ label: 'Grubość', min: 1, max: 100, value: 3, unit: 'px' });
    openModal({
      title: 'Obrysuj zaznaczenie', width: 380, content: h('div', { class: 'form' }, wI, h('p', { class: 'muted small' }, 'Kolor: kolor pierwszoplanowy')),
      buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => {
        const w = wI.get();
        pixelAction('Obrys zaznaczenia', L, g => { g.strokeStyle = App.fg; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(d.selPath); });
      } }],
    });
  },
  flipLayer(horizontal) {
    const d = App.cur; const L = editableLayer(); if (!L) return;
    const src = cloneCanvas(L.canvas);
    pixelAction(horizontal ? 'Odbicie warstwy w poziomie' : 'Odbicie warstwy w pionie', L, (g, c) => {
      g.clearRect(0, 0, c.width, c.height);
      if (horizontal) { g.translate(c.width, 0); g.scale(-1, 1); } else { g.translate(0, c.height); g.scale(1, -1); }
      g.drawImage(src, 0, 0);
    });
  },
  transformDialog() {
    const d = App.cur; const L = editableLayer(); if (!L) return;
    commitTool();
    const src = cloneCanvas(L.canvas);
    const b = alphaBounds(src) || { x: 0, y: 0, w: d.width, h: d.height };
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const v = { sx: 100, sy: 100, rot: 0, dx: 0, dy: 0, link: true };
    const live = newCanvas(d.width, d.height);
    d.live = { layerId: L.id, canvas: live, mode: 'replace' };
    const draw = () => {
      const g = live.getContext('2d'); resetCtx(g); g.clearRect(0, 0, d.width, d.height);
      g.imageSmoothingQuality = 'high';
      g.translate(cx + v.dx, cy + v.dy); g.rotate(v.rot * Math.PI / 180); g.scale(v.sx / 100, v.sy / 100);
      g.drawImage(src, -cx, -cy);
      resetCtx(g);
      markDirty(d);
    };
    let sX, sY;
    const link = h('input', { type: 'checkbox', checked: true, onchange: e => { v.link = e.target.checked; } });
    sX = slider({ label: 'Skala X', min: 1, max: 500, value: 100, unit: '%', onInput: x => { v.sx = x; if (v.link) { v.sy = x; sY.set(x); } draw(); } });
    sY = slider({ label: 'Skala Y', min: 1, max: 500, value: 100, unit: '%', onInput: y => { v.sy = y; if (v.link) { v.sx = y; sX.set(y); } draw(); } });
    const rot = slider({ label: 'Obrót', min: -180, max: 180, step: 0.5, value: 0, unit: '°', onInput: x => { v.rot = x; draw(); } });
    const dx = slider({ label: 'Przesunięcie X', min: -d.width, max: d.width, value: 0, unit: 'px', onInput: x => { v.dx = x; draw(); } });
    const dy = slider({ label: 'Przesunięcie Y', min: -d.height, max: d.height, value: 0, unit: 'px', onInput: x => { v.dy = x; draw(); } });
    draw();
    openModal({
      title: 'Przekształć warstwę', width: 440, className: 'side-modal',
      content: h('div', { class: 'form' }, sX, sY, h('label', { class: 'opt-check' }, link, 'Zachowaj proporcje'), rot, dx, dy),
      buttons: [{ label: 'Anuluj' }, { label: 'Zastosuj', primary: true }],
      onClose: ok => {
        d.live = null;
        if (ok) pixelAction('Przekształcenie', L, (g, c) => { g.clearRect(0, 0, c.width, c.height); g.drawImage(live, 0, 0); }, d);
        else markDirty(d);
      },
    });
  },
};
