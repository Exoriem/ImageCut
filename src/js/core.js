'use strict';
/* ===== Model dokumentu, warstwy, historia, zaznaczenie, renderowanie =====
   Zasada: kanwy warstw/masek/zaznaczeń są niezmienne – każda edycja tworzy nową kanwę.
   Dzięki temu historia to tylko płytkie kopie stanu, a pamięci podręczne można kluczować kanwą. */

const App = {
  docs: [], cur: null, tool: null, tools: {},
  fg: '#000000', bg: '#ffffff',
  settings: null, clip: null,
  spaceDown: false, altDown: false, panning: null, pointerDown: false, hover: null,
  preRender: [], snapLines: [], lastFilter: null,
};

const DEFAULT_SETTINGS = {
  lang: /^pl/i.test(navigator.language) ? 'pl' : 'en', // pierwsze uruchomienie: język Windows
  theme: 'dark', accent: '#2f7de1', historyLimit: 50, checkerSize: 8,
  jpgQuality: 92, pixelGrid: true, wheel: 'scroll', rev: 1, recent: [],
  rulers: false, guides: true, grid: false, gridSize: 50, snap: true, extras: true,
  autosave: 5, panels: {},
};

/* Ustawienia z wersji 2.1 i starszych: nazwy akcentów i motywów -> wspólna paleta (brand.js) */
const OLD_ACCENTS = { blue: '#2563eb', cyan: '#0e7490', green: '#15803d', olive: '#4d7c0f', amber: '#a16207', orange: '#c2410c', red: '#dc2626', pink: '#be185d', purple: '#9333ea', indigo: '#4f46e5', gray: '#64748b' };
function loadSettings() {
  try { const old = JSON.parse(localStorage.getItem('imagecut.settings') || '{}'); if (!old.rev) delete old.wheel; // wersja 1.0 zapisywała powiększanie kółkiem jako domyślne
    App.settings = Object.assign({}, DEFAULT_SETTINGS, old); }
  catch { App.settings = Object.assign({}, DEFAULT_SETTINGS); }
  const s = App.settings; if (s.theme === 'darker') s.theme = 'black';
  if (!Brand.isHex(s.accent)) s.accent = Brand.nearest(OLD_ACCENTS[s.accent]);
}
function saveSettings() {
  localStorage.setItem('imagecut.settings', JSON.stringify(App.settings));
  applyTheme();
}
function applyTheme() {
  LANG.set(App.settings.lang);
  Brand.apply({ theme: App.settings.theme, accent: App.settings.accent, after: () => { _checker = null; requestRender(); } });
}

let _uid = 1;
const uid = () => _uid++;

/* Kolejność i podział w menu trybów mieszania; null = separator */
const BLEND_MODES = [
  ['source-over', 'Zwykły'], ['dissolve', 'Rozpuszczanie'], null,
  ['darken', 'Ciemniej'], ['multiply', 'Mnożenie'], ['color-burn', 'Ściemnianie koloru'], ['linear-burn', 'Ściemnianie liniowe'], ['darker-color', 'Ciemniejszy kolor'], null,
  ['lighten', 'Jaśniej'], ['screen', 'Mnożenie odwrotności (Ekran)'], ['color-dodge', 'Rozjaśnianie koloru'], ['linear-dodge', 'Rozjaśnianie liniowe (Dodaj)'], ['lighter-color', 'Jaśniejszy kolor'], null,
  ['overlay', 'Nakładka'], ['soft-light', 'Łagodne światło'], ['hard-light', 'Ostre światło'], ['vivid-light', 'Jaskrawe światło'], ['linear-light', 'Światło liniowe'], ['pin-light', 'Światło punktowe'], ['hard-mix', 'Mieszanie ostre'], null,
  ['difference', 'Różnica'], ['exclusion', 'Wykluczenie'], ['subtract', 'Odejmij'], ['divide', 'Podziel'], null,
  ['hue', 'Barwa'], ['saturation', 'Nasycenie'], ['color', 'Kolor'], ['luminosity', 'Jasność'],
];
function blendOptions(sel, withPass) {
  sel.innerHTML = '';
  if (withPass) sel.append(h('option', { value: 'pass' }, 'Przenikanie'), h('hr'));
  BLEND_MODES.forEach(b => sel.append(b ? h('option', { value: b[0] }, b[1]) : h('hr')));
  return sel;
}

function createLayer(w, hgt, name) {
  return {
    id: uid(), name: name || Tx('Warstwa'), canvas: newCanvas(w, hgt), visible: true, opacity: 1, fill: 1, blend: 'source-over',
    locked: false, lockA: false, lockP: false, lockM: false, clip: false, parent: null, link: null, color: '',
    mask: null, maskOn: true, maskLink: true, fx: null, ext: null,
    text: null, shape: null, smart: null, fillc: null, adj: null, group: false, open: true,
  };
}
function createDoc(w, hgt, name) {
  return {
    id: uid(), name: name || Tx('Bez tytułu'), path: null, width: w, height: hgt, dpi: 72,
    layers: [], activeId: null, selIds: [], layerCounter: 0,
    sel: null, selPath: null, selBounds: null, lastSel: null, quick: null, editMask: false,
    guides: { v: [], h: [] }, channels: [], paths: [], work: null, viewChan: null,
    history: [], hIndex: -1, savedId: 0, baseName: 'Nowy dokument', snapshots: [], hbSource: 0,
    zoom: 1, panX: 0, panY: 0, rot: 0, fitted: false,
    composite: newCanvas(w, hgt), needsComposite: true, dirtyRect: null, live: null,
  };
}
function nextLayerName(d) { d.layerCounter = (d.layerCounter || 0) + 1; return Tx('Warstwa ') + d.layerCounter; }
function layerById(d, id) { return d.layers.find(l => l.id === id) || null; }
function activeLayer(d = App.cur) { return d ? layerById(d, d.activeId) : null; }
function layerIndex(d, id) { return d.layers.findIndex(l => l.id === id); }
function isDescendant(d, L, gid) { let p = L.parent; while (p != null) { if (p === gid) return true; const P = layerById(d, p); p = P ? P.parent : null; } return false; }
/* Warstwa wraz z zawartością grupy (ciągły blok, grupa leży nad swoimi dziećmi) */
function blockOf(d, L) { return L.group ? d.layers.filter(x => x === L || isDescendant(d, x, L.id)) : [L]; }
function selectedLayers(d = App.cur) {
  if (!d) return [];
  const s = new Set(d.selIds); s.add(d.activeId);
  return d.layers.filter(l => s.has(l.id));
}
/* Zaznaczone + połączone + zawartość grup, tylko warstwy z własnymi pikselami */
function affectedLayers(d = App.cur) {
  const out = new Set();
  selectedLayers(d).forEach(L => {
    blockOf(d, L).forEach(x => out.add(x));
    if (L.link) d.layers.filter(x => x.link === L.link).forEach(x => blockOf(d, x).forEach(y => out.add(y)));
  });
  return d.layers.filter(l => out.has(l));
}
function setActive(d, id, mode) {
  if (mode === 'toggle') {
    const cur = new Set(selectedLayers(d).map(l => l.id));
    if (cur.has(id) && cur.size > 1) { cur.delete(id); if (d.activeId === id) d.activeId = [...cur][cur.size - 1]; } else { cur.add(id); d.activeId = id; }
    d.selIds = [...cur];
  } else if (mode === 'range') {
    const a = layerIndex(d, d.activeId), b = layerIndex(d, id);
    d.selIds = d.layers.slice(Math.min(a, b), Math.max(a, b) + 1).map(l => l.id);
  } else { d.activeId = id; d.selIds = [id]; d.editMask = false; }
}
function insertLayer(d, L, aboveId) {
  const i = aboveId != null ? layerIndex(d, aboveId) : -1;
  if (i >= 0) {
    const A = d.layers[i];
    if (A.group && A.open) { L.parent = A.id; d.layers.splice(i, 0, L); }
    else { L.parent = A.parent; d.layers.splice(i + 1, 0, L); }
  } else d.layers.push(L);
  d.activeId = L.id; d.selIds = [L.id]; d.editMask = false;
}
function isPixelLayer(L) { return !L.group && !L.adj && !L.text && !L.shape && !L.smart && !L.fillc; }
function layerShown(d, L) { while (L) { if (!L.visible) return false; L = L.parent != null ? layerById(d, L.parent) : null; } return true; }
function warn(msg, silent) { if (!silent) toast(msg, 'warn'); return null; }

