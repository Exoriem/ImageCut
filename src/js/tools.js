'use strict';
/* ===== Narzędzia ===== */

const TO_DEFAULTS = {
  move: { autoSelect: false },
  marquee: { mode: 'new' }, ellipse: { mode: 'new' }, lasso: { mode: 'new' },
  wand: { mode: 'new', tolerance: 32, contiguous: true, allLayers: false },
  crop: {},
  eyedrop: { sample: 1, allLayers: true },
  brush: { size: 20, hardness: 80, opacity: 100 },
  eraser: { size: 30, hardness: 80, opacity: 100 },
  clone: { size: 40, hardness: 50, opacity: 100, aligned: true, allLayers: false },
  fill: { tolerance: 32, contiguous: true, allLayers: false, opacity: 100 },
  gradient: { type: 'linear', mode: 'fgbg', opacity: 100 },
  text: { family: 'Segoe UI', size: 48, bold: false, italic: false, align: 'left', outline: 0, shadow: false },
  shape: { type: 'rect', style: 'fill', width: 4, newLayer: true },
  hand: {}, zoom: {},
};
let TO = {};
function loadToolOptions() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('imagecut.tools') || '{}'); } catch { /* ignore */ }
  for (const k in TO_DEFAULTS) TO[k] = Object.assign({}, TO_DEFAULTS[k], saved[k] || {});
}
const saveToolOptions = debounce(() => localStorage.setItem('imagecut.tools', JSON.stringify(TO)), 300);

