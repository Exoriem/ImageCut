'use strict';
/* ===== Model dokumentu, warstwy, historia, zaznaczenie, renderowanie ===== */

const App = {
  docs: [], cur: null, tool: null, tools: {},
  fg: '#000000', bg: '#ffffff',
  settings: null, clip: null,
  spaceDown: false, panning: null, pointerDown: false, hover: null,
  preRender: [],
};

const DEFAULT_SETTINGS = {
  theme: 'dark', accent: '#4c8dff', historyLimit: 40, checkerSize: 8,
  jpgQuality: 92, pixelGrid: true, wheel: 'zoom', recent: [],
};

function loadSettings() {
  try { App.settings = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem('imagecut.settings') || '{}')); }
  catch { App.settings = Object.assign({}, DEFAULT_SETTINGS); }
}
function saveSettings() {
  localStorage.setItem('imagecut.settings', JSON.stringify(App.settings));
  applyTheme();
}
function applyTheme() {
  document.documentElement.dataset.theme = App.settings.theme;
  document.documentElement.style.setProperty('--ac', App.settings.accent);
  _checker = null;
  requestRender();
}

let _uid = 1;
const uid = () => _uid++;

const BLEND_MODES = [
  ['source-over', 'Normalny'], ['multiply', 'Mnożenie'], ['screen', 'Mnożenie odwrotne (Screen)'],
  ['overlay', 'Nakładka'], ['darken', 'Ciemniej'], ['lighten', 'Jaśniej'],
  ['color-dodge', 'Rozjaśnianie'], ['color-burn', 'Ściemnianie'], ['hard-light', 'Ostre światło'],
  ['soft-light', 'Łagodne światło'], ['difference', 'Różnica'], ['exclusion', 'Wykluczenie'],
  ['hue', 'Barwa'], ['saturation', 'Nasycenie'], ['color', 'Kolor'], ['luminosity', 'Jasność'],
];

function createLayer(w, hgt, name) {
  return { id: uid(), name: name || 'Warstwa', canvas: newCanvas(w, hgt), visible: true, opacity: 1, blend: 'source-over', locked: false, text: null };
}
function createDoc(w, hgt, name) {
  return {
    id: uid(), name: name || 'Bez tytułu', path: null, width: w, height: hgt,
    layers: [], activeId: null, layerCounter: 0,
    sel: null, selPath: null, selBounds: null,
    history: [], hIndex: -1, savedId: 0, baseName: 'Nowy dokument',
    zoom: 1, panX: 0, panY: 0, fitted: false,
    composite: newCanvas(w, hgt), needsComposite: true, live: null,
  };
}
function nextLayerName(d) { d.layerCounter = (d.layerCounter || 0) + 1; return 'Warstwa ' + d.layerCounter; }
function activeLayer(d = App.cur) { return d ? d.layers.find(l => l.id === d.activeId) || null : null; }
function layerIndex(d, id) { return d.layers.findIndex(l => l.id === id); }
function insertLayer(d, L, aboveId) {
  const i = aboveId != null ? layerIndex(d, aboveId) : -1;
  if (i >= 0) d.layers.splice(i + 1, 0, L); else d.layers.push(L);
  d.activeId = L.id;
}
function editableLayer(silent) {
  const d = App.cur;
  if (!d) return null;
  const L = activeLayer(d);
  if (!L) { if (!silent) toast('Brak aktywnej warstwy', 'warn'); return null; }
  if (L.locked) { if (!silent) toast('Warstwa jest zablokowana', 'warn'); return null; }
  if (!L.visible) { if (!silent) toast('Warstwa jest ukryta', 'warn'); return null; }
  return L;
}