/* Cel edycji pikseli: warstwa, jej maska albo szybka maska */
function editTarget(silent) {
  const d = App.cur;
  if (!d) return null;
  if (d.quick) return { kind: 'quick', canvas: d.quick, L: null, d };
  const L = activeLayer(d);
  if (!L) return warn('Brak aktywnej warstwy', silent);
  if (L.locked) return warn('Warstwa jest zablokowana', silent);
  if (!layerShown(d, L)) return warn('Warstwa jest ukryta', silent);
  if (d.editMask && L.mask) return { kind: 'mask', canvas: L.mask, L, d };
  if (L.group) return warn('Zaznaczona jest grupa – wybierz warstwę', silent);
  if (L.adj) {
    if (L.mask) { d.editMask = true; updateLayersPanel(); return { kind: 'mask', canvas: L.mask, L, d }; }
    return warn('Warstwa dopasowania nie ma pikseli', silent);
  }
  if (L.lockP) return warn('Piksele warstwy są zablokowane', silent);
  if (!isPixelLayer(L)) {
    if (!silent) toastWithAction('To warstwa ' + (L.text ? 'tekstowa' : L.shape ? 'kształtu' : L.smart ? 'obiektu inteligentnego' : 'wypełnienia') + ' – trzeba ją zrasteryzować.', 'Rasteryzuj', () => LayerOps.rasterize());
    return null;
  }
  return { kind: 'layer', canvas: L.canvas, L, d };
}
function editableLayer(silent) { const t = editTarget(silent); return t ? t.L || activeLayer() : null; }
function setTargetCanvas(d, T, c) {
  if (T.kind === 'quick') { d.quick = c; return; }
  const L = layerById(d, T.L.id);
  if (!L) return;
  if (T.kind === 'mask') L.mask = c;
  else {
    if (L.lockA) { const g = c.getContext('2d'); resetCtx(g); g.globalCompositeOperation = 'destination-in'; g.drawImage(T.canvas, 0, 0); resetCtx(g); }
    L.canvas = c;
  }
}
function commitTarget(T, name, c) {
  const d = T.d, before = snap(d);
  setTargetCanvas(d, T, c);
  d.fade = { T, before: T.canvas, after: c, name };
  pushState(d, name, before);
}

/* ===== Historia ===== */
const SNAP_KEYS = ['width', 'height', 'dpi', 'activeId', 'layerCounter', 'sel', 'selPath', 'selBounds', 'guides', 'channels', 'paths', 'work', 'quick', 'editMask'];
function snap(d) {
  const s = { layers: d.layers.map(l => Object.assign({}, l)), selIds: d.selIds.slice() };
  SNAP_KEYS.forEach(k => { s[k] = d[k]; });
  return s;
}
function restore(d, s) {
  const sizeChanged = d.width !== s.width || d.height !== s.height;
  SNAP_KEYS.forEach(k => { d[k] = s[k]; });
  d.layers = s.layers.map(l => Object.assign({}, l));
  d.selIds = s.selIds.slice();
  if (sizeChanged) d.composite = newCanvas(d.width, d.height);
  d.live = null;
  d.needsComposite = true; d.dirtyRect = null;
}
const stateCanvases = s => { const o = []; for (const l of s.layers) { o.push(l.canvas); if (l.mask) o.push(l.mask); if (l.ext) o.push(l.ext.c); } if (s.sel) o.push(s.sel); return o; };
function pushState(d, name, before) {
  const after = snap(d);
  d.history.splice(d.hIndex + 1);
  const old = new Set(stateCanvases(before));
  const cost = stateCanvases(after).reduce((a, c) => a + (old.has(c) ? 0 : c.width * c.height * 4), 0);
  d.history.push({ id: uid(), name, before, after, cost });
  const lim = Math.max(5, App.settings.historyLimit | 0);
  let total = d.history.reduce((a, e) => a + e.cost, 0);
  while (d.history.length > lim || (total > 1.6e9 && d.history.length > 5)) total -= d.history.shift().cost;
  d.hIndex = d.history.length - 1;
  afterChange(d);
}
function currentStateId(d) { return d.hIndex >= 0 ? d.history[d.hIndex].id : 0; }
function isDirty(d) { return currentStateId(d) !== d.savedId; }