/* ---- Paski opcji ---- */
function optSlider(tool, key, label, min, max, step = 1, unit = '') {
  return slider({
    label, min, max, step, value: TO[tool][key], unit, className: 'compact',
    onInput: v => { TO[tool][key] = v; saveToolOptions(); requestRender(); },
  });
}
function optCheck(tool, key, label, onChange) {
  const c = h('input', { type: 'checkbox', checked: TO[tool][key] });
  c.addEventListener('change', () => { TO[tool][key] = c.checked; saveToolOptions(); if (onChange) onChange(); });
  return h('label', { class: 'opt-check' }, c, label);
}
function optSelect(tool, key, label, options, onChange) {
  const s = h('select', null, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = TO[tool][key];
  s.addEventListener('change', () => { TO[tool][key] = isNaN(+s.value) || s.value === '' ? s.value : +s.value; saveToolOptions(); if (onChange) onChange(); });
  return h('label', { class: 'opt-select' }, label ? h('span', null, label) : null, s);
}
function optSeg(tool, key, options) {
  const wrap = h('div', { class: 'seg' });
  options.forEach(([v, l, title]) => {
    const b = h('button', { class: TO[tool][key] === v ? 'on' : '', title: title || '', html: l });
    b.addEventListener('click', () => {
      TO[tool][key] = v; saveToolOptions();
      $$('button', wrap).forEach(x => x.classList.remove('on')); b.classList.add('on');
    });
    wrap.append(b);
  });
  return wrap;
}
function selModeSeg(tool) {
  return optSeg(tool, 'mode', [
    ['new', '▢', 'Nowe zaznaczenie'], ['add', '⊕', 'Dodaj do zaznaczenia (Shift)'],
    ['subtract', '⊖', 'Odejmij od zaznaczenia (Alt)'], ['intersect', '⊗', 'Część wspólna (Shift+Alt)'],
  ]);
}
function selMode(tool, e) {
  if (e.shiftKey && e.altKey) return 'intersect';
  if (e.shiftKey) return 'add';
  if (e.altKey) return 'subtract';
  return TO[tool].mode;
}
function sep() { return h('span', { class: 'opt-sep' }); }
function hint(t) { return h('span', { class: 'opt-hint' }, t); }

/* ---- Silnik pędzla ---- */
const BE = { active: false, dirty: false, lastEnd: null, lastEndLayer: null };
const cloneState = { src: null, offset: null };

function makeStamp(size, hardness, color) {
  const s = Math.max(1, Math.ceil(size)) + 2;
  const c = newCanvas(s, s);
  const g = c.getContext('2d');
  const r = size / 2, cx = s / 2;
  const { r: R, g: G, b: B } = hexToRgb(color);
  if (size <= 2 || hardness >= 0.99) {
    g.fillStyle = `rgb(${R},${G},${B})`;
    g.beginPath(); g.arc(cx, cx, Math.max(0.5, r), 0, Math.PI * 2); g.fill();
  } else {
    const grd = g.createRadialGradient(cx, cx, r * hardness, cx, cx, r);
    grd.addColorStop(0, `rgba(${R},${G},${B},1)`);
    grd.addColorStop(1, `rgba(${R},${G},${B},0)`);
    g.fillStyle = grd;
    g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}
function pressureOf(e) { return e.pointerType === 'pen' && e.pressure > 0 ? 0.15 + 0.85 * e.pressure : 1; }

function brushBegin(kind, p, e) {
  const d = App.cur;
  const L = editableLayer();
  if (!L) return false;
  const o = TO[kind];
  if (kind === 'clone') {
    if (!cloneState.src) { toast('Przytrzymaj Alt i kliknij, aby wskazać źródło klonowania', 'warn'); return false; }
    BE.source = o.allLayers ? flatten(d) : cloneCanvas(L.canvas);
    if (!cloneState.offset || !o.aligned) cloneState.offset = { x: cloneState.src.x - p.x, y: cloneState.src.y - p.y };
    BE.off = cloneState.offset;
  }
  Object.assign(BE, {
    kind, d, L, size: o.size, opacity: o.opacity / 100, active: true, rest: 0,
    stamp: makeStamp(o.size, o.hardness / 100, kind === 'brush' ? App.fg : '#000000'),
    stroke: temp('stroke', d.width, d.height),
    live: temp('strokeLive', d.width, d.height),
  });
  const pr = pressureOf(e);
  if (e.shiftKey && BE.lastEnd && BE.lastEndLayer === L.id) { BE.last = BE.lastEnd; brushLine(p, pr); }
  else { BE.last = { x: p.x, y: p.y }; dab(p.x, p.y, pr); }
  d.live = { layerId: L.id, canvas: BE.live, mode: 'replace' };
  BE.dirty = true;
  requestRender();
  return true;
}
function dab(x, y, pr) {
  const s = BE.stamp;
  const w = s.width * pr;
  const g = BE.stroke.getContext('2d');
  if (BE.kind === 'clone') {
    const iw = Math.ceil(w);
    const t = temp('cloneDab', iw, iw);
    const tg = t.getContext('2d');
    tg.drawImage(BE.source, x + BE.off.x - iw / 2, y + BE.off.y - iw / 2, iw, iw, 0, 0, iw, iw);
    tg.globalCompositeOperation = 'destination-in';
    tg.drawImage(s, 0, 0, iw, iw);
    g.drawImage(t, x - iw / 2, y - iw / 2);
  } else {
    g.drawImage(s, x - w / 2, y - w / 2, w, w);
  }
}
function brushLine(p, pr) {
  const dx = p.x - BE.last.x, dy = p.y - BE.last.y;
  const dist = Math.hypot(dx, dy);
  const sp = Math.max(0.5, BE.size * 0.1);
  let pos = sp - BE.rest;
  while (pos <= dist) {
    const k = dist ? pos / dist : 0;
    dab(BE.last.x + dx * k, BE.last.y + dy * k, pr);
    pos += sp;
  }
  BE.rest = dist - (pos - sp);
  BE.last = { x: p.x, y: p.y };
  BE.dirty = true;
}
function updateBrushLive() {
  if (!BE.active || !BE.dirty) return;
  const { d, L } = BE;
  const lv = BE.live.getContext('2d');
  resetCtx(lv);
  lv.clearRect(0, 0, d.width, d.height);
  lv.drawImage(L.canvas, 0, 0);
  let st = BE.stroke;
  if (d.sel) {
    const m = temp('strokeMask', d.width, d.height);
    const mg = m.getContext('2d');
    mg.drawImage(st, 0, 0);
    mg.globalCompositeOperation = 'destination-in';
    mg.drawImage(d.sel, 0, 0);
    st = m;
  }
  lv.globalAlpha = BE.opacity;
  lv.globalCompositeOperation = BE.kind === 'eraser' ? 'destination-out' : 'source-over';
  lv.drawImage(st, 0, 0);
  resetCtx(lv);
  d.needsComposite = true;
  BE.dirty = false;
}
App.preRender.push(updateBrushLive);
function brushEnd() {
  if (!BE.active) return;
  BE.dirty = true;
  updateBrushLive();
  const { d, L, live } = BE;
  const name = { brush: 'Pędzel', eraser: 'Gumka', clone: 'Stempel' }[BE.kind];
  BE.active = false;
  d.live = null;
  pixelAction(name, L, g => { g.clearRect(0, 0, L.canvas.width, L.canvas.height); g.drawImage(live, 0, 0); }, d);
  BE.lastEnd = BE.last; BE.lastEndLayer = L.id;
  BE.source = null;
}
function brushOverlay(kind) {
  return (g, z) => {
    if (!App.hover) return;
    const r = TO[kind].size / 2;
    g.lineWidth = 1 / z;
    g.beginPath(); g.arc(App.hover.x, App.hover.y, Math.max(r, 1 / z), 0, Math.PI * 2);
    g.strokeStyle = 'rgba(0,0,0,.8)'; g.stroke();
    g.beginPath(); g.arc(App.hover.x, App.hover.y, Math.max(r - 1 / z, 0.5 / z), 0, Math.PI * 2);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
    if (kind === 'clone' && cloneState.src) {
      let sx = cloneState.src.x, sy = cloneState.src.y;
      if (BE.active && BE.off) { sx = App.hover.x + BE.off.x; sy = App.hover.y + BE.off.y; }
      else if (cloneState.offset && TO.clone.aligned) { sx = App.hover.x + cloneState.offset.x; sy = App.hover.y + cloneState.offset.y; }
      const s = 6 / z;
      g.beginPath(); g.moveTo(sx - s, sy); g.lineTo(sx + s, sy); g.moveTo(sx, sy - s); g.lineTo(sx, sy + s);
      g.strokeStyle = '#fff'; g.lineWidth = 3 / z; g.stroke();
      g.strokeStyle = '#000'; g.lineWidth = 1 / z; g.stroke();
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.setLineDash([3 / z, 3 / z]); g.stroke();
    }
  };
}
function brushOptions(kind) {
  return bar => {
    bar.append(
      optSlider(kind, 'size', 'Rozmiar', 1, 1000, 1, 'px'),
      optSlider(kind, 'hardness', 'Twardość', 0, 100, 1, '%'),
      optSlider(kind, 'opacity', 'Krycie', 1, 100, 1, '%'),
    );
    if (kind === 'clone') bar.append(sep(), optCheck('clone', 'aligned', 'Wyrównany'), optCheck('clone', 'allLayers', 'Próbkuj wszystkie warstwy'), hint('Alt+klik = źródło'));
    else bar.append(hint('[ ] rozmiar · Shift+klik = linia prosta'));
  };
}

/* ---- Wypełnianie przez zalewanie (różdżka/wiadro) ---- */
function floodMask(img, sx, sy, tol, contiguous) {
  const { width: W, height: H, data } = img;
  const out = new Uint8Array(W * H);
  const i0 = (sy * W + sx) * 4;
  const r0 = data[i0], g0 = data[i0 + 1], b0 = data[i0 + 2], a0 = data[i0 + 3];
  const match = i => {
    const j = i * 4;
    const a = data[j + 3];
    if (a0 === 0) return a <= tol;
    return Math.abs(data[j] - r0) <= tol && Math.abs(data[j + 1] - g0) <= tol && Math.abs(data[j + 2] - b0) <= tol && Math.abs(a - a0) <= tol;
  };
  if (!contiguous) { for (let i = 0; i < W * H; i++) if (match(i)) out[i] = 1; return out; }
  const stack = [sx, sy];
  while (stack.length) {
    const y = stack.pop(); let x = stack.pop();
    let i = y * W + x;
    while (x >= 0 && !out[i] && match(i)) { x--; i--; }
    x++; i++;
    let up = false, dn = false;
    while (x < W && !out[i] && match(i)) {
      out[i] = 1;
      if (y > 0) { const u = i - W; if (!out[u] && match(u)) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false; }
      if (y < H - 1) { const v = i + W; if (!out[v] && match(v)) { if (!dn) { stack.push(x, y + 1); dn = true; } } else dn = false; }
      x++; i++;
    }
  }
  return out;
}
function sampleSource(d, allLayers) {
  return allLayers ? getData(flatten(d)) : getData(activeLayer(d).canvas);
}

/* ---- Narzędzia zaznaczania kształtem ---- */
function shapeSelectTool(id, name, key, iconName, kind) {
  let st = null;
  return {
    id, name, key, icon: iconName, cursor: 'crosshair',
    hint: 'Przeciągnij, aby zaznaczyć. Shift = dodaj, Alt = odejmij',
    options: bar => bar.append(selModeSeg(id), sep(), hint('Ctrl+D odznacz · Ctrl+Shift+I odwróć')),
    down(p, e) { st = { a: p, b: p, mode: selMode(id, e), pts: [p] }; },
    move(p, e) {
      if (!st) return;
      if (kind === 'lasso') st.pts.push(p);
      else {
        let b = p;
        if (e.shiftKey && st.mode !== 'add') { const s = Math.max(Math.abs(p.x - st.a.x), Math.abs(p.y - st.a.y)); b = { x: st.a.x + Math.sign(p.x - st.a.x) * s, y: st.a.y + Math.sign(p.y - st.a.y) * s }; }
        st.b = b;
      }
      requestRender();
    },
    up() {
      if (!st) return;
      const d = App.cur, s = st; st = null;
      const dist = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
      if ((kind === 'lasso' ? s.pts.length < 3 : dist < 1.5) ) {
        if (s.mode === 'new') setSelection(d, null);
        requestRender(); return;
      }
      const m = newCanvas(d.width, d.height);
      const g = m.getContext('2d');
      g.fillStyle = '#fff';
      g.beginPath();
      if (kind === 'rect') {
        const x = Math.round(Math.min(s.a.x, s.b.x)), y = Math.round(Math.min(s.a.y, s.b.y));
        const x2 = Math.round(Math.max(s.a.x, s.b.x)), y2 = Math.round(Math.max(s.a.y, s.b.y));
        g.rect(x, y, x2 - x, y2 - y);
      } else if (kind === 'ellipse') {
        const cx = (s.a.x + s.b.x) / 2, cy = (s.a.y + s.b.y) / 2;
        g.ellipse(cx, cy, Math.abs(s.b.x - s.a.x) / 2, Math.abs(s.b.y - s.a.y) / 2, 0, 0, Math.PI * 2);
      } else {
        s.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
        g.closePath();
      }
      g.fill();
      combineSelection(d, m, s.mode);
    },
    cancel() { st = null; },
    overlay(g, z) {
      if (!st) return;
      g.lineWidth = 1 / z;
      g.beginPath();
      if (kind === 'rect') g.rect(Math.min(st.a.x, st.b.x), Math.min(st.a.y, st.b.y), Math.abs(st.b.x - st.a.x), Math.abs(st.b.y - st.a.y));
      else if (kind === 'ellipse') g.ellipse((st.a.x + st.b.x) / 2, (st.a.y + st.b.y) / 2, Math.abs(st.b.x - st.a.x) / 2, Math.abs(st.b.y - st.a.y) / 2, 0, 0, Math.PI * 2);
      else { st.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); }
      g.strokeStyle = '#fff'; g.stroke();
      g.setLineDash([4 / z, 4 / z]); g.strokeStyle = '#000'; g.stroke();
    },
  };
}

/* ---- Kształty ---- */
function drawShape(g, o, a, b, shift) {
  let x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
  if (shift && o.type !== 'line' && o.type !== 'arrow') {
    const s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    x2 = x1 + Math.sign(x2 - x1 || 1) * s; y2 = y1 + Math.sign(y2 - y1 || 1) * s;
  }
  if (shift && (o.type === 'line' || o.type === 'arrow')) {
    const ang = Math.round(Math.atan2(y2 - y1, x2 - x1) / (Math.PI / 4)) * (Math.PI / 4);
    const len = Math.hypot(x2 - x1, y2 - y1);
    x2 = x1 + Math.cos(ang) * len; y2 = y1 + Math.sin(ang) * len;
  }
  const fillC = o.style === 'both' ? App.bg : App.fg;
  g.lineWidth = o.width; g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = App.fg; g.fillStyle = fillC;
  g.beginPath();
  if (o.type === 'rect') g.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  else if (o.type === 'roundrect') g.roundRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), Math.min(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 0.18);
  else if (o.type === 'ellipse') g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
  else {
    g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    if (o.type === 'arrow') {
      const ang = Math.atan2(y2 - y1, x2 - x1), hl = Math.max(10, o.width * 4);
      g.beginPath();
      g.moveTo(x2, y2);
      g.lineTo(x2 - hl * Math.cos(ang - 0.45), y2 - hl * Math.sin(ang - 0.45));
      g.lineTo(x2 - hl * Math.cos(ang + 0.45), y2 - hl * Math.sin(ang + 0.45));
      g.closePath(); g.fillStyle = App.fg; g.fill();
    }
    return;
  }
  if (o.style === 'fill' || o.style === 'both') g.fill();
  if (o.style === 'stroke' || o.style === 'both') g.stroke();
}

