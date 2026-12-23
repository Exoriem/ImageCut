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

function openModal({ title, content, buttons = [], width, onClose, className, noPrimaryEnter }) {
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
  box.append(head, body);
  if (buttons.length) box.append(foot);
  overlay.append(box);
  $('#modal-root').append(overlay);
  Object.assign(api, {
    close, box, body, overlay, noPrimaryEnter,
    primary() { const i = buttons.findIndex(b => b.primary); if (i >= 0) foot.children[i].click(); },
    cancel() { close(false); },
  });
  Modal.stack.push(api);
  setTimeout(() => {
    const f = box.querySelector('[autofocus]') || box.querySelector('input[type=text],input[type=number],textarea,select');
    if (f) { f.focus(); if (f.select && f.tagName === 'INPUT') f.select(); }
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
};
function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
}
function iconEl(name, size) { const s = h('span', { class: 'ico', html: icon(name, size) }); return s; }