function docAction(name, fn) {
  const d = App.cur;
  if (!d) return;
  commitTool();
  const before = snap(d);
  if (fn(d) === false) { restore(d, before); requestRender(); return false; }
  pushState(d, name, before);
}
/* Zmiana na żywo (suwaki): liveEdit(fn) wiele razy, liveCommit(nazwa) raz na końcu */
let _liveBefore = null;
function liveEdit(fn) {
  const d = App.cur; if (!d) return;
  if (!_liveBefore || _liveBefore.d !== d) _liveBefore = { d, s: snap(d) };
  fn(d); markDirty(d);
}
function liveCommit(name) {
  if (!_liveBefore) return;
  const { d, s } = _liveBefore; _liveBefore = null;
  pushState(d, name, s);
}
/* fn(ctx, canvas) dostaje kopię pikseli celu edycji */
function pixelAction(name, _L, fn) {
  const T = editTarget();
  if (!T) return;
  const c = cloneCanvas(T.canvas), g = c.getContext('2d');
  const r = fn(g, c);
  resetCtx(g);
  if (r === false) return;
  commitTarget(T, name, c);
}
function undo() { const d = App.cur; if (!d) return; if (commitTool(true) === 'handled') return; if (d.hIndex < 0) return; restore(d, d.history[d.hIndex].before); d.hIndex--; afterChange(d); }
function redo() { const d = App.cur; if (!d) return; commitTool(true); if (d.hIndex >= d.history.length - 1) return; d.hIndex++; restore(d, d.history[d.hIndex].after); afterChange(d); }
function jumpHistory(idx) {
  const d = App.cur;
  if (!d || idx === d.hIndex) return;
  commitTool(true);
  if (idx < 0) { if (d.history.length) restore(d, d.history[0].before); } else restore(d, d.history[idx].after);
  d.hIndex = idx;
  afterChange(d);
}
function takeSnapshot(d, name) { d.snapshots.push({ name: name || 'Migawka ' + d.snapshots.length, state: snap(d) }); }
function afterChange(d) {
  if (!d) return;
  if (!layerById(d, d.activeId) && d.layers.length) { d.activeId = d.layers[d.layers.length - 1].id; d.selIds = [d.activeId]; }
  markDirty(d);
  if (d === App.cur) refreshUI();
}
function refreshUI() { updateLayersPanel(); updateHistoryPanel(); updateProps(); updateSidePanels(); updateTabs(); updateTitle(); updateStatus(); }
function commitTool(cancel) { const t = App.tool; if (t && t.cancel) return t.cancel(!cancel); }

/* ===== Zawartość poza kadrem =====
   L.canvas ma rozmiar dokumentu; L.ext = {c,x,y} przechowuje piksele wystające poza kadr. */
function fullContent(L, d) {
  if (!L.ext) return { c: L.canvas, x: 0, y: 0 };
  const e = L.ext;
  const x0 = Math.min(0, e.x), y0 = Math.min(0, e.y), x1 = Math.max(d.width, e.x + e.c.width), y1 = Math.max(d.height, e.y + e.c.height);
  const c = newCanvas(x1 - x0, y1 - y0), g = c.getContext('2d');
  g.drawImage(e.c, e.x - x0, e.y - y0);
  g.clearRect(-x0, -y0, L.canvas.width, L.canvas.height);
  g.drawImage(L.canvas, -x0, -y0);
  return { c, x: x0, y: y0 };
}
function setContent(L, w, hh, c, x, y) {
  x = Math.round(x); y = Math.round(y);
  const n = newCanvas(w, hh);
  n.getContext('2d').drawImage(c, x, y);
  L.canvas = n; L.ext = null;
  if (x < 0 || y < 0 || x + c.width > w || y + c.height > hh) {
    const b = contentBounds(c);
    if (b && (b.x + x < 0 || b.y + y < 0 || b.x + x + b.w > w || b.y + y + b.h > hh) && b.w * b.h < 1.2e8) {
      const e = newCanvas(b.w, b.h); e.getContext('2d').drawImage(c, -b.x, -b.y);
      L.ext = { c: e, x: b.x + x, y: b.y + y };
    }
  }
}
const _bounds = new WeakMap();
function contentBounds(c) { if (!_bounds.has(c)) _bounds.set(c, alphaBounds(c)); return _bounds.get(c); }
function fullBounds(L, d) { const f = fullContent(L, d), b = contentBounds(f.c); return b ? { x: b.x + f.x, y: b.y + f.y, w: b.w, h: b.h } : null; }
function unionBounds(list) {
  let r = null;
  list.forEach(b => { if (!b) return; if (!r) { r = Object.assign({}, b); return; } const x1 = Math.max(r.x + r.w, b.x + b.w), y1 = Math.max(r.y + r.h, b.y + b.h); r.x = Math.min(r.x, b.x); r.y = Math.min(r.y, b.y); r.w = x1 - r.x; r.h = y1 - r.y; });
  return r;
}