/* ---- Tekst ---- */
function textFont(m) { return `${m.italic ? 'italic ' : ''}${m.bold ? 'bold ' : ''}${m.size}px "${m.family}"`; }
function renderTextTo(g, m) {
  g.font = textFont(m);
  g.textBaseline = 'top';
  g.textAlign = m.align;
  const lines = m.text.split('\n');
  const lh = m.size * 1.25;
  let maxW = 0;
  lines.forEach(l => { maxW = Math.max(maxW, g.measureText(l).width); });
  if (m.shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = m.size * 0.12; g.shadowOffsetX = m.size * 0.05; g.shadowOffsetY = m.size * 0.06; }
  lines.forEach((l, i) => {
    const y = m.y + i * lh;
    if (m.outline > 0) { g.lineWidth = m.outline * 2; g.lineJoin = 'round'; g.strokeStyle = m.outlineColor; g.strokeText(l, m.x, y); }
    g.fillStyle = m.color; g.fillText(l, m.x, y);
  });
  g.shadowColor = 'transparent';
  const x0 = m.align === 'left' ? m.x : m.align === 'center' ? m.x - maxW / 2 : m.x - maxW;
  return { x: x0, y: m.y, w: maxW, h: lines.length * lh };
}
function openTextEditor(p, editLayer) {
  const d = App.cur;
  const base = editLayer ? editLayer.text : null;
  const m = base ? Object.assign({}, base) : Object.assign({ text: '', x: Math.round(p.x), y: Math.round(p.y), color: App.fg, outlineColor: App.bg }, TO.text);
  const live = newCanvas(d.width, d.height);
  const anchor = activeLayer(d);
  d.live = editLayer ? { layerId: editLayer.id, canvas: live, mode: 'replace' } : { layerId: anchor ? anchor.id : null, canvas: live, mode: 'above' };
  const draw = () => {
    const g = live.getContext('2d'); resetCtx(g); g.clearRect(0, 0, live.width, live.height);
    if (m.text) renderTextTo(g, m);
    else if (!editLayer) { /* pusty */ }
    markDirty(d);
  };
  const ta = h('textarea', { rows: 4, class: 'wide', placeholder: 'Wpisz tekst…', autofocus: true }, m.text);
  ta.addEventListener('input', () => { m.text = ta.value; draw(); });
  const fam = h('select', null, ['Segoe UI', 'Arial', 'Arial Black', 'Calibri', 'Cambria', 'Comic Sans MS', 'Consolas', 'Courier New', 'Georgia', 'Impact', 'Lucida Console', 'Palatino Linotype', 'Segoe Script', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'].map(f => h('option', { value: f, style: { fontFamily: f } }, f)));
  fam.value = m.family;
  fam.addEventListener('change', () => { m.family = fam.value; draw(); });
  const size = slider({ label: 'Rozmiar', min: 4, max: 600, value: m.size, unit: 'px', onInput: v => { m.size = v; draw(); } });
  const bold = h('input', { type: 'checkbox', checked: m.bold, onchange: e => { m.bold = e.target.checked; draw(); } });
  const ital = h('input', { type: 'checkbox', checked: m.italic, onchange: e => { m.italic = e.target.checked; draw(); } });
  const shad = h('input', { type: 'checkbox', checked: m.shadow, onchange: e => { m.shadow = e.target.checked; draw(); } });
  const align = h('select', { onchange: e => { m.align = e.target.value; draw(); } }, h('option', { value: 'left' }, 'Do lewej'), h('option', { value: 'center' }, 'Do środka'), h('option', { value: 'right' }, 'Do prawej'));
  align.value = m.align;
  const col = h('input', { type: 'color', value: m.color, oninput: e => { m.color = e.target.value; draw(); } });
  const ocol = h('input', { type: 'color', value: m.outlineColor, oninput: e => { m.outlineColor = e.target.value; draw(); } });
  const outl = slider({ label: 'Obrys', min: 0, max: 40, value: m.outline, unit: 'px', onInput: v => { m.outline = v; draw(); } });
  draw();
  openModal({
    title: editLayer ? 'Edytuj tekst' : 'Dodaj tekst', width: 480, noPrimaryEnter: true, className: 'side-modal',
    content: h('div', { class: 'form' }, ta,
      h('div', { class: 'row' }, field('Czcionka', fam), field('Wyrównanie', align)),
      size,
      h('div', { class: 'row' }, field('Kolor', col), field('Kolor obrysu', ocol),
        h('label', { class: 'opt-check' }, bold, 'Pogrubienie'), h('label', { class: 'opt-check' }, ital, 'Kursywa'), h('label', { class: 'opt-check' }, shad, 'Cień')),
      outl, h('p', { class: 'muted small' }, 'Ctrl+Enter – zatwierdź. Tekst pozostaje edytowalny: kliknij go narzędziem Tekst.')),
    buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true }],
    onClose: ok => {
      d.live = null;
      markDirty(d);
      if (!ok || !m.text.trim()) return;
      Object.assign(TO.text, { family: m.family, size: m.size, bold: m.bold, italic: m.italic, align: m.align, outline: m.outline, shadow: m.shadow });
      saveToolOptions();
      const c = newCanvas(d.width, d.height);
      const bb = renderTextTo(c.getContext('2d'), m);
      const meta = Object.assign({}, m, { bbox: bb });
      docAction(editLayer ? 'Edycja tekstu' : 'Tekst', dd => {
        if (editLayer) {
          const L = dd.layers.find(l => l.id === editLayer.id);
          if (!L) return false;
          L.canvas = c; L.text = meta; L.name = 'T: ' + m.text.split('\n')[0].slice(0, 24);
        } else {
          const L = createLayer(dd.width, dd.height, 'T: ' + m.text.split('\n')[0].slice(0, 24));
          L.canvas = c; L.text = meta;
          insertLayer(dd, L, dd.activeId);
        }
      });
    },
  });
}