/* ===== Historia ===== */
function snap(d) {
  return { w: d.width, h: d.height, activeId: d.activeId, layers: d.layers.map(l => Object.assign({}, l)) };
}
function restore(d, s) {
  const sizeChanged = d.width !== s.w || d.height !== s.h;
  d.width = s.w; d.height = s.h;
  d.layers = s.layers.map(l => Object.assign({}, l));
  d.activeId = s.activeId;
  if (sizeChanged) { setSelection(d, null); d.composite = newCanvas(s.w, s.h); }
  d.needsComposite = true;
}
function pushHistory(d, entry) {
  entry.id = uid();
  d.history.splice(d.hIndex + 1);
  d.history.push(entry);
  const lim = Math.max(5, App.settings.historyLimit | 0);
  while (d.history.length > lim) { d.history.shift(); }
  d.hIndex = d.history.length - 1;
}
function currentStateId(d) { return d.hIndex >= 0 ? d.history[d.hIndex].id : 0; }
function isDirty(d) { return currentStateId(d) !== d.savedId; }

function docAction(name, fn) {
  const d = App.cur;
  if (!d) return;
  commitTool();
  const before = snap(d);
  const r = fn(d);
  if (r === false) return;
  const after = snap(d);
  pushHistory(d, { name, undo() { restore(d, before); }, redo() { restore(d, after); } });
  afterChange(d);
}
function applyCanvasTo(d, id, src) {
  const L = d.layers.find(x => x.id === id);
  if (!L) return;
  const g = L.canvas.getContext('2d');
  resetCtx(g);
  g.clearRect(0, 0, L.canvas.width, L.canvas.height);
  g.drawImage(src, 0, 0);
  d.needsComposite = true;
}
/* Zmiana pikseli warstwy w miejscu. fn(ctx, canvas) */
function pixelAction(name, L, fn, d = App.cur) {
  const before = cloneCanvas(L.canvas);
  const g = L.canvas.getContext('2d');
  g.save();
  const r = fn(g, L.canvas);
  g.restore();
  resetCtx(g);
  if (r === false) return;
  pushPixelHistory(d, L, before, name);
}
function pushPixelHistory(d, L, before, name) {
  const after = cloneCanvas(L.canvas);
  const id = L.id;
  pushHistory(d, { name, undo() { applyCanvasTo(d, id, before); }, redo() { applyCanvasTo(d, id, after); } });
  afterChange(d);
}
function undo() {
  const d = App.cur;
  if (!d) return;
  commitTool(true);
  if (d.hIndex < 0) return;
  d.history[d.hIndex].undo();
  d.hIndex--;
  afterChange(d);
}
function redo() {
  const d = App.cur;
  if (!d) return;
  commitTool(true);
  if (d.hIndex >= d.history.length - 1) return;
  d.hIndex++;
  d.history[d.hIndex].redo();
  afterChange(d);
}
function jumpHistory(idx) {
  const d = App.cur;
  if (!d) return;
  commitTool(true);
  while (d.hIndex > idx) { d.history[d.hIndex].undo(); d.hIndex--; }
  while (d.hIndex < idx) { d.hIndex++; d.history[d.hIndex].redo(); }
  afterChange(d);
}
function afterChange(d) {
  if (!d) return;
  d.needsComposite = true;
  if (!d.layers.find(l => l.id === d.activeId) && d.layers.length) d.activeId = d.layers[d.layers.length - 1].id;
  requestRender();
  if (d === App.cur) refreshUI();
}
function refreshUI() {
  updateLayersPanel();
  updateHistoryPanel();
  updateTabs();
  updateTitle();
  updateStatus();
}
function commitTool(cancel) {
  const t = App.tool;
  if (t && t.cancel) t.cancel(!cancel);
}