/* ===== Maski: nieprzezroczysta skala szarości (biel = widoczne) ===== */
function newMask(w, hh, color = '#ffffff') { const c = newCanvas(w, hh), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, hh); return c; }
function maskFromAlpha(sel, w, hh, invert) {
  const c = newMask(w, hh, invert ? '#ffffff' : '#000000'), t = newCanvas(w, hh), tg = t.getContext('2d');
  tg.drawImage(sel, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = invert ? '#000' : '#fff'; tg.fillRect(0, 0, w, hh);
  c.getContext('2d').drawImage(t, 0, 0);
  return c;
}
function lumToAlpha(c) {
  const hw = GPU.lumToAlpha(c); if (hw) return hw;
  const img = getData(c), a = img.data;
  for (let i = 0; i < a.length; i += 4) { a[i + 3] = (a[i] * 77 + a[i + 1] * 151 + a[i + 2] * 28) >> 8; a[i] = a[i + 1] = a[i + 2] = 255; }
  return dataToCanvas(img);
}
const _maskA = new WeakMap();
function maskAlpha(c) { if (!_maskA.has(c)) _maskA.set(c, lumToAlpha(c)); return _maskA.get(c); }

/* ===== Zaznaczenie (maska w kanale alfa) ===== */
function setSelection(d, mask, histName) {
  const before = histName ? snap(d) : null;
  const had = !!d.sel;
  if (d.sel) d.lastSel = { sel: d.sel };
  applySelection(d, mask);
  if (histName && (had || d.sel)) pushState(d, histName, before);
  else { requestRender(); updateStatus(); }
}
function applySelection(d, mask) {
  if (!mask) { d.sel = null; d.selPath = null; d.selBounds = null; return; }
  const W = d.width, H = d.height;
  const data = mask.getContext('2d').getImageData(0, 0, W, H).data;
  const m = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1, any = false;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (data[i * 4 + 3] >= 128) { m[i] = 1; any = true; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (!any) {
    const b = alphaBounds(mask);
    if (!b) { applySelection(d, null); return; }
    x0 = b.x; y0 = b.y; x1 = b.x + b.w - 1; y1 = b.y + b.h - 1;
    toast('Żaden piksel nie jest zaznaczony w ponad 50% – krawędź nie będzie widoczna');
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
}
function combineSelection(d, shape, mode, name = 'Zaznaczenie') {
  if (!d.sel) { setSelection(d, mode === 'new' || mode === 'add' ? shape : null, name); return; }
  if (mode === 'new') { setSelection(d, shape, name); return; }
  const m = cloneCanvas(d.sel), g = m.getContext('2d');
  g.globalCompositeOperation = mode === 'add' ? 'source-over' : mode === 'subtract' ? 'destination-out' : 'destination-in';
  g.drawImage(shape, 0, 0);
  setSelection(d, m, name);
}
function maskFromBits(bits, W, H) {
  const c = newCanvas(W, H), img = new ImageData(W, H), u = new Uint32Array(img.data.buffer);
  for (let i = 0; i < bits.length; i++) if (bits[i]) u[i] = 0xffffffff;
  putData(c, img);
  return c;
}
/* Lekkie wygładzenie krawędzi maski binarnej */
function antialiasMask(c) { const o = newCanvas(c.width, c.height), g = o.getContext('2d'); g.filter = 'blur(0.6px)'; g.drawImage(c, 0, 0); g.filter = 'none'; return o; }
function fullMask(d) { const m = newCanvas(d.width, d.height), g = m.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); return m; }
function selectAll() { const d = App.cur; if (d) setSelection(d, fullMask(d), 'Zaznacz wszystko'); }
function deselect() { const d = App.cur; if (d && d.sel) setSelection(d, null, 'Usuń zaznaczenie'); }
function reselect() { const d = App.cur; if (d && d.lastSel && d.lastSel.sel.width === d.width && d.lastSel.sel.height === d.height) setSelection(d, d.lastSel.sel, 'Zaznacz ponownie'); }
function invertSelection() {
  const d = App.cur; if (!d) return;
  const m = fullMask(d), g = m.getContext('2d');
  if (d.sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0); }
  setSelection(d, m, 'Odwrotność zaznaczenia');
}
function selectionFromLayer(L, mode = 'new', useMask) {
  const d = App.cur; if (!d || !L) return;
  combineSelection(d, useMask && L.mask ? cloneCanvas(maskAlpha(L.mask)) : cloneCanvas(L.canvas), mode, 'Wczytaj zaznaczenie');
}
function featherSelection(r) {
  const d = App.cur; if (!d || !d.sel || r <= 0) return;
  const m = newCanvas(d.width, d.height), g = m.getContext('2d'); g.filter = `blur(${r}px)`; g.drawImage(d.sel, 0, 0);
  setSelection(d, m, 'Wtapianie');
}
function growSelection(px) {
  const d = App.cur; if (!d || !d.sel || !px) return;
  setSelection(d, resizeAlpha(d.sel, px), px > 0 ? 'Rozszerzenie zaznaczenia' : 'Zwężenie zaznaczenia');
}
function borderSelection(px) {
  const d = App.cur; if (!d || !d.sel) return;
  const o = resizeAlpha(d.sel, px / 2), g = o.getContext('2d');
  g.globalCompositeOperation = 'destination-out'; g.drawImage(resizeAlpha(d.sel, -px / 2), 0, 0);
  setSelection(d, o, 'Obramowanie zaznaczenia');
}
function smoothSelection(r) {
  const d = App.cur; if (!d || !d.sel) return;
  const m = newCanvas(d.width, d.height), g = m.getContext('2d'); g.filter = `blur(${r / 1.5}px)`; g.drawImage(d.sel, 0, 0); g.filter = 'none';
  const img = getData(m), a = img.data;
  for (let i = 3; i < a.length; i += 4) a[i] = clamp((a[i] - 128) * Math.max(2, r) + 128, 0, 255);
  setSelection(d, dataToCanvas(img), 'Gładkie zaznaczenie');
}
/* Kopia źródła przycięta maską zaznaczenia */
function maskedCopy(src, d) {
  const c = cloneCanvas(src);
  if (d.sel) { const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(d.sel, 0, 0); }
  return c;
}
/* wynik = oryginał*(1-m) + zmiana*m, dokładnie także dla alfy */
function lerpCanvas(orig, changed, m, alpha = 1) {
  const c = cloneCanvas(orig), g = c.getContext('2d'), t = cloneCanvas(changed), tg = t.getContext('2d');
  tg.globalCompositeOperation = 'destination-in';
  if (m) tg.drawImage(m, 0, 0);
  if (alpha < 1) { tg.globalAlpha = alpha; tg.fillRect(0, 0, t.width, t.height); }
  g.globalAlpha = alpha; g.globalCompositeOperation = 'destination-out';
  if (m) g.drawImage(m, 0, 0); else g.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 1; g.globalCompositeOperation = 'lighter'; g.drawImage(t, 0, 0);
  resetCtx(g);
  return c;
}
function toggleQuickMask() {
  const d = App.cur; if (!d) return;
  commitTool();
  const before = snap(d);
  if (d.quick) { const q = d.quick; d.quick = null; applySelection(d, maskAlpha(q)); pushState(d, 'Wyjście z szybkiej maski', before); }
  else { d.quick = d.sel ? maskFromAlpha(d.sel, d.width, d.height) : newMask(d.width, d.height); applySelection(d, null); pushState(d, 'Szybka maska', before); }
}

/* ===== Kompozycja ===== */
const _pool = [];
function grab(w, hh) {
  for (let i = 0; i < _pool.length; i++) if (_pool[i].width === w && _pool[i].height === hh) { const c = _pool.splice(i, 1)[0], g = c.getContext('2d'); resetCtx(g); g.clearRect(0, 0, w, hh); return c; }
  return newCanvas(w, hh);
}
function drop(c) { if (c && _pool.length < 6) _pool.push(c); }

function composite(d, target = d.composite, useLive = true, R = null) {
  const g = target.getContext('2d');
  resetCtx(g);
  const cx = { d, W: d.width, H: d.height, live: useLive ? d.live : null, R: R || { x: 0, y: 0, w: d.width, h: d.height } };
  g.clearRect(cx.R.x, cx.R.y, cx.R.w, cx.R.h);
  renderStack(cx, d.layers.filter(l => l.parent == null), target);
  resetCtx(g);
  return target;
}
function flatten(d) { return composite(d, newCanvas(d.width, d.height), false); }
function renderLayers(d, list) { // spłaszcza wybrane warstwy (z najwyższego poziomu listy)
  const t = newCanvas(d.width, d.height), ids = new Set(list.map(l => l.id));
  renderStack({ d, W: d.width, H: d.height, live: null, R: { x: 0, y: 0, w: d.width, h: d.height } }, list.filter(l => !ids.has(l.parent)), t);
  return t;
}
function renderStack(cx, list, target) {
  for (let i = 0; i < list.length; i++) {
    const L = list[i], clips = [];
    if (!L.adj) while (i + 1 < list.length && list[i + 1].clip) clips.push(list[++i]);
    if (L.visible) drawNode(cx, L, target, clips);
    const lv = cx.live;
    if (lv && lv.mode === 'above' && (lv.layerId === L.id || clips.some(c => c.id === lv.layerId))) blendDraw(target.getContext('2d'), lv.canvas, lv.blend || 'source-over', lv.opacity != null ? lv.opacity : 1, cx.R);
  }
}
function rasterOf(cx, L) { // {c, own} – piksele z maską
  const lv = cx.live;
  let c = L.canvas, m = L.mask && L.maskOn ? L.mask : null, fresh = false;
  if (lv && lv.mode === 'multi' && lv.map.has(L.id)) { const e = lv.map.get(L.id); c = e.canvas || c; if (m && e.mask) m = e.mask; fresh = true; }
  else if (lv && lv.mode === 'replace' && lv.layerId === L.id) { if (lv.kind === 'mask') { if (m) m = lv.canvas; } else c = lv.canvas; fresh = true; }
  if (!m) return { c, own: false, fresh };
  if (!fresh) {
    const k = _masked.get(c);
    if (k && k.m === m) return { c: k.o, own: false, fresh };
  }
  const o = fresh ? grab(cx.W, cx.H) : newCanvas(cx.W, cx.H), g = o.getContext('2d');
  g.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(fresh && m !== L.mask ? lumToAlpha(m) : maskAlpha(m), 0, 0); resetCtx(g);
  if (!fresh) _masked.set(c, { m, o });
  return { c: o, own: fresh, fresh };
}
const _masked = new WeakMap(), _fxc = new WeakMap();
function hasFx(L) { return !!(L.fx && !L.fx.off && FX_LIST.some(k => L.fx[k] && L.fx[k].on)); }
function drawNode(cx, L, target, clips) {
  const g = target.getContext('2d'), R = cx.R;
  if (L.adj) { applyAdjLayer(cx, L, target); return; }
  let r;
  if (L.group) {
    const kids = cx.d.layers.filter(l => l.parent === L.id);
    const m = L.mask && L.maskOn ? (cx.live && cx.live.kind === 'mask' && cx.live.layerId === L.id ? lumToAlpha(cx.live.canvas) : maskAlpha(L.mask)) : null;
    if (L.blend === 'pass' && !clips.length && !hasFx(L)) {
      if (L.opacity >= 1 && !m) { renderStack(cx, kids, target); return; }
      const t = grab(cx.W, cx.H); t.getContext('2d').drawImage(target, 0, 0);
      renderStack(cx, kids, t);
      const o = lerpCanvas(target, t, m, L.opacity);
      resetCtx(g); g.clearRect(R.x, R.y, R.w, R.h); g.drawImage(o, R.x, R.y, R.w, R.h, R.x, R.y, R.w, R.h);
      drop(t); return;
    }
    const t = grab(cx.W, cx.H);
    renderStack(cx, kids, t);
    if (m) { const tg = t.getContext('2d'); resetCtx(tg); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(m, 0, 0); resetCtx(tg); }
    r = { c: t, own: true, fresh: true };
  } else r = rasterOf(cx, L);
  const mode = L.blend === 'pass' ? 'source-over' : L.blend;
  let body = r.c, bodyOwn = r.own, fillA = L.fill;
  if (hasFx(L)) {
    const key = JSON.stringify(L.fx) + L.fill;
    let P = !r.fresh && _fxc.get(r.c);
    if (!P || P.key !== key) { P = fxParts(r.c, L.fx, L.fill); P.key = key; if (!r.fresh) _fxc.set(r.c, P); }
    P.behind.forEach(b => blendDraw(g, b.c, b.blend, L.opacity, R));
    body = P.body; bodyOwn = false; fillA = 1;
  }
  if (clips.some(c => c.visible)) {
    const t = grab(cx.W, cx.H), tg = t.getContext('2d');
    tg.drawImage(body, 0, 0);
    for (const C of clips) {
      if (!C.visible) continue;
      if (C.adj) { applyAdjLayer(cx, C, t); continue; }
      let cr;
      if (C.group) { const q = grab(cx.W, cx.H); renderStack(cx, cx.d.layers.filter(l => l.parent === C.id), q); cr = { c: q, own: true }; } else cr = rasterOf(cx, C);
      const src = hasFx(C) ? fxParts(cr.c, C.fx, C.fill).body : cr.c, a = C.opacity * (hasFx(C) ? 1 : C.fill);
      if (C.blend === 'source-over' || C.blend === 'pass') { resetCtx(tg); tg.globalAlpha = a; tg.globalCompositeOperation = 'source-atop'; tg.drawImage(src, 0, 0); resetCtx(tg); }
      else {
        const q = grab(cx.W, cx.H), qg = q.getContext('2d');
        qg.drawImage(src, 0, 0); qg.globalCompositeOperation = 'destination-in'; qg.drawImage(r.c, 0, 0); resetCtx(qg);
        blendDraw(tg, q, C.blend, a, R); drop(q);
      }
      if (cr.own) drop(cr.c);
    }
    blendDraw(g, t, mode, L.opacity * fillA, R); drop(t);
  } else blendDraw(g, body, mode, L.opacity * fillA, R);
  if (bodyOwn) drop(r.c); else if (r.own) drop(r.c);
}
function applyAdjLayer(cx, L, target) {
  const g = target.getContext('2d'), R = cx.R;
  if (R.w < 1 || R.h < 1) return;
  const hw = GPU.adjust(target, R, L.adj.type, L.adj.p), t = grab(cx.W, cx.H), tg = t.getContext('2d');
  if (hw) tg.drawImage(hw, 0, 0, R.w, R.h, R.x, R.y, R.w, R.h);
  else {
    const src = g.getImageData(R.x, R.y, R.w, R.h), out = new ImageData(R.w, R.h);
    ADJ[L.adj.type].process(src, out, L.adj.p, { x: R.x, y: R.y });
    tg.putImageData(out, R.x, R.y);
  }
  const lv = cx.live;
  if (L.mask && L.maskOn) { tg.globalCompositeOperation = 'destination-in'; tg.drawImage(lv && lv.kind === 'mask' && lv.layerId === L.id ? lumToAlpha(lv.canvas) : maskAlpha(L.mask), 0, 0); resetCtx(tg); }
  const a = L.opacity * L.fill;
  if (L.blend === 'source-over') { resetCtx(g); g.globalAlpha = a; g.globalCompositeOperation = 'source-atop'; g.drawImage(t, R.x, R.y, R.w, R.h, R.x, R.y, R.w, R.h); resetCtx(g); }
  else blendDraw(g, t, L.blend, a, R);
  drop(t);
}

/* ===== Widok ===== */
const view = { canvas: null, vp: null };
let _checker = null;
function checkerPattern(g, z) {
  if (!_checker) {
    const s = App.settings.checkerSize | 0 || 8, c = newCanvas(s * 2, s * 2), cg = c.getContext('2d');
    cg.fillStyle = '#ffffff'; cg.fillRect(0, 0, s * 2, s * 2);
    cg.fillStyle = '#cccccc'; cg.fillRect(0, 0, s, s); cg.fillRect(s, s, s, s);
    _checker = c;
  }
  const p = g.createPattern(_checker, 'repeat');
  p.setTransform(new DOMMatrix().scale(1 / z));
  return p;
}

/* Gotowe pomniejszenia (1/2, 1/4, 1/8…), dzięki którym przesuwanie i lupa nie przeliczają całego obrazu.
   R = zmieniony obszar, null = cały obraz, undefined = bez zmian */
const _mips = new WeakMap();
function mipFor(src, scale, R) {
  let M = _mips.get(src);
  if (!M) _mips.set(src, M = { lv: [], ok: 0 });
  let n = 0; while (scale * 2 ** (n + 1) <= 1 && Math.min(src.width, src.height) >> (n + 1) > 0) n++;
  if (R === null) M.ok = 0;
  for (let i = 1, p = src; i <= Math.max(n, R ? M.ok : 0); i++) {
    const w = Math.ceil(p.width / 2), hh = Math.ceil(p.height / 2), c = M.lv[i] || (M.lv[i] = newCanvas(w, hh)), g = c.getContext('2d'), known = i <= M.ok;
    if (R) { const x = R.x >> 1, y = R.y >> 1; R = { x, y, w: Math.min(w, Math.ceil((R.x + R.w) / 2)) - x, h: Math.min(hh, Math.ceil((R.y + R.h) / 2)) - y }; }
    if (!known || R) {
      const q = known ? R : { x: 0, y: 0, w, h: hh };
      if (q.w > 0 && q.h > 0) { g.imageSmoothingQuality = 'low'; g.clearRect(q.x, q.y, q.w, q.h); g.drawImage(p, q.x * 2, q.y * 2, q.w * 2, q.h * 2, q.x, q.y, q.w, q.h); }
      if (!known) M.ok = i;
    }
    p = c;
  }
  return n ? { c: M.lv[n], k: 2 ** n } : { c: src, k: 1 };
}
function drawView(g, img, scale, R) {
  if (scale >= 1) { if (R !== undefined) _mips.delete(img); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0); return; }
  const m = mipFor(img, scale, R);
  g.imageSmoothingQuality = 'low'; g.drawImage(m.c, 0, 0, m.c.width * m.k, m.c.height * m.k);
}
let _quickKey = null;

