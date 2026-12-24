'use strict';
/* ===== Pula wątków: filtry liczone na wszystkich rdzeniach, bez zatrzymywania programu ===== */
const Pool = (() => {
  const N = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 16);
  let ws = [], jobs = new Map(), n = 0, idle = 0, bad = typeof SharedArrayBuffer === 'undefined';
  const stop = err => { ws.forEach(w => w.terminate()); ws = []; const l = [...jobs.values()]; jobs.clear(); l.forEach(j => j.rej(err)); };
  const start = () => {
    while (ws.length < N) {
      const w = new Worker('js/worker.js');
      w.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; if (e.data.error) { jobs.delete(e.data.id); j.rej(new Error(e.data.error)); } else if (!--j.left) { jobs.delete(e.data.id); j.res(); } };
      w.onerror = e => { bad = true; stop(new Error(e.message || 'wątek pomocniczy')); };
      ws.push(w);
    }
  };
  /* filtry, których wynik w wierszu nie zależy od kolejności liczenia innych wierszy */
  const BANDED = new Set(['blur', 'blurMore', 'box', 'motion', 'radial', 'surface', 'pinch', 'polar', 'ripple', 'spherize', 'twirl', 'wave', 'zigzag', 'despeckle', 'dust', 'median', 'denoise', 'halftone', 'crystal', 'pointillize', 'fragment', 'sharpen', 'sharpenMore', 'emboss', 'findEdges', 'glowEdges', 'oil', 'maximum', 'minimum', 'conv', 'cr', 'liquify']);
  return {
    get ok() { return !bad; },
    /* Kopia pikseli we wspólnej pamięci */
    share(img) { const data = new Uint8ClampedArray(new SharedArrayBuffer(img.data.length)); data.set(img.data); return { data, width: img.width, height: img.height, id: ++n }; },
    async run(src, kind, name, v, mask) { // src i mask z Pool.share; zwraca nowe ImageData
      clearTimeout(idle); start();
      const out = { data: new Uint8ClampedArray(new SharedArrayBuffer(src.data.length)), width: src.width, height: src.height }, id = ++n, k = BANDED.has(name) ? ws.length : 1;
      try { await new Promise((res, rej) => { jobs.set(id, { res, rej, left: k }); for (let i = 0; i < k; i++) ws[i].postMessage({ id, srcId: src.id, src, kind, name, v, out, mask, band: [i, k], fg: App.fg, bg: App.bg }); }); }
      finally { clearTimeout(idle); idle = setTimeout(() => { if (!jobs.size) stop(); }, 20000); }
      return new ImageData(new Uint8ClampedArray(out.data), out.width, out.height);
    },
    cancel() { if (jobs.size) stop(new Error('anulowano')); },
  };
})();