/* ---- Kadrowanie ---- */
function applyCrop(x, y, w, hh) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); hh = Math.round(hh);
  if (w < 1 || hh < 1) return;
  docAction('Kadrowanie', d => {
    d.layers.forEach(L => {
      const c = newCanvas(w, hh);
      c.getContext('2d').drawImage(L.canvas, -x, -y);
      L.canvas = c;
    });
    d.width = w; d.height = hh;
    d.composite = newCanvas(w, hh);
    setSelection(d, null);
  });
  fitView();
}

/* ---- Przesuwanie ---- */
const MV = { st: null };
function pickLayerAt(d, p) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= d.width || y >= d.height) return null;
  for (let i = d.layers.length - 1; i >= 0; i--) {
    const L = d.layers[i];
    if (!L.visible) continue;
    if (L.canvas.getContext('2d').getImageData(x, y, 1, 1).data[3] > 10) return L;
  }
  return null;
}
function moveBegin(L) {
  const d = App.cur;
  const st = { L, dx: 0, dy: 0, live: temp('moveLive', d.width, d.height), base: null, float: L.canvas };
  if (d.sel) {
    st.float = maskedCopy(L.canvas, d);
    st.base = cloneCanvas(L.canvas);
    const g = st.base.getContext('2d'); g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0);
  }
  d.live = { layerId: L.id, canvas: st.live, mode: 'replace' };
  MV.st = st;
  moveUpdate();
}
function moveUpdate() {
  const st = MV.st, d = App.cur;
  const g = st.live.getContext('2d');
  resetCtx(g); g.clearRect(0, 0, d.width, d.height);
  if (st.base) g.drawImage(st.base, 0, 0);
  g.drawImage(st.float, st.dx, st.dy);
  if (d.sel) d.selOffset = { x: st.dx, y: st.dy };
  markDirty(d);
}
function moveEnd() {
  const st = MV.st, d = App.cur;
  if (!st) return;
  MV.st = null;
  d.live = null; d.selOffset = null;
  if (!st.dx && !st.dy) { markDirty(d); return; }
  const live = st.live;
  pixelAction('Przesunięcie', st.L, (g, c) => { g.clearRect(0, 0, c.width, c.height); g.drawImage(live, 0, 0); }, d);
  if (d.sel) {
    const m = newCanvas(d.width, d.height);
    m.getContext('2d').drawImage(d.sel, st.dx, st.dy);
    setSelection(d, m);
  }
}
function nudge(dx, dy) {
  const L = editableLayer();
  if (!L) return;
  moveBegin(L);
  MV.st.dx = dx; MV.st.dy = dy;
  moveUpdate();
  moveEnd();
}