let _raf = 0;
function requestRender() {
  if (_raf) return;
  _raf = requestAnimationFrame(() => { _raf = 0; for (const f of App.preRender) f(); renderView(); });
}
function markDirty(d = App.cur, rect) {
  if (!d) return;
  if (!rect) d.dirtyRect = null;
  else if (!d.needsComposite) d.dirtyRect = Object.assign({}, rect);
  else if (d.dirtyRect) d.dirtyRect = unionBounds([d.dirtyRect, rect]);
  d.needsComposite = true;
  requestRender();
}
/* Fragmentaryczne odświeżanie jest poprawne tylko bez stylów na malowanej warstwie i jej grupach */
function partialOk(d, L) { while (L) { if (hasFx(L)) return false; L = L.parent != null ? layerById(d, L.parent) : null; } return !d.layers.some(l => l.blend === 'dissolve'); }
function ensureComposite(d) {
  if (!d.needsComposite) return;
  let R = d.dirtyRect;
  if (R) { const x = clamp(Math.floor(R.x), 0, d.width), y = clamp(Math.floor(R.y), 0, d.height); R = { x, y, w: clamp(Math.ceil(R.x + R.w), 0, d.width) - x, h: clamp(Math.ceil(R.y + R.h), 0, d.height) - y }; }
  if (!R || (R.w > 0 && R.h > 0)) {
    composite(d, d.composite, true, R);
    // widok może odświeżyć kilka zmian naraz, dlatego obszary się sumują
    d.viewDirty = !R || d.viewDirty === null ? null : unionBounds([d.viewDirty, R]);
  }
  d.needsComposite = false; d.dirtyRect = null;
}

