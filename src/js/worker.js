'use strict';
/* Wątek pomocniczy: liczy przydzielony pas obrazu tymi samymi funkcjami co główny program */
const App = { fg: '#000000', bg: '#ffffff', cur: null, settings: {} };
importScripts('util.js', 'gpu.js', 'fx.js', 'adjust.js', 'filters.js');
GPU.enabled = false;
self.newCanvas = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
self.putData = (c, d) => c.getContext('2d').putImageData(d instanceof ImageData ? d : new ImageData(new Uint8ClampedArray(d.data), d.width, d.height), 0, 0);
let src = null, srcId = 0, cx = null; // źródło zostaje między podglądami, więc przygotowane rozmycia też
onmessage = e => {
  const { id, kind, name, v, out, mask, band, fg, bg } = e.data;
  try {
    if (e.data.srcId !== srcId) { src = e.data.src; srcId = e.data.srcId; cx = { cache: {}, x: 0, y: 0 }; }
    App.fg = fg; App.bg = bg; setBand(band);
    const a = bandA(src.height) * src.width * 4, b = bandB(src.height) * src.width * 4;
    out.data.set(src.data.subarray(a, b), a);
    JOBS[kind](src, out, name, v, cx);
    if (mask) blendByMask(src, out, mask);
    postMessage({ id });
  } catch (err) { postMessage({ id, error: err.message || String(err) }); }
};
