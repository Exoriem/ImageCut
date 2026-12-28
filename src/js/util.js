'use strict';
/* ===== Ogólne narzędzia, kolory, komponenty UI ===== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  let value;
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'value') value = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'disabled' || k === 'selected') e[k] = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : String(c));
  }
  if (value !== undefined) e.value = value;
  return e;
}

/* Okna plików Windows: tytuł i nazwy typów w wybranym języku */
const _dlg = o => ({ ...o, title: Tx(o.title), filters: o.filters && o.filters.map(f => ({ ...f, name: Tx(f.name) })) });
const Dlg = { open: o => api.openDialog(_dlg(o)), save: o => api.saveDialog(_dlg(o)) };

/* ---- Canvas ---- */
function newCanvas(w, hgt) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(hgt));
  return c;
}
function cloneCanvas(src) {
  const c = newCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
function getData(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height); }
function putData(c, d) { c.getContext('2d').putImageData(d, 0, 0); }
function dataToCanvas(d) { const c = newCanvas(d.width, d.height); putData(c, d); return c; }
function resetCtx(g) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.filter = 'none';
  g.imageSmoothingEnabled = true;
}

const _temps = {};
function temp(key, w, hgt) {
  w = Math.max(1, Math.round(w)); hgt = Math.max(1, Math.round(hgt));
  let c = _temps[key];
  if (!c) c = _temps[key] = newCanvas(w, hgt);
  if (c.width !== w || c.height !== hgt) { c.width = w; c.height = hgt; }
  else { const g = c.getContext('2d'); resetCtx(g); g.clearRect(0, 0, w, hgt); }
  return c;
}

function canvasToBlob(c, type = 'image/png', quality) {
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Nie udało się zakodować obrazu'))), type, quality));
}
async function canvasToBytes(c, type, quality) {
  const b = await canvasToBlob(c, type, quality);
  return new Uint8Array(await b.arrayBuffer());
}
function bytesToBase64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