let antsPhase = 0;
setInterval(() => { if (App.cur && App.cur.selPath) { antsPhase = (antsPhase + 1) % 1000; requestRender(); } }, 110);

function channelCanvas(src, ch) {
  const img = getData(src), a = img.data, k = { r: 0, g: 1, b: 2, a: 3 }[ch];
  for (let i = 0; i < a.length; i += 4) { const v = a[i + k]; a[i] = a[i + 1] = a[i + 2] = v; if (k === 3) a[i + 3] = 255; }
  return dataToCanvas(img);
}
function viewTransform(g, d, dpr = window.devicePixelRatio || 1) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.translate(d.panX, d.panY); if (d.rot) g.rotate(d.rot); g.scale(d.zoom, d.zoom);
}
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
  if (!d.fitted && cw > 0) { fitView(d, true); d.fitted = true; updateStatus(); updateTabs(); }
  clampView(d);
  const recomposed = d.needsComposite;
  ensureComposite(d);
  const z = d.zoom;
  viewTransform(g, d, dpr);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14;
  g.fillStyle = checkerPattern(g, z);
  g.fillRect(0, 0, d.width, d.height);
  g.shadowBlur = 0; g.shadowColor = 'transparent';
  g.imageSmoothingEnabled = z < 1 || (!!d.rot && z < 4);
  let img = d.composite;
  const px = z * dpr, dirty = d.viewDirty; d.viewDirty = undefined;
  if (d.viewChan) { if (recomposed || !d._chan || d._chanK !== d.viewChan) { d._chan = channelCanvas(d.composite, d.viewChan); d._chanK = d.viewChan; } img = d._chan; }
  if (d.viewAlpha) img = d.viewAlpha;
  const M = d.viewMask && activeLayer(d) && activeLayer(d).mask;
  if (M) img = d.live && d.live.kind === 'mask' ? d.live.canvas : M;
  if (img !== d.composite) { if (dirty !== undefined) _mips.delete(d.composite); drawView(g, img, px, M && d.live && d.live.kind === 'mask' ? null : undefined); }
  else drawView(g, img, px, dirty);
  if (d.quick) {
    const fresh = _quickKey !== d.quick || (d.live && d.live.kind === 'quick');
    if (fresh) {
    const t = temp('quickOv', d.width, d.height), tg = t.getContext('2d');
    tg.fillStyle = '#f00'; tg.fillRect(0, 0, d.width, d.height); tg.globalCompositeOperation = 'destination-out';
    tg.drawImage(d.live && d.live.kind === 'quick' ? lumToAlpha(d.live.canvas) : maskAlpha(d.quick), 0, 0);
    _quickKey = d.live && d.live.kind === 'quick' ? null : d.quick;
    }
    g.globalAlpha = 0.5; drawView(g, _temps.quickOv, px, fresh ? null : undefined); g.globalAlpha = 1;
  }
  g.imageSmoothingEnabled = true;
  const S = App.settings;
  const lines = (step, style) => {
    const c = [[0, 0], [cw, 0], [0, ch], [cw, ch]].map(q => viewToDoc(d, q[0], q[1]));
    const sx = Math.max(0, Math.floor(Math.min(...c.map(q => q.x)) / step)), ex = Math.min(d.width / step, Math.ceil(Math.max(...c.map(q => q.x)) / step));
    const sy = Math.max(0, Math.floor(Math.min(...c.map(q => q.y)) / step)), ey = Math.min(d.height / step, Math.ceil(Math.max(...c.map(q => q.y)) / step));
    g.beginPath();
    for (let x = sx; x <= ex; x++) { g.moveTo(x * step, sy * step); g.lineTo(x * step, Math.min(d.height, ey * step)); }
    for (let y = sy; y <= ey; y++) { g.moveTo(sx * step, y * step); g.lineTo(Math.min(d.width, ex * step), y * step); }
    g.strokeStyle = style; g.lineWidth = 1 / z; g.stroke();
  };
  if (z >= 8 && S.pixelGrid) lines(1, 'rgba(128,128,128,.35)');
  if (S.extras) {
    if (S.grid && S.gridSize * z > 4) lines(S.gridSize, 'rgba(120,120,120,.55)');
    if (S.guides) {
      const far = 1e5; g.beginPath();
      d.guides.v.forEach(x => { g.moveTo(x, -far); g.lineTo(x, far); }); d.guides.h.forEach(y => { g.moveTo(-far, y); g.lineTo(far, y); });
      g.strokeStyle = '#00e5ff'; g.lineWidth = 1 / z; g.stroke();
    }
    if (d.selPath && !d.hideSel) {
      g.save();
      if (d.selOffset) g.translate(d.selOffset.x, d.selOffset.y);
      g.lineWidth = 1 / z;
      g.setLineDash([]); g.strokeStyle = '#fff'; g.stroke(d.selPath);
      g.setLineDash([4 / z, 4 / z]); g.lineDashOffset = -antsPhase / z; g.strokeStyle = '#000'; g.stroke(d.selPath);
      g.restore();
    }
    drawPathOverlay(g, z, d);
    if (App.tool && App.tool.id === 'move' && TO.move.controls && !MV.st) drawMoveControls(g, z, d);
  }
  const el = viewElements(d);
  if (el.length > 1) { // płótno poza ekranem: pokaż ramki warstw, które z niego wystają
    const q = viewShift(d, el[0], cw, ch);
    if (q.x || q.y) { g.beginPath(); el.slice(1).forEach(b => g.rect(b.x, b.y, b.w, b.h)); g.setLineDash([6 / z, 4 / z]); g.strokeStyle = '#1473e6'; g.lineWidth = 1.5 / z; g.stroke(); g.setLineDash([]); }
  }
  if (App.snapLines.length) {
    g.beginPath(); App.snapLines.forEach(s => { if (s.v != null) { g.moveTo(s.v, -1e5); g.lineTo(s.v, 1e5); } else { g.moveTo(-1e5, s.h); g.lineTo(1e5, s.h); } });
    g.strokeStyle = '#ff2bd6'; g.lineWidth = 1 / z; g.stroke();
  }
  if (App.tool && App.tool.overlay) { g.save(); App.tool.overlay(g, z); g.restore(); }
  g.setLineDash([]);
  drawRulers(d);
  updateNavigator(d);
}