/* ===== Zaznaczenie (maska w kanale alfa) ===== */
function setSelection(d, mask) {
  if (!mask) { d.sel = null; d.selPath = null; d.selBounds = null; requestRender(); updateStatus(); return; }
  const W = d.width, H = d.height;
  const data = mask.getContext('2d').getImageData(0, 0, W, H).data;
  const m = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1, any = false;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (data[i * 4 + 3] >= 128) {
        m[i] = 1; any = true;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      } else if (data[i * 4 + 3] > 0 && !any) {
        // częściowo zaznaczone piksele też liczą się do obszaru
      }
    }
  }
  if (!any) {
    // być może całe zaznaczenie jest „miękkie” (wtapianie) – sprawdź dowolną alfę
    let soft = false;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) { soft = true; break; }
    if (!soft) { setSelection(d, null); return; }
    const b = alphaBounds(mask);
    x0 = b.x; y0 = b.y; x1 = b.x + b.w - 1; y1 = b.y + b.h - 1;
  }
  const p = new Path2D();
  const ax = Math.max(0, x0 - 1), bx = Math.min(W, x1 + 2), ay = Math.max(0, y0 - 1), by = Math.min(H, y1 + 2);
  for (let y = ay; y <= by; y++) {
    let run = -1;
    for (let x = ax; x <= bx; x++) {
      let e = false;
      if (x < W) {
        const a = y > 0 && y - 1 < H ? m[(y - 1) * W + x] : 0;
        const b = y < H ? m[y * W + x] : 0;
        e = a !== b;
      }
      if (e) { if (run < 0) run = x; }
      else if (run >= 0) { p.moveTo(run, y); p.lineTo(x, y); run = -1; }
    }
  }
  for (let x = ax; x <= bx; x++) {
    let run = -1;
    for (let y = ay; y <= by; y++) {
      let e = false;
      if (y < H) {
        const a = x > 0 && x - 1 < W ? m[y * W + x - 1] : 0;
        const b = x < W ? m[y * W + x] : 0;
        e = a !== b;
      }
      if (e) { if (run < 0) run = y; }
      else if (run >= 0) { p.moveTo(x, run); p.lineTo(x, y); run = -1; }
    }
  }
  d.sel = mask;
  d.selPath = p;
  d.selBounds = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  requestRender();
  updateStatus();
}
function combineSelection(d, shape, mode) {
  if (!d.sel) {
    if (mode === 'new' || mode === 'add') setSelection(d, shape); else setSelection(d, null);
    return;
  }
  if (mode === 'new') { setSelection(d, shape); return; }
  const m = cloneCanvas(d.sel);
  const g = m.getContext('2d');
  g.globalCompositeOperation = mode === 'add' ? 'source-over' : mode === 'subtract' ? 'destination-out' : 'destination-in';
  g.drawImage(shape, 0, 0);
  setSelection(d, m);
}
function maskFromBits(bits, W, H) {
  const c = newCanvas(W, H);
  const img = new ImageData(W, H);
  const u = new Uint32Array(img.data.buffer);
  for (let i = 0; i < bits.length; i++) if (bits[i]) u[i] = 0xffffffff;
  putData(c, img);
  return c;
}
function selectAll() {
  const d = App.cur; if (!d) return;
  const m = newCanvas(d.width, d.height);
  const g = m.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height);
  setSelection(d, m);
}
function deselect() { const d = App.cur; if (d) setSelection(d, null); }
function invertSelection() {
  const d = App.cur; if (!d) return;
  const m = newCanvas(d.width, d.height);
  const g = m.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height);
  if (d.sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0); }
  setSelection(d, m);
}
function selectionFromLayer(L) {
  const d = App.cur; if (!d || !L) return;
  setSelection(d, cloneCanvas(L.canvas));
}
function featherSelection(r) {
  const d = App.cur; if (!d || !d.sel || r <= 0) return;
  const m = newCanvas(d.width, d.height);
  const g = m.getContext('2d'); g.filter = `blur(${r}px)`; g.drawImage(d.sel, 0, 0);
  setSelection(d, m);
}
function growSelection(px) {
  const d = App.cur; if (!d || !d.sel || !px) return;
  const W = d.width, H = d.height;
  const m = newCanvas(W, H);
  const g = m.getContext('2d');
  g.filter = `blur(${Math.abs(px) / 2}px)`;
  g.drawImage(d.sel, 0, 0);
  const img = g.getImageData(0, 0, W, H);
  const thr = px > 0 ? 20 : 235;
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > thr ? 255 : 0;
  g.filter = 'none';
  g.putImageData(img, 0, 0);
  setSelection(d, m);
}
/* Kopia źródła przycięta maską zaznaczenia */
function maskedCopy(src, d) {
  const c = cloneCanvas(src);
  if (d.sel) { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(d.sel, 0, 0); }
  return c;
}
/* Mieszanie oryginału z wynikiem wg maski (dla korekt) */
function blendByMask(orig, out, maskData) {
  const o = orig.data, r = out.data, m = maskData.data;
  for (let i = 0; i < r.length; i += 4) {
    const a = m[i + 3] / 255;
    if (a >= 1) continue;
    if (a <= 0) { r[i] = o[i]; r[i + 1] = o[i + 1]; r[i + 2] = o[i + 2]; r[i + 3] = o[i + 3]; continue; }
    r[i] = o[i] + (r[i] - o[i]) * a;
    r[i + 1] = o[i + 1] + (r[i + 1] - o[i + 1]) * a;
    r[i + 2] = o[i + 2] + (r[i + 2] - o[i + 2]) * a;
    r[i + 3] = o[i + 3] + (r[i + 3] - o[i + 3]) * a;
  }
}