/* ===== Definicje narzędzi ===== */
const TOOL_LIST = [
  {
    id: 'move', name: 'Przesuwanie', key: 'V', icon: 'move', cursor: 'move',
    hint: 'Przeciągnij, aby przesunąć warstwę lub zaznaczony obszar. Strzałki = 1px (Shift = 10px)',
    options: bar => bar.append(optCheck('move', 'autoSelect', 'Automatycznie wybierz warstwę'), sep(), hint('Shift = ruch w poziomie/pionie')),
    down(p) {
      const d = App.cur;
      if (TO.move.autoSelect) { const pk = pickLayerAt(d, p); if (pk) { d.activeId = pk.id; updateLayersPanel(); } }
      const L = editableLayer();
      if (!L) return;
      this.start = p;
      moveBegin(L);
    },
    move(p, e) {
      if (!MV.st) return;
      let dx = Math.round(p.x - this.start.x), dy = Math.round(p.y - this.start.y);
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      MV.st.dx = dx; MV.st.dy = dy;
      moveUpdate();
    },
    up() { moveEnd(); },
    cancel() { if (MV.st) moveEnd(); },
  },
  shapeSelectTool('marquee', 'Zaznaczenie prostokątne', 'M', 'marquee', 'rect'),
  shapeSelectTool('ellipse', 'Zaznaczenie eliptyczne', 'M', 'ellipse', 'ellipse'),
  shapeSelectTool('lasso', 'Lasso', 'L', 'lasso', 'lasso'),
  {
    id: 'wand', name: 'Różdżka (zaznacz kolor)', key: 'W', icon: 'wand', cursor: 'crosshair',
    hint: 'Kliknij, aby zaznaczyć obszar o podobnym kolorze. Shift = dodaj, Alt = odejmij',
    options: bar => bar.append(selModeSeg('wand'), sep(), optSlider('wand', 'tolerance', 'Tolerancja', 0, 255), optCheck('wand', 'contiguous', 'Ciągły'), optCheck('wand', 'allLayers', 'Wszystkie warstwy')),
    down(p, e) {
      const d = App.cur;
      const x = Math.floor(p.x), y = Math.floor(p.y);
      if (x < 0 || y < 0 || x >= d.width || y >= d.height) return;
      const o = TO.wand;
      const bits = floodMask(sampleSource(d, o.allLayers), x, y, o.tolerance, o.contiguous);
      combineSelection(d, maskFromBits(bits, d.width, d.height), selMode('wand', e));
    },
  },
  {
    id: 'crop', name: 'Kadrowanie', key: 'C', icon: 'crop', cursor: 'crosshair',
    hint: 'Zaznacz obszar kadru, potem Enter lub „Zastosuj”. Esc – anuluj',
    rect: null, drag: null,
    options(bar) {
      bar.append(
        h('button', { class: 'btn small primary', onclick: () => this.apply() }, 'Zastosuj (Enter)'),
        h('button', { class: 'btn small', onclick: () => this.cancel() }, 'Anuluj (Esc)'),
        sep(),
        h('button', { class: 'btn small', onclick: () => { const d = App.cur; if (d && d.selBounds) { this.rect = Object.assign({}, d.selBounds); requestRender(); } } }, 'Kadr z zaznaczenia'),
      );
    },
    norm(r) { return { x: Math.min(r.x, r.x + r.w), y: Math.min(r.y, r.y + r.h), w: Math.abs(r.w), h: Math.abs(r.h) }; },
    down(p) {
      const d = App.cur;
      const r = this.rect && this.norm(this.rect);
      if (r && p.x > r.x && p.y > r.y && p.x < r.x + r.w && p.y < r.y + r.h) this.drag = { mode: 'move', start: p, orig: r };
      else { this.rect = { x: clamp(p.x, 0, d.width), y: clamp(p.y, 0, d.height), w: 0, h: 0 }; this.drag = { mode: 'new' }; }
    },
    move(p) {
      if (!this.drag) return;
      const d = App.cur;
      if (this.drag.mode === 'new') { this.rect.w = clamp(p.x, 0, d.width) - this.rect.x; this.rect.h = clamp(p.y, 0, d.height) - this.rect.y; }
      else {
        const o = this.drag.orig;
        this.rect = { x: clamp(o.x + p.x - this.drag.start.x, 0, d.width - o.w), y: clamp(o.y + p.y - this.drag.start.y, 0, d.height - o.h), w: o.w, h: o.h };
      }
      requestRender();
    },
    up() { this.drag = null; if (this.rect) { const r = this.norm(this.rect); if (r.w < 2 || r.h < 2) this.rect = null; } requestRender(); },
    apply() { if (!this.rect) return; const r = this.norm(this.rect); this.rect = null; applyCrop(r.x, r.y, r.w, r.h); },
    cancel(commit) { if (commit) { this.rect = null; } else this.rect = null; requestRender(); },
    keydown(e) { if (e.key === 'Enter' && this.rect) { this.apply(); return true; } return false; },
    overlay(g, z) {
      if (!this.rect) return;
      const d = App.cur, r = this.norm(this.rect);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.beginPath(); g.rect(0, 0, d.width, d.height); g.rect(r.x, r.y + r.h, r.w, -r.h); g.fill('evenodd');
      g.lineWidth = 1 / z; g.strokeStyle = '#fff'; g.strokeRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = 'rgba(255,255,255,.4)';
      g.beginPath();
      for (let i = 1; i < 3; i++) { g.moveTo(r.x + r.w * i / 3, r.y); g.lineTo(r.x + r.w * i / 3, r.y + r.h); g.moveTo(r.x, r.y + r.h * i / 3); g.lineTo(r.x + r.w, r.y + r.h * i / 3); }
      g.stroke();
      g.font = `${12 / z}px Segoe UI`; g.fillStyle = '#fff';
      g.fillText(`${Math.round(r.w)} × ${Math.round(r.h)}`, r.x + 4 / z, r.y - 6 / z);
    },
  },
  {
    id: 'eyedrop', name: 'Kroplomierz', key: 'I', icon: 'eyedrop', cursor: 'crosshair',
    hint: 'Kliknij, aby pobrać kolor pierwszoplanowy (Alt = kolor tła)',
    options: bar => bar.append(optSelect('eyedrop', 'sample', 'Próbka', [[1, 'Punkt'], [3, '3×3'], [5, '5×5'], [11, '11×11']]), optCheck('eyedrop', 'allLayers', 'Wszystkie warstwy')),
    pick(p, e) {
      const d = App.cur;
      const n = TO.eyedrop.sample | 0, half = (n - 1) >> 1;
      const x = Math.floor(p.x) - half, y = Math.floor(p.y) - half;
      if (p.x < 0 || p.y < 0 || p.x >= d.width || p.y >= d.height) return;
      if (d.needsComposite) { composite(d); d.needsComposite = false; }
      const src = TO.eyedrop.allLayers ? d.composite : activeLayer(d).canvas;
      const data = src.getContext('2d').getImageData(x, y, n, n).data;
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < data.length; i += 4) { const w = data[i + 3]; r += data[i] * w; g += data[i + 1] * w; b += data[i + 2] * w; a += w; }
      if (!a) return;
      setColor(e.altKey ? 'bg' : 'fg', rgbToHex(r / a, g / a, b / a));
    },
    down(p, e) { this.pick(p, e); }, move(p, e) { this.pick(p, e); },
  },
  {
    id: 'brush', name: 'Pędzel', key: 'B', icon: 'brush', cursor: 'none', hint: 'Maluj kolorem pierwszoplanowym',
    options: brushOptions('brush'),
    down(p, e) { brushBegin('brush', p, e); }, move(p, e, pts) { if (BE.active) pts.forEach(q => brushLine(q.p, q.pr)); requestRender(); },
    up() { brushEnd(); }, overlay: brushOverlay('brush'), cancel() { brushEnd(); },
  },
  {
    id: 'eraser', name: 'Gumka', key: 'E', icon: 'eraser', cursor: 'none', hint: 'Wymazuj do przezroczystości',
    options: brushOptions('eraser'),
    down(p, e) { brushBegin('eraser', p, e); }, move(p, e, pts) { if (BE.active) pts.forEach(q => brushLine(q.p, q.pr)); requestRender(); },
    up() { brushEnd(); }, overlay: brushOverlay('eraser'), cancel() { brushEnd(); },
  },
  {
    id: 'clone', name: 'Stempel (klonowanie)', key: 'S', icon: 'clone', cursor: 'none', hint: 'Alt+klik wybiera źródło, potem maluj',
    options: brushOptions('clone'),
    down(p, e) {
      if (e.altKey) { cloneState.src = { x: p.x, y: p.y }; cloneState.offset = null; toast('Ustawiono źródło klonowania'); requestRender(); return; }
      brushBegin('clone', p, e);
    },
    move(p, e, pts) { if (BE.active) pts.forEach(q => brushLine(q.p, q.pr)); requestRender(); },
    up() { brushEnd(); }, overlay: brushOverlay('clone'), cancel() { brushEnd(); },
  },
  {
    id: 'fill', name: 'Wiadro z farbą', key: 'G', icon: 'fill', cursor: 'crosshair', hint: 'Kliknij, aby wypełnić obszar kolorem',
    options: bar => bar.append(optSlider('fill', 'tolerance', 'Tolerancja', 0, 255), optSlider('fill', 'opacity', 'Krycie', 1, 100, 1, '%'), optCheck('fill', 'contiguous', 'Ciągły'), optCheck('fill', 'allLayers', 'Wszystkie warstwy')),
    down(p) {
      const d = App.cur;
      const L = editableLayer();
      if (!L) return;
      const x = Math.floor(p.x), y = Math.floor(p.y);
      if (x < 0 || y < 0 || x >= d.width || y >= d.height) return;
      const o = TO.fill;
      const bits = floodMask(sampleSource(d, o.allLayers), x, y, o.tolerance, o.contiguous);
      const fc = newCanvas(d.width, d.height);
      const img = new ImageData(d.width, d.height);
      const { r, g, b } = hexToRgb(App.fg);
      const u = new Uint32Array(img.data.buffer);
      const px = (255 << 24) | (b << 16) | (g << 8) | r;
      for (let i = 0; i < bits.length; i++) if (bits[i]) u[i] = px;
      putData(fc, img);
      const src = maskedCopy(fc, d);
      pixelAction('Wypełnienie', L, gg => { gg.globalAlpha = o.opacity / 100; gg.drawImage(src, 0, 0); });
    },
  },
  {
    id: 'gradient', name: 'Gradient', key: 'G', icon: 'gradient', cursor: 'crosshair', hint: 'Przeciągnij, aby narysować gradient',
    options: bar => bar.append(
      optSelect('gradient', 'type', 'Typ', [['linear', 'Liniowy'], ['radial', 'Radialny']]),
      optSelect('gradient', 'mode', 'Kolory', [['fgbg', 'Pierwszy plan → tło'], ['fgtr', 'Pierwszy plan → przezroczysty']]),
      optSlider('gradient', 'opacity', 'Krycie', 1, 100, 1, '%')),
    down(p) {
      const L = editableLayer();
      if (!L) return;
      const d = App.cur;
      this.st = { L, a: p, b: p, live: temp('gradLive', d.width, d.height) };
      d.live = { layerId: L.id, canvas: this.st.live, mode: 'replace' };
      this.draw();
    },
    draw() {
      const st = this.st, d = App.cur, o = TO.gradient;
      const gc = temp('gradTmp', d.width, d.height), g = gc.getContext('2d');
      let grd;
      if (o.type === 'linear') grd = g.createLinearGradient(st.a.x, st.a.y, st.b.x, st.b.y);
      else grd = g.createRadialGradient(st.a.x, st.a.y, 0, st.a.x, st.a.y, Math.max(1, Math.hypot(st.b.x - st.a.x, st.b.y - st.a.y)));
      const c1 = hexToRgb(App.fg), c2 = o.mode === 'fgbg' ? hexToRgb(App.bg) : c1;
      grd.addColorStop(0, `rgba(${c1.r},${c1.g},${c1.b},1)`);
      grd.addColorStop(1, `rgba(${c2.r},${c2.g},${c2.b},${o.mode === 'fgbg' ? 1 : 0})`);
      g.fillStyle = grd; g.fillRect(0, 0, d.width, d.height);
      if (d.sel) { g.globalCompositeOperation = 'destination-in'; g.drawImage(d.sel, 0, 0); }
      const lg = st.live.getContext('2d');
      resetCtx(lg); lg.clearRect(0, 0, d.width, d.height);
      lg.drawImage(st.L.canvas, 0, 0);
      lg.globalAlpha = o.opacity / 100; lg.drawImage(gc, 0, 0); resetCtx(lg);
      markDirty(d);
    },
    move(p, e) {
      if (!this.st) return;
      let b = p;
      if (e.shiftKey) { const a = this.st.a; const ang = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(p.x - a.x, p.y - a.y); b = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len }; }
      this.st.b = b; this.draw();
    },
    up() {
      const st = this.st; if (!st) return;
      this.st = null;
      const d = App.cur; d.live = null;
      if (Math.hypot(st.b.x - st.a.x, st.b.y - st.a.y) < 1) { markDirty(d); return; }
      pixelAction('Gradient', st.L, (g, c) => { g.clearRect(0, 0, c.width, c.height); g.drawImage(st.live, 0, 0); });
    },
    cancel() { if (this.st) { this.st = null; App.cur.live = null; markDirty(); } },
    overlay(g, z) {
      if (!this.st) return;
      const { a, b } = this.st;
      g.lineWidth = 1 / z; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
      g.strokeStyle = '#000'; g.lineWidth = 3 / z; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1 / z; g.stroke();
    },
  },
  {
    id: 'text', name: 'Tekst', key: 'T', icon: 'text', cursor: 'text', hint: 'Kliknij, aby dodać tekst. Kliknij istniejący tekst, aby go edytować',
    options: bar => bar.append(hint('Czcionkę, rozmiar i kolor ustawisz w oknie tekstu')),
    down(p) {
      const d = App.cur;
      const L = activeLayer(d);
      if (L && L.text && L.text.bbox) {
        const b = L.text.bbox;
        if (p.x >= b.x - 4 && p.y >= b.y - 4 && p.x <= b.x + b.w + 4 && p.y <= b.y + b.h + 4) { openTextEditor(p, L); return; }
      }
      for (let i = d.layers.length - 1; i >= 0; i--) {
        const T = d.layers[i];
        if (!T.text || !T.visible || !T.text.bbox) continue;
        const b = T.text.bbox;
        if (p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h) { d.activeId = T.id; updateLayersPanel(); openTextEditor(p, T); return; }
      }
      openTextEditor(p, null);
    },
  },
  {
    id: 'shape', name: 'Kształty', key: 'U', icon: 'shape', cursor: 'crosshair', hint: 'Przeciągnij, aby narysować kształt. Shift = proporcje/kąt 45°',
    options: bar => bar.append(
      optSeg('shape', 'type', [['rect', '▭', 'Prostokąt'], ['roundrect', '▢', 'Zaokrąglony prostokąt'], ['ellipse', '◯', 'Elipsa'], ['line', '╱', 'Linia'], ['arrow', '➚', 'Strzałka']]),
      optSelect('shape', 'style', 'Styl', [['fill', 'Wypełnienie'], ['stroke', 'Obrys'], ['both', 'Obrys + wypełnienie tłem']]),
      optSlider('shape', 'width', 'Grubość', 1, 200, 1, 'px'),
      optCheck('shape', 'newLayer', 'Na nowej warstwie')),
    down(p) {
      const d = App.cur;
      const L = activeLayer(d);
      if (!TO.shape.newLayer && !editableLayer()) return;
      this.st = { a: p, b: p, shift: false, live: temp('shapeLive', d.width, d.height), L };
      d.live = { layerId: L ? L.id : null, canvas: this.st.live, mode: 'above' };
    },
    move(p, e) {
      if (!this.st) return;
      this.st.b = p; this.st.shift = e.shiftKey;
      const g = this.st.live.getContext('2d'); resetCtx(g); g.clearRect(0, 0, this.st.live.width, this.st.live.height);
      drawShape(g, TO.shape, this.st.a, p, e.shiftKey);
      markDirty();
    },
    up() {
      const st = this.st; if (!st) return;
      this.st = null;
      const d = App.cur; d.live = null;
      if (Math.hypot(st.b.x - st.a.x, st.b.y - st.a.y) < 2) { markDirty(d); return; }
      const shape = cloneCanvas(st.live);
      if (TO.shape.newLayer) {
        docAction('Kształt', dd => {
          const L = createLayer(dd.width, dd.height, 'Kształt ' + (++dd.layerCounter));
          L.canvas = shape;
          insertLayer(dd, L, dd.activeId);
        });
      } else {
        const L = editableLayer(); if (!L) return;
        const src = maskedCopy(shape, d);
        pixelAction('Kształt', L, g => g.drawImage(src, 0, 0));
      }
    },
    cancel() { if (this.st) { this.st = null; App.cur.live = null; markDirty(); } },
  },
  {
    id: 'hand', name: 'Rączka', key: 'H', icon: 'hand', cursor: 'grab', hint: 'Przeciągnij, aby przesunąć widok (lub przytrzymaj Spację)',
    options: bar => bar.append(h('button', { class: 'btn small', onclick: () => fitView() }, 'Dopasuj (Ctrl+0)'), h('button', { class: 'btn small', onclick: () => setZoom(1) }, '100% (Ctrl+1)')),
  },
  {
    id: 'zoom', name: 'Lupa', key: 'Z', icon: 'zoom', cursor: 'zoom-in', hint: 'Kliknij = powiększ, Alt+klik = pomniejsz',
    options: bar => bar.append(h('button', { class: 'btn small', onclick: () => fitView() }, 'Dopasuj (Ctrl+0)'), h('button', { class: 'btn small', onclick: () => setZoom(1) }, '100% (Ctrl+1)')),
    down(p, e) {
      const r = view.canvas.getBoundingClientRect();
      zoomStep(e.altKey ? -1 : 1, e.clientX - r.left, e.clientY - r.top);
    },
  },
];
TOOL_LIST.forEach(t => { App.tools[t.id] = t; });

function setTool(id) {
  const t = App.tools[id];
  if (!t || App.tool === t) return;
  if (App.tool && App.tool.cancel) App.tool.cancel(true);
  App.tool = t;
  localStorage.setItem('imagecut.tool', id);
  $$('#toolbar .tool').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  const bar = $('#optionsbar');
  bar.innerHTML = '';
  bar.append(h('span', { class: 'opt-title', html: icon(t.icon, 16) + ' ' + t.name }));
  if (t.options) t.options.call(t, bar);
  updateCursor();
  updateStatus();
  requestRender();
}
function updateCursor() {
  const t = App.tool;
  if (!view.canvas || !t) return;
  let c = t.cursor || 'default';
  if (App.spaceDown || App.panning) c = App.panning ? 'grabbing' : 'grab';
  if (t.id === 'zoom' && App.altDown) c = 'zoom-out';
  view.canvas.style.cursor = c;
}
function setColor(which, hex) {
  App[which] = hex;
  updateColorSwatches();
}

function refreshOptions() { if (!App.tool) return; const id = App.tool.id; App.tool = null; setTool(id); }