function viewSize() { return { w: view.vp.clientWidth, h: view.vp.clientHeight }; }
function docToView(d, x, y) { const c = Math.cos(d.rot), s = Math.sin(d.rot); return { x: d.panX + (x * c - y * s) * d.zoom, y: d.panY + (x * s + y * c) * d.zoom }; }
function viewToDoc(d, sx, sy) { const c = Math.cos(d.rot), s = Math.sin(d.rot), x = (sx - d.panX) / d.zoom, y = (sy - d.panY) / d.zoom; return { x: x * c + y * s, y: -x * s + y * c }; }
/* ---- Granice widoku: na ekranie zawsze zostaje fragment płótna albo widocznej warstwy, która poza nie wystaje ---- */
const VIEW_KEEP = 40;
function viewElements(d) {
  const o = [{ x: 0, y: 0, w: d.width, h: d.height }];
  for (const L of d.layers) if (L.ext && layerShown(d, L)) o.push({ x: L.ext.x, y: L.ext.y, w: L.ext.c.width, h: L.ext.c.height });
  return o;
}
/* Najmniejsze przesunięcie widoku, po którym prostokąt b (dokument) wystaje na ekran o VIEW_KEEP px lub cały, gdy jest mniejszy */
function viewShift(d, b, w, vh) {
  const P = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(q => docToView(d, q[0], q[1]));
  const r = App.settings.rulers ? 18 : 0, V = [[r, r], [w, r], [w, vh], [r, vh]], ax = [[1, 0], [0, 1]]; let sx = 0, sy = 0;
  if (d.rot) ax.push([Math.cos(d.rot), Math.sin(d.rot)], [-Math.sin(d.rot), Math.cos(d.rot)]);
  for (let it = 0; it < 12; it++) {
    let best = 0, bx = 0, by = 0;
    for (const [ux, uy] of ax) {
      const e = P.map(q => (q.x + sx) * ux + (q.y + sy) * uy), v = V.map(q => q[0] * ux + q[1] * uy), e0 = Math.min(...e), e1 = Math.max(...e), v0 = Math.min(...v), v1 = Math.max(...v), need = Math.min(VIEW_KEEP, e1 - e0, v1 - v0);
      const lo = v0 + need - e1, hi = e0 - (v1 - need), k = lo > hi ? lo : -hi;
      if (Math.max(lo, hi) > best + 0.01) { best = Math.max(lo, hi); bx = ux * k; by = uy * k; }
    }
    if (!best) break; sx += bx; sy += by;
  }
  return { x: sx, y: sy };
}
function clampView(d) {
  const { w, h: vh } = viewSize(); if (w < 60 || vh < 60) return;
  let m = null; for (const b of viewElements(d)) { const q = viewShift(d, b, w, vh); if (!q.x && !q.y) return; if (!m || Math.hypot(q.x, q.y) < Math.hypot(m.x, m.y)) m = q; }
  d.panX += m.x; d.panY += m.y;
}
/* Najmniejsze powiększenie: dłuższy bok obrazu ma co najmniej 100 px na ekranie (mały obraz – 100%) */
const minZoom = d => clamp(100 / Math.max(d.width, d.height), 0.01, 1);
function centerOn(d, p, sx, sy) { const q = docToView(d, p.x, p.y); d.panX += sx - q.x; d.panY += sy - q.y; }
function fitView(d = App.cur, noRender, fill) {
  if (!d) return;
  const { w, h: vh } = viewSize(), r = App.settings.rulers ? 18 : 0;
  const a = (w - 40 - r) / d.width, b = (vh - 40 - r) / d.height;
  d.rot = 0;
  d.zoom = clamp(fill ? Math.max(a, b) : Math.min(a, b, noRender ? 1 : 32), 0.01, 64);
  d.panX = Math.round((w + r - d.width * d.zoom) / 2);
  d.panY = Math.round((vh + r - d.height * d.zoom) / 2);
  if (!noRender) { requestRender(); updateStatus(); }
}
function setZoom(z, sx, sy) {
  const d = App.cur; if (!d) return;
  const { w, h: vh } = viewSize();
  if (sx == null) { sx = w / 2; sy = vh / 2; }
  const p = viewToDoc(d, sx, sy);
  d.zoom = clamp(z, Math.min(minZoom(d), Math.max(d.zoom, 0.01)), 64);
  centerOn(d, p, sx, sy);
  requestRender(); updateStatus();
}
function setRotation(a) {
  const d = App.cur; if (!d) return;
  const { w, h: vh } = viewSize(), p = viewToDoc(d, w / 2, vh / 2);
  d.rot = a; centerOn(d, p, w / 2, vh / 2);
  requestRender();
}
const ZOOM_STEPS = [0.01, 0.02, 0.03, 0.05, 0.0833, 0.125, 0.1667, 0.25, 0.333, 0.5, 0.667, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 32, 64];
function zoomStep(dir, sx, sy) {
  const d = App.cur; if (!d) return;
  setZoom(dir > 0 ? ZOOM_STEPS.find(s => s > d.zoom * 1.001) || 64 : [...ZOOM_STEPS].reverse().find(s => s < d.zoom / 1.001) || 0.01, sx, sy);
}
function screenToDoc(e) {
  const r = view.canvas.getBoundingClientRect();
  return viewToDoc(App.cur, e.clientX - r.left, e.clientY - r.top);
}