/* ===== Kompozycja ===== */
function composite(d, target = d.composite, includeLive = true) {
  const g = target.getContext('2d');
  resetCtx(g);
  g.clearRect(0, 0, target.width, target.height);
  const live = includeLive ? d.live : null;
  for (const L of d.layers) {
    if (!L.visible) continue;
    let src = L.canvas;
    if (live && live.layerId === L.id && live.mode === 'replace') src = live.canvas;
    g.globalAlpha = L.opacity;
    g.globalCompositeOperation = L.blend;
    g.drawImage(src, 0, 0);
    if (live && live.layerId === L.id && live.mode === 'above') {
      g.globalAlpha = live.opacity != null ? live.opacity : 1;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(live.canvas, live.x || 0, live.y || 0);
    }
  }
  resetCtx(g);
  return target;
}
function flatten(d) { return composite(d, newCanvas(d.width, d.height), false); }

/* ===== Widok ===== */
const view = { canvas: null, vp: null };
let _checker = null;
function checkerPattern(g) {
  if (!_checker) {
    const s = App.settings.checkerSize | 0 || 8;
    const c = newCanvas(s * 2, s * 2);
    const cg = c.getContext('2d');
    const light = App.settings.theme === 'light';
    cg.fillStyle = light ? '#ffffff' : '#c9c9c9'; cg.fillRect(0, 0, s * 2, s * 2);
    cg.fillStyle = light ? '#d9d9d9' : '#9b9b9b'; cg.fillRect(0, 0, s, s); cg.fillRect(s, s, s, s);
    _checker = c;
  }
  return g.createPattern(_checker, 'repeat');
}

let _raf = 0;
function requestRender() {
  if (_raf) return;
  _raf = requestAnimationFrame(() => {
    _raf = 0;
    for (const f of App.preRender) f();
    renderView();
  });
}
function markDirty(d = App.cur) { if (d) { d.needsComposite = true; requestRender(); } }

let antsPhase = 0;
setInterval(() => { if (App.cur && App.cur.selPath) { antsPhase = (antsPhase + 1) % 1000; requestRender(); } }, 110);