/* Obszar nieprzezroczystych pikseli */
function alphaBounds(c, threshold = 0) {
  const P = c.width * c.height > 250000 ? GPU.alphaProfile(c) : null;
  if (P) {
    const lim = a => { let i = 0, j = a.length - 1; while (i <= j && a[i] <= threshold) i++; while (j > i && a[j] <= threshold) j--; return [i, j]; };
    const [a, b] = lim(P.cols), [e, f] = lim(P.rows);
    return a > b ? null : { x: a, y: e, w: b - a + 1, h: f - e + 1 };
  }
  const { width: W, height: H, data } = getData(c);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    let row = y * W * 4;
    for (let x = 0; x < W; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/* ---- Kolory ---- */
function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const n = parseInt(hex, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let hh = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
    hh /= 6;
  }
  return [hh, s, l];
}
function hue2rgb(p, q, t) {
  if (t < 0) t += 1; if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hslToRgb(hh, s, l) {
  if (s === 0) { const v = l * 255; return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, hh + 1 / 3) * 255, hue2rgb(p, q, hh) * 255, hue2rgb(p, q, hh - 1 / 3) * 255];
}

function rgbToHsv(r, g, b) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), d = M - Math.min(r, g, b); let hh = 0; if (d) hh = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [hh * 60, M ? d / M * 100 : 0, M * 100]; }
function hsvToRgb(hh, s, v) { s /= 100; v /= 100; const f = n => { const k = (n + hh / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; }; return [f(5), f(3), f(1)]; }
function rgbToCmyk(r, g, b) { const k = 1 - Math.max(r, g, b) / 255; return k >= 1 ? [0, 0, 0, 100] : [1 - r / 255, 1 - g / 255, 1 - b / 255].map(c => Math.round((c - k) / (1 - k) * 100)).concat(Math.round(k * 100)); }
function parseHex(v) { v = v.trim().replace(/^#?/, '#'); return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? rgbToHex(...Object.values(hexToRgb(v))) : null; }

/* ---- Toast ---- */
function toast(msg, type = 'info', ms = 2600) {
  const t = h('div', { class: 'toast ' + type }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/* ---- Busy overlay ---- */
function busy(on, text = 'Przetwarzanie…') {
  let b = $('#busy');
  if (on) { b.querySelector('span').textContent = text; b.classList.add('on'); }
  else b.classList.remove('on');
}
function nextFrame() { return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }

/* ---- Modale ---- */
const Modal = { stack: [], get open() { return this.stack.length > 0; }, get top() { return this.stack[this.stack.length - 1]; } };

function openModal({ title, content, buttons = [], width, onClose, className, noPrimaryEnter, bare }) {
  const overlay = h('div', { class: 'modal-overlay' });
  const box = h('div', { class: 'modal ' + (className || ''), style: width ? { width: width + 'px' } : null });
  let closed = false;
  const api = {};
  function close(result) {
    if (closed) return;
    closed = true;
    overlay.remove();
    const i = Modal.stack.indexOf(api);
    if (i >= 0) Modal.stack.splice(i, 1);
    if (onClose) onClose(result);
  }
  const head = h('div', { class: 'modal-head' }, h('span', null, title),
    h('button', { class: 'icon-btn modal-x', title: 'Zamknij', onclick: () => close(false) }, '✕'));
  const body = h('div', { class: 'modal-body' }, content);
  const foot = h('div', { class: 'modal-foot' });
  buttons.forEach(b => {
    const btn = h('button', {
      class: 'btn ' + (b.primary ? 'primary ' : '') + (b.danger ? 'danger ' : '') + (b.left ? 'left' : ''),
      onclick: async () => {
        if (b.action) { const r = await b.action(); if (r === false) return; }
        if (b.keepOpen) return;
        close(b.value !== undefined ? b.value : !!b.primary);
      },
    }, b.label);
    foot.append(btn);
  });
  if (bare) box.append(bare); // własny układ okna, bez nagłówka i stopki
  else { box.append(head, body); if (buttons.length) box.append(foot); }
  overlay.append(box);
  $('#modal-root').append(overlay);
  head.addEventListener('pointerdown', e => { // przeciąganie okna
    if (e.target.closest('button') || e.button) return;
    const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    Object.assign(box.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', margin: 0 });
    head.setPointerCapture(e.pointerId);
    const mv = m => { box.style.left = clamp(m.clientX - dx, 60 - r.width, innerWidth - 60) + 'px'; box.style.top = clamp(m.clientY - dy, 0, innerHeight - 36) + 'px'; };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', () => head.removeEventListener('pointermove', mv), { once: true });
  });
  Object.assign(api, {
    close, box, body, overlay, noPrimaryEnter,
    primary() { const i = buttons.findIndex(b => b.primary); if (i >= 0) foot.children[i].click(); else if (bare) bare.querySelector('.b-foot .primary').click(); },
    cancel() { close(false); },
  });
  Modal.stack.push(api);
  setTimeout(() => {
    const f = box.querySelector('[autofocus]') || box.querySelector('input[type=text],input[type=number],textarea,select');
    if (bare) bare.focus();
    else if (f) { f.focus(); if (f.select && f.tagName === 'INPUT') f.select(); }
  }, 30);
  return api;
}

function confirmDialog(message, { title = 'Potwierdź', ok = 'OK', cancel = 'Anuluj', danger = false } = {}) {
  return new Promise(res => {
    openModal({
      title, width: 420,
      content: h('p', { class: 'confirm-msg' }, message),
      buttons: [{ label: cancel, value: false }, { label: ok, primary: true, danger, value: true }],
      onClose: r => res(!!r),
    });
  });
}

/* Trzy opcje: 'save' | 'discard' | false */
function saveChangesDialog(name) {
  return new Promise(res => {
    openModal({
      title: 'Niezapisane zmiany', width: 460,
      content: h('p', { class: 'confirm-msg' }, `Dokument „${name}” ma niezapisane zmiany. Czy zapisać projekt przed zamknięciem?`),
      buttons: [
        { label: 'Anuluj', value: false },
        { label: 'Nie zapisuj', danger: true, value: 'discard' },
        { label: 'Zapisz', primary: true, value: 'save' },
      ],
      onClose: r => res(r === true ? 'save' : r),
    });
  });
}

function promptDialog(title, label, value = '') {
  return new Promise(res => {
    const inp = h('input', { type: 'text', value, autofocus: true, class: 'wide' });
    openModal({
      title, width: 400,
      content: h('div', { class: 'form' }, h('label', { class: 'field' }, h('span', null, label), inp)),
      buttons: [{ label: 'Anuluj', value: null }, { label: 'OK', primary: true, action: () => { res(inp.value); } }],
      onClose: r => { if (r !== true) res(null); },
    });
  });
}

/* ---- Suwak z polem liczbowym ---- */
function slider({ label, min, max, step = 1, value, unit = '', onInput, onChange, className }) {
  const def = value;
  const range = h('input', { type: 'range', min, max, step, value });
  const num = h('input', { type: 'number', min, max, step, value, class: 'num' });
  const wrap = h('div', { class: 'slider-row ' + (className || '') },
    h('label', { title: 'Podwójne kliknięcie suwaka przywraca wartość domyślną' }, label), range, num,
    unit ? h('span', { class: 'unit' }, unit) : null);
  const fire = (v, final) => { if (onInput) onInput(v); if (final && onChange) onChange(v); };
  range.addEventListener('input', () => { num.value = range.value; fire(+range.value, false); });
  range.addEventListener('change', () => fire(+range.value, true));
  num.addEventListener('input', () => {
    if (num.value === '' || isNaN(+num.value)) return;
    const v = clamp(+num.value, min, max); range.value = v; fire(v, false);
  });
  num.addEventListener('change', () => { const v = clamp(+num.value || 0, min, max); num.value = v; range.value = v; fire(v, true); });
  range.addEventListener('dblclick', () => { range.value = def; num.value = def; fire(def, true); });
  wrap.get = () => clamp(+num.value || 0, min, max);
  wrap.set = v => { range.value = v; num.value = v; };
  wrap.reset = () => { wrap.set(def); };
  return wrap;
}

function field(label, input, extra) {
  return h('label', { class: 'field' }, h('span', null, label), input, extra || null);
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function basename(p) { return (p || '').split(/[\\/]/).pop(); }
function stripExt(n) { return n.replace(/\.[^.]+$/, ''); }
function extOf(n) { const m = /\.([^.\\/]+)$/.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
function dirname(p) { const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')); return i >= 0 ? p.slice(0, i) : ''; }

/* ---- Ikony (SVG) ---- */
const ICONS = {
  move: '<path d="M12 2v20M2 12h20"/><path d="M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
  marquee: '<rect x="3.5" y="5" width="17" height="14" rx="1" stroke-dasharray="3 2.4"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7" stroke-dasharray="3 2.4"/>',
  lasso: '<path d="M7.5 17.5C4 16 2.5 13 4 9.8 5.6 6.4 10 4.5 14.5 5c4.5.5 6.8 3.3 5.8 6.4-1 3-5.2 4.8-9.3 4.6"/><path d="M8.5 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 19.5c-.5 1.5.5 2.5 2 2.5"/>',
  wand: '<path d="M3 21L14 10"/><path d="M12.5 8.5l3 3"/><path d="M17 2.5v3M17 10.5v3M20.5 6H23.5M10.5 6h3M19.5 3.5l-1.5 1.5M19.5 10.5L18 9"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  eyedrop: '<path d="M2.5 21.5l1-4L13 8l3 3-9.5 9.5z"/><path d="M13 8l3.5-3.5a2.1 2.1 0 0 1 3 3L16 11"/><path d="M12 7l5 5"/>',
  brush: '<path d="M19.5 2.5l2 2-9.5 9.5-2-2z"/><path d="M9 13c-2.5-.3-4.5 1.3-4.8 3.8C4 18.6 3 19.8 2 20.5c3 1 6.6.4 8-1.6 1-1.4.8-3.3-1-5.9z"/>',
  eraser: '<path d="M7 21h13"/><path d="M4.5 15.5l9.6-9.6a2 2 0 0 1 2.8 0l2.7 2.7a2 2 0 0 1 0 2.8L12 19H8z"/><path d="M9 11l5 5"/>',
  clone: '<path d="M9.5 3h5v4.5L14 12h4.5a2 2 0 0 1 2 2v3h-17v-3a2 2 0 0 1 2-2H10l-.5-4.5z"/><path d="M4 21h16"/>',
  fill: '<path d="M18 11.5L10.5 4 3 11.5l7.5 7.5z"/><path d="M4.5 12h13"/><path d="M20.5 15s2 2.6 2 4a2 2 0 0 1-4 0c0-1.4 2-4 2-4z"/>',
  gradient: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M11 3v18" opacity=".35"/><path d="M15 3v18M19 3v18" opacity=".8"/>',
  text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  shape: '<rect x="3" y="3" width="11" height="11" rx="1"/><circle cx="16" cy="16" r="5.5"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  zoom: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6M11 8v6"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.6 4.8-1.4"/>',
  lock: '<rect x="4.5" y="11" width="15" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4.5" y="11" width="15" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dup: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  merge: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  reset: '<rect x="3" y="3" width="9" height="9" fill="currentColor"/><rect x="12" y="12" width="9" height="9"/>',
  github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.4 6.4-1.5 6.4-6.8a5.3 5.3 0 0 0-1.5-3.7 4.9 4.9 0 0 0-.1-3.7s-1.2-.4-3.9 1.4a13.3 13.3 0 0 0-7 0C6.3 1.9 5.1 2.3 5.1 2.3A4.9 4.9 0 0 0 5 6a5.3 5.3 0 0 0-1.5 3.7c0 5.3 3.3 6.4 6.4 6.8a3.4 3.4 0 0 0-.9 2.6V23"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>', check: '<path d="M4 12.5l5.5 5.5L20 6.5"/>', transform: '<rect x="5" y="5" width="14" height="14"/><path d="M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4z" fill="currentColor"/>',
  row: '<path d="M3 12h18" stroke-dasharray="3 2.4"/><path d="M12 5v3M12 16v3"/>', col: '<path d="M12 3v18" stroke-dasharray="3 2.4"/><path d="M5 12h3M16 12h3"/>',
  plasso: '<path d="M8 17L3 8l9-4 9 5-4 7-6-3z"/><path d="M8 17c-1 1-1 3 1 4"/>', mlasso: '<path d="M8 17L3 8l9-4 9 5-4 7-6-3z"/><path d="M6 15v5M10 15v5M6 20a2 2 0 0 0 4 0" stroke-width="2.4"/>',
  object: '<path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4"/><path d="M8 7l8 5-3.5 1L15 17l-2 1-2-4-2.5 2z" fill="currentColor"/>', qsel: '<path d="M20 3l1.5 1.5-8 8-2-2z"/><path d="M11 11c-2 0-3.5 1-3.7 3-.1 1.3-.8 2-1.5 2.4 2.2.8 4.8.4 5.8-1 .8-1.1.6-2.5-.6-4.4z"/><ellipse cx="9" cy="15" rx="7.5" ry="6" stroke-dasharray="2.4 2.2"/>',
  pcrop: '<path d="M4 20L7 5l11 3 2 12z"/><path d="M5.5 12.5l13.5 1M12 6.5L11.5 20" opacity=".6"/>', ruler: '<path d="M3 16L16 3l5 5L8 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
  spot: '<path d="M4.5 14.5l10-10a3.5 3.5 0 0 1 5 5l-10 10a3.5 3.5 0 0 1-5-5z"/><path d="M9 10l5 5"/><path d="M3 5a4 4 0 0 1 4-3" stroke-dasharray="2 2"/>', heal: '<path d="M4.5 14.5l10-10a3.5 3.5 0 0 1 5 5l-10 10a3.5 3.5 0 0 1-5-5z"/><path d="M9 10l5 5M12 7l5 5"/><path d="M12 11.9v.1M10.6 13.4v.1M13.4 13.4v.1" stroke-width="2.4"/>', patch: '<path d="M5 6h3a2 2 0 1 1 4 0h6v5a2 2 0 1 0 0 4v5H5z"/>', redeye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M19 2v5M16.5 4.5h5"/>',
  pencil: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>', recolor: '<path d="M18.5 3l2 2-7 7-2-2z"/><path d="M11 11c-2 0-4 1-4 3.2 0 1.5-1 2.3-1.8 2.8 2.6.8 5.4.3 6.5-1.3.9-1.2.7-2.8-.7-4.7z"/><path d="M3 8a4 4 0 0 1 6-3M9 2v3H6"/>',
  patstamp: '<path d="M9.5 3h5v4L14 11h4a2 2 0 0 1 2 2v3H4v-3a2 2 0 0 1 2-2h4L9.5 7z"/><path d="M4 20h3M10 20h3M16 20h4"/>', histbrush: '<path d="M20 3l1.5 1.5-8 8-2-2z"/><path d="M11 11.5c-2 0-3.5 1-3.7 3-.1 1.3-.8 2-1.5 2.4 2.2.8 4.8.4 5.8-1 .8-1.1.6-2.5-.6-4.4z"/><path d="M3 9a7 7 0 0 1 9-5M3 4v5h5"/>',
  bgerase: '<path d="M4.5 15.5l9.6-9.6a2 2 0 0 1 2.8 0l2.7 2.7a2 2 0 0 1 0 2.8L12 19H8z"/><path d="M9 11l5 5M3 4l5 5M3 9V4h5"/>', magice: '<path d="M4.5 16.5l8.6-8.6a2 2 0 0 1 2.8 0l2.7 2.7a2 2 0 0 1 0 2.8L12 20H8z"/><path d="M9 12l5 5M5 3v4M3 5h4M20 2v3M18.5 3.5h3"/>',
  blurt: '<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.500 10 12 3 12 3z"/>', sharpt: '<path d="M12 3l8 17H4z"/>', smudge: '<path d="M9 13V5a1.8 1.800 0 0 1 3.600 0v6l4.500 1a3 3 0 0 1 2.400 3.200L19 21H10l-4.500-5.500a1.700 1.700 0 0 1 2.500-2.200z"/><path d="M3 4c1-1 2.500 1 3.500 0" opacity=".7"/>',
  dodge: '<circle cx="10" cy="9" r="6"/><path d="M14 13.500l6.500 7"/>', burn: '<path d="M6 12c0-3 2-3 2-5a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0c2 1 3 3.500 3 6 0 4-3 5-3 9H8c0-3-2-4-2-8z"/><path d="M12 7v3M9 14a3 3 0 0 0 5 0"/>', sponge: '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 11v.1M12 14v.1M15.500 11v.1M8.500 14.500v.1M12 10.200v.1" stroke-width="2.600"/>',
  pen: '<path d="M12 3l5 9-3 7h-4l-3-7z"/><path d="M12 3v8M8.500 22h7"/><circle cx="12" cy="12.500" r="1.500"/>', fpen: '<path d="M14 3l4 7-2.500 6h-3l-2.500-6z"/><path d="M14 3v6M3 21c3-6 5 1 8-3"/>', addanchor: '<path d="M10 4l4.500 8-2.500 6H8l-2.500-6z"/><path d="M10 4v7M7 21h6M19 4v6M16 7h6"/>', delanchor: '<path d="M10 4l4.500 8-2.500 6H8l-2.500-6z"/><path d="M10 4v7M7 21h6M16 7h6"/>', convert: '<path d="M4 19L12 5l8 14"/>',
  textmask: '<path d="M4 8V4h16v4h-5V8h-1v10h2v3H8v-3h2V8H9v0z" stroke-dasharray="2.600 2"/>', psel: '<path d="M7 3l11 11h-6l3 6-2.500 1.200-3-6L7 19z" fill="currentColor"/>', dsel: '<path d="M7 3l11 11h-6l3 6-2.500 1.200-3-6L7 19z"/>',
  rect: '<rect x="3" y="6" width="18" height="12"/>', rrect: '<rect x="3" y="6" width="18" height="12" rx="4.500"/>', ellipseS: '<ellipse cx="12" cy="12" rx="9" ry="7"/>', triangle: '<path d="M12 4l9 16H3z"/>', polygon: '<path d="M12 3l9 6.500-3.500 10.500h-11L3 9.500z"/>', line: '<path d="M4 20L20 4"/>', custom: '<path d="M12 20S3 14.500 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 14.500 12 20 12 20z"/>',
  rotatev: '<path d="M4 12a8 8 0 1 0 2.500-5.800"/><path d="M4 3v5h5"/>', zoomout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6"/>',
  selnew: '<rect x="5" y="5" width="14" height="14"/>', seladd: '<path d="M4 4h10v6h6v10H10v-6H4z" fill="currentColor" fill-opacity=".350"/>', selsub: '<path d="M4 4h10v6h-4v4H4z" fill="currentColor" fill-opacity=".350"/><path d="M14 10h6v10H10v-6" stroke-dasharray="2 2"/>', selint: '<rect x="4" y="4" width="10" height="10" stroke-dasharray="2 2"/><rect x="10" y="10" width="10" height="10" stroke-dasharray="2 2"/><rect x="10" y="10" width="4" height="4" fill="currentColor"/>',
  glin: '<rect x="4" y="6" width="16" height="12"/><path d="M8 6v12" stroke-width="4"/>', grad2: '<rect x="4" y="5" width="16" height="14"/><circle cx="12" cy="12" r="3.500" fill="currentColor"/>', gang: '<rect x="4" y="5" width="16" height="14"/><path d="M12 12V5h8v7z" fill="currentColor"/>', gref: '<rect x="4" y="6" width="16" height="12"/><path d="M12 6v12" stroke-width="4"/>', gdia: '<rect x="4" y="5" width="16" height="14"/><path d="M12 8l4 4-4 4-4-4z" fill="currentColor"/>',
  al: '<path d="M4 3v18"/><path d="M8 6h12v4H8zM8 14h7v4H8z" fill="currentColor"/>', ar: '<path d="M20 3v18"/><path d="M4 6h12v4H4zM9 14h7v4H9z" fill="currentColor"/>', ac: '<path d="M12 3v18"/><path d="M5 6h14v4H5zM8 14h8v4H8z" fill="currentColor"/>', at: '<path d="M3 4h18"/><path d="M6 8h4v12H6zM14 8h4v7h-4z" fill="currentColor"/>', ab: '<path d="M3 20h18"/><path d="M6 4h4v12H6zM14 9h4v7h-4z" fill="currentColor"/>', am: '<path d="M3 12h18"/><path d="M6 5h4v14H6zM14 8h4v8h-4z" fill="currentColor"/>', dh: '<path d="M4 4v16M20 4v16"/><path d="M10 7h4v10h-4z" fill="currentColor"/>', dv: '<path d="M4 4h16M4 20h16"/><path d="M7 10h10v4H7z" fill="currentColor"/>',
  txl: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', txc: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', txr: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>', txj: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
  brushset: '<path d="M4 4h9M17 4h3M4 12h3M11 12h9M4 20h9M17 20h3"/><path d="M15 2v4M9 10v4M15 18v4"/>', char: '<path d="M3 19L8.500 5 14 19M5 14h7"/><path d="M18 5v14"/>', para: '<path d="M12 4v16M17 4v16M19 4H10a4.500 4.500 0 0 0 0 9h2"/>', navigator: '<rect x="3" y="5" width="18" height="14"/><rect x="8" y="8" width="7" height="6" stroke="#e5484d"/>', histogram: '<path d="M3 20h18M4 20V14l3-3 3 4 3-10 3 8 2-2 2 5v4" fill="currentColor" fill-opacity=".400"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.1"/>', history: '<path d="M4 12a8 8 0 1 0 2.500-5.800M4 3v5h5M12 8v5l3 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', levels: '<path d="M3 17h18M5 17v-5M8 17V8M11 17V5M14 17v-7M17 17v-3"/><path d="M6 21l1.500-2 1.500 2zM15 21l1.500-2 1.500 2z" fill="currentColor"/>', curve: '<rect x="3" y="3" width="18" height="18"/><path d="M4 20C12 19 10 6 20 4"/>', exposure: '<rect x="3" y="3" width="18" height="18"/><path d="M21 3L3 21M7 6v5M4.500 8.500h5M14 16h5"/>', vibrance: '<path d="M3 5h18l-9 15z"/>', hue: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9.500h18M3 14.500h18"/><path d="M8 4v5.500M15 9.500v5M10 14.500V20" stroke-width="2.600"/>', balance: '<path d="M12 4v16M8 20h8M4 7h16"/><path d="M1.500 14L4 7l2.500 7a2.500 2.500 0 0 1-5 0zM17.500 14L20 7l2.500 7a2.500 2.500 0 0 1-5 0z"/>', bw: '<rect x="3" y="4" width="18" height="16"/><path d="M12 4h9v16h-9z" fill="currentColor"/>', camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>', mixer: '<circle cx="12" cy="8.500" r="5"/><circle cx="8.500" cy="14.500" r="5"/><circle cx="15.500" cy="14.500" r="5"/>', lut: '<rect x="3" y="3" width="18" height="18"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>', invert: '<rect x="3" y="4" width="18" height="16"/><path d="M12 8a4 4 0 0 1 0 8z" fill="currentColor"/><circle cx="12" cy="12" r="4"/>', poster: '<rect x="3" y="4" width="18" height="16"/><path d="M4 19v-4h5v-4h5V8h6"/>', threshold: '<rect x="3" y="4" width="18" height="16"/><path d="M4 19l5-6 4 2 7-9v13z" fill="currentColor"/>', selective: '<rect x="3" y="4" width="18" height="16"/><path d="M3 4l18 16M21 4L3 20"/>',
  adj: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>', mask: '<rect x="3" y="5" width="18" height="14"/><circle cx="12" cy="12" r="4" fill="currentColor"/>', newlayer: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>', lockA: '<rect x="4" y="4" width="16" height="16"/><path d="M4 4h5.300v5.300H4zM14.600 4H20v5.300h-5.400zM9.300 9.300h5.300v5.300H9.300zM4 14.600h5.300V20H4zM14.600 14.600H20V20h-5.400z" fill="currentColor"/>', clip: '<path d="M16 4v9H7M11 9l-4 4 4 4"/>', chan: '<path d="M4 6h12v12H4z"/><path d="M8 6V3h12v12h-4"/>', path: '<path d="M5 18C5 8 19 16 19 6"/><rect x="3" y="16" width="4" height="4" fill="currentColor"/><rect x="17" y="4" width="4" height="4" fill="currentColor"/>', selload: '<circle cx="12" cy="12" r="8" stroke-dasharray="3 2.400"/>', fillc: '<circle cx="12" cy="12" r="8" fill="currentColor"/>', strokec: '<circle cx="12" cy="12" r="7.500" stroke-width="3"/>', snapshot: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>', chev: '<path d="M9 6l6 6-6 6"/>', chevd: '<path d="M6 9l6 6 6-6"/>', smart: '<path d="M14 3H6v18h12V7z"/><path d="M10 12h4v4h-4z" fill="currentColor"/>', quick: '<rect x="3" y="5" width="18" height="14"/><circle cx="12" cy="12" r="4" stroke-dasharray="2 2"/>', screen: '<rect x="3" y="4" width="18" height="13"/><path d="M8 21h8"/>', dup2: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
};
function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
}

/* ---- Kursory narzędzi: dokładny znacznik w miejscu kliknięcia + ikona narzędzia u góry po prawej ----
   Całość mieści się w 32×32 px, bo większych kursorów Chromium nie pokazuje przy krawędzi okna. */
const CUR_MARKS = { // [x, y punktu wskazującego, ciemny rysunek, jasny obrys pod nim]
  target: [8, 23, 'M8.5 16v4M8.5 27v4M1 23.5h4M12 23.5h4M8 23.5h1'], // próbkowanie koloru: celownik z punktem
  cross: [8, 23, 'M8.5 18v11M3 23.5h11'], // początek obszaru
  dot: [8, 23, 'M8 23.5h1M12 23.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0z'], // rysowanie od ręki
  node: [8, 23, 'M8 23.5h1M5.5 20.5h6v6h-6z'], // punkt ścieżki
  row: [8, 23, 'M1 23.5h15M8.5 20v2M8.5 25v2'], col: [8, 23, 'M8.5 16v15M5 23.5h2M10 23.5h2'],
  ibeam: [8, 23, 'M8.5 17v13M5.5 16.5h2l1 1 1-1h2M5.5 30.5h2l1-1 1 1h2M7 26.5h3'],
  arrow: [3, 12, 'M3.5 12.5v13l3-2.800 2 4.800 2.200-1-2-4.700h4.300z', '#111'], arrowW: [3, 12, 'M3.5 12.5v13l3-2.800 2 4.800 2.200-1-2-4.700h4.300z', '#fff'],
};
const cursorIcon = (name, at) => { const p = ICONS[name] || '', bold = p.replace(/ (stroke-width|stroke-dasharray|opacity|fill-opacity)="[^"]*"/g, ''); return `<svg xmlns="http://www.w3.org/2000/svg" ${at} width="17" height="17" viewBox="-1 -1 26 26" fill="none" stroke-linecap="round" stroke-linejoin="round"><g color="#fff" stroke="#fff" stroke-width="5.500">${bold}</g><g color="#111" stroke="#111" stroke-width="2">${p}</g></svg>`; };
const _cursors = {}, _cursorImgs = {};
function toolCursor(mark, name) {
  const key = mark + '|' + name; if (_cursors[key]) return _cursors[key];
  const [x, y, path, fill] = CUR_MARKS[mark], svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none"><path d="${path}" stroke="#fff" stroke-width="3" stroke-linejoin="round" stroke-opacity=".950"/><path d="${path}" stroke="#111" fill="${fill || 'none'}"/>${cursorIcon(name, 'x="15" y="0"')}</svg>`;
  return (_cursors[key] = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fill ? 'default' : mark === 'ibeam' ? 'text' : 'crosshair'}`);
}
/* Pędzle mają okrąg rozmiaru rysowany na kanwie – ikona stoi przy jego krawędzi, żeby nie zasłaniać malowanego miejsca */
function drawBrushCursor(g, X, Y, r, name) {
  let im = _cursorImgs[name]; if (!im) { im = _cursorImgs[name] = new Image(); im.onload = () => requestRender(); im.src = 'data:image/svg+xml,' + encodeURIComponent(cursorIcon(name, '')); }
  const m = g.getTransform(), k = window.devicePixelRatio || 1, x = (m.a * X + m.c * Y + m.e) / k, y = (m.b * X + m.d * Y + m.f) / k, R = r * Math.hypot(m.a, m.b) / k, o = clamp(R * 0.71 + 1, 6, 64);
  g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1;
  if (R >= 6) { g.fillStyle = '#fff'; g.fillRect(x - 1.5, y - 1.5, 3, 3); g.fillStyle = '#111'; g.fillRect(x - 0.5, y - 0.5, 1, 1); }
  if (im.complete && im.naturalWidth) g.drawImage(im, Math.round(x + o), Math.round(y - o - 17), 17, 17);
  g.restore();
}
function iconEl(name, size) { const s = h('span', { class: 'ico', html: icon(name, size) }); return s; }