/* ===== Przyciąganie ===== */
function snapTargets(exclude) {
  const d = App.cur, S = App.settings, v = [], hh = [];
  if (!S.snap) return { v, h: hh };
  v.push(0, d.width / 2, d.width); hh.push(0, d.height / 2, d.height);
  if (S.guides && S.extras) { v.push(...d.guides.v); hh.push(...d.guides.h); }
  if (exclude) d.layers.forEach(L => {
    if (exclude.has(L.id) || !L.visible || L.group || L.adj) return;
    const b = contentBounds(L.canvas);
    if (b && !(b.w === d.width && b.h === d.height)) { v.push(b.x, b.x + b.w / 2, b.x + b.w); hh.push(b.y, b.y + b.h / 2, b.y + b.h); }
  });
  return { v, h: hh };
}
function snapValue(vals, list, gridOn) {
  const d = App.cur, tol = 6 / d.zoom, S = App.settings;
  let best = null;
  vals.forEach(x => {
    list.forEach(t => { const k = t - x; if (Math.abs(k) <= tol && (!best || Math.abs(k) < Math.abs(best.k))) best = { k, t }; });
    if (gridOn && S.snap && S.grid && S.extras) { const t = Math.round(x / S.gridSize) * S.gridSize, k = t - x; if (Math.abs(k) <= tol && (!best || Math.abs(k) < Math.abs(best.k))) best = { k, t }; }
  });
  return best;
}
/* Przyciąga punkt; zwraca nowy punkt i ustawia linie podpowiedzi */
function snapPoint(p, e) {
  App.snapLines = [];
  if (!App.settings.snap || (e && e.ctrlKey)) return p;
  const T = snapTargets(), a = snapValue([p.x], T.v, true), b = snapValue([p.y], T.h, true);
  if (a) App.snapLines.push({ v: a.t }); if (b) App.snapLines.push({ h: b.t });
  return { x: p.x + (a ? a.k : 0), y: p.y + (b ? b.k : 0) };
}
function snapBox(b, T) {
  App.snapLines = [];
  const x = snapValue([b.x, b.x + b.w / 2, b.x + b.w], T.v, true), y = snapValue([b.y, b.y + b.h / 2, b.y + b.h], T.h, true);
  if (x) App.snapLines.push({ v: x.t }); if (y) App.snapLines.push({ h: y.t });
  return { dx: x ? x.k : 0, dy: y ? y.k : 0 };
}