function renderView() {
  const cv = view.canvas, vp = view.vp;
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const cw = vp.clientWidth, ch = vp.clientHeight;
  const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  resetCtx(g);
  g.clearRect(0, 0, W, H);
  const d = App.cur;
  if (!d) return;
  if (!d.fitted && cw > 0) { fitView(d, true); d.fitted = true; }
  if (d.needsComposite) { composite(d); d.needsComposite = false; }
  const z = d.zoom, x0 = d.panX, y0 = d.panY, w = d.width * z, hh = d.height * z;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 18;
  g.fillStyle = checkerPattern(g);
  g.fillRect(x0, y0, w, hh);
  g.shadowBlur = 0; g.shadowColor = 'transparent';
  g.imageSmoothingEnabled = z < 1;
  g.imageSmoothingQuality = 'high';
  g.drawImage(d.composite, x0, y0, w, hh);
  g.imageSmoothingEnabled = true;

  if (z >= 8 && App.settings.pixelGrid) {
    const sx = Math.max(0, Math.floor(-x0 / z)), ex = Math.min(d.width, Math.ceil((cw - x0) / z));
    const sy = Math.max(0, Math.floor(-y0 / z)), ey = Math.min(d.height, Math.ceil((ch - y0) / z));
    g.beginPath();
    for (let x = sx; x <= ex; x++) { const px = Math.round(x0 + x * z) + 0.5; g.moveTo(px, y0 + sy * z); g.lineTo(px, y0 + ey * z); }
    for (let y = sy; y <= ey; y++) { const py = Math.round(y0 + y * z) + 0.5; g.moveTo(x0 + sx * z, py); g.lineTo(x0 + ex * z, py); }
    g.strokeStyle = 'rgba(128,128,128,.35)'; g.lineWidth = 1; g.stroke();
  }

  g.setTransform(dpr * z, 0, 0, dpr * z, dpr * x0, dpr * y0);
  if (d.selPath) {
    g.save();
    if (d.selOffset) g.translate(d.selOffset.x, d.selOffset.y);
    g.lineWidth = 1 / z;
    g.setLineDash([]); g.strokeStyle = '#fff'; g.stroke(d.selPath);
    g.setLineDash([4 / z, 4 / z]); g.lineDashOffset = -antsPhase / z; g.strokeStyle = '#000'; g.stroke(d.selPath);
    g.restore();
  }
  if (App.tool && App.tool.overlay) { g.save(); App.tool.overlay(g, z); g.restore(); }
  g.setLineDash([]);
}

function viewSize() { return { w: view.vp.clientWidth, h: view.vp.clientHeight }; }
function fitView(d = App.cur, noRender) {
  if (!d) return;
  const { w, h: vh } = viewSize();
  const z = Math.min((w - 60) / d.width, (vh - 60) / d.height, 1);
  d.zoom = Math.max(0.01, z);
  d.panX = Math.round((w - d.width * d.zoom) / 2);
  d.panY = Math.round((vh - d.height * d.zoom) / 2);
  if (!noRender) { requestRender(); updateStatus(); }
}
function setZoom(z, sx, sy) {
  const d = App.cur; if (!d) return;
  z = clamp(z, 0.01, 64);
  const { w, h: vh } = viewSize();
  if (sx == null) { sx = w / 2; sy = vh / 2; }
  const dx = (sx - d.panX) / d.zoom, dy = (sy - d.panY) / d.zoom;
  d.zoom = z;
  d.panX = sx - dx * z;
  d.panY = sy - dy * z;
  requestRender();
  updateStatus();
}
const ZOOM_STEPS = [0.01, 0.02, 0.03, 0.05, 0.0833, 0.125, 0.1667, 0.25, 0.333, 0.5, 0.667, 1, 1.5, 2, 3, 4, 5, 6, 8, 12, 16, 24, 32, 48, 64];
function zoomStep(dir, sx, sy) {
  const d = App.cur; if (!d) return;
  let z;
  if (dir > 0) z = ZOOM_STEPS.find(s => s > d.zoom * 1.001) || 64;
  else z = [...ZOOM_STEPS].reverse().find(s => s < d.zoom / 1.001) || 0.01;
  setZoom(z, sx, sy);
}
function screenToDoc(e) {
  const d = App.cur;
  const r = view.canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - d.panX) / d.zoom, y: (e.clientY - r.top - d.panY) / d.zoom };
}
