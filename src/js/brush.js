'use strict';
/* ===== Silnik pędzla i narzędzia malujące / retuszerskie ===== */

const BR = { size: 30, hardness: 80, opacity: 100, flow: 100, spacing: 12, angle: 0, round: 100, tip: 'round', mode: 'source-over', smooth: 10, scatter: 0, jSize: 0, jAngle: 0, jOpacity: 0, jHue: 0, pSize: true, pOpacity: false };
const BRUSH_TIPS = { round: 'Okrągła', square: 'Kwadratowa', spray: 'Rozprysk', chalk: 'Kreda', bristle: 'Szczecina', leaf: 'Liść', starTip: 'Gwiazda' };
const BRUSH_PRESETS = [
  ['Okrągły miękki', { tip: 'round', hardness: 0, spacing: 12 }], ['Okrągły twardy', { tip: 'round', hardness: 100, spacing: 12 }], ['Okrągły z naciskiem krycia', { tip: 'round', hardness: 60, pOpacity: true, spacing: 10 }],
  ['Kaligrafia', { tip: 'round', hardness: 95, round: 20, angle: 45, spacing: 5 }], ['Aerograf', { tip: 'round', hardness: 0, flow: 8, spacing: 8 }], ['Kreda', { tip: 'chalk', hardness: 100, spacing: 15, jAngle: 100 }], ['Szczecina', { tip: 'bristle', hardness: 100, spacing: 4 }],
  ['Rozprysk', { tip: 'spray', hardness: 100, spacing: 40, scatter: 80, jAngle: 100, jSize: 40 }], ['Liście', { tip: 'leaf', hardness: 100, spacing: 90, scatter: 120, jAngle: 100, jSize: 60, jHue: 12 }], ['Gwiazdki', { tip: 'starTip', hardness: 100, spacing: 110, scatter: 200, jSize: 80, jAngle: 100, jOpacity: 40 }], ['Kwadratowy', { tip: 'square', hardness: 100, spacing: 8 }],
];
const userTips = [];
function loadUserTips() { try { JSON.parse(localStorage.getItem('imagecut.tips') || '[]').forEach(t => { const im = new Image(), e = { name: t.n, d: t.d, c: newCanvas(1, 1) }; userTips.push(e); im.onload = () => { const c = newCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); e.c = c; }; im.src = t.d; }); } catch { /* ignore */ } }
async function defineBrush() {
  const d = App.cur; if (!d) return; const c0 = maskedCopy(flatten(d), d), i = getData(c0), a = i.data; for (let k = 0; k < a.length; k += 4) { a[k + 3] = a[k + 3] * (1 - lum3(a[k], a[k + 1], a[k + 2]) / 255); a[k] = a[k + 1] = a[k + 2] = 0; } const f = dataToCanvas(i), b = alphaBounds(f, 5); if (!b) { toast('Obszar jest pusty lub całkiem biały', 'warn'); return; }
  const n = await promptDialog('Zdefiniuj pędzel', 'Nazwa', Tx('Mój pędzel ') + (userTips.length + 1)); if (!n) return; const k = Math.min(1, 500 / Math.max(b.w, b.h)), c = newCanvas(b.w * k, b.h * k); c.getContext('2d').drawImage(f, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height); userTips.push({ name: n, c, d: c.toDataURL() });
  try { localStorage.setItem('imagecut.tips', JSON.stringify(userTips.map(t => ({ n: t.name, d: t.d })))); } catch { /* za duże */ } Object.assign(TO.brush, { tip: 'u' + (userTips.length - 1), size: Math.max(c.width, c.height), spacing: 25 }); saveToolOptions(); setTool('brush'); refreshOptions();
}
function makeTip(o, color, S = o.size) { // kanwa końcówki, środek w środku
  const sz = Math.max(1, S), p = Math.ceil(sz) + 2, c = newCanvas(p, p), g = c.getContext('2d'), r = sz / 2, hard = o.hardness / 100, { r: R, g: G, b: B } = hexToRgb(color), rnd = mkRnd(11);
  g.translate(p / 2, p / 2); g.rotate(-o.angle * Math.PI / 180); g.scale(1, Math.max(0.02, o.round / 100)); g.fillStyle = color;
  if (o.tip[0] === 'u' && userTips[+o.tip.slice(1)]) { const t = userTips[+o.tip.slice(1)].c, k = sz / Math.max(t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(t, -t.width * k / 2, -t.height * k / 2, t.width * k, t.height * k); resetCtx(g); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, p, p); }
  else if (o.tip === 'square') g.fillRect(-r, -r, sz, sz);
  else if (o.tip === 'spray') { for (let i = 0; i < 40; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()) * r * 0.92; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, Math.max(0.4, r * 0.07 * (0.3 + rnd())), 0, 7); g.fill(); } }
  else if (o.tip === 'bristle') { for (let i = 0; i < 46; i++) { const a = rnd() * 7, q = Math.sqrt(rnd()) * r * 0.95; g.globalAlpha = 0.25 + rnd() * 0.6; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, Math.max(0.4, r * 0.045), 0, 7); g.fill(); } }
  else if (o.tip === 'leaf') { g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 0.75, r, 0); g.quadraticCurveTo(0, r * 0.75, -r, 0); g.fill(); }
  else if (o.tip === 'starTip') { g.beginPath(); tracePath(g, ngonSubs(-r, -r, sz, sz, 5, 40)); g.fill(); }
  else if (sz <= 2 || hard >= 0.99) { g.beginPath(); g.arc(0, 0, Math.max(0.5, r), 0, Math.PI * 2); g.fill(); }
  else { const l = g.createRadialGradient(0, 0, 0, 0, 0, r); for (let i = 0; i <= 12; i++) { const t = i / 12, q = t <= hard ? 1 : 1 - (t - hard) / (1 - hard), a = q * q * (3 - 2 * q); l.addColorStop(t, `rgba(${R},${G},${B},${a})`); } g.fillStyle = l; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); }
  resetCtx(g);
  if (o.tip === 'chalk') { const i = getData(c); for (let k = 3; k < i.data.length; k += 4) i.data[k] *= rnd() < 0.55 ? 0 : rnd(); putData(c, i); }
  return c;
}
const BE = { active: false, dirty: false, lastEnd: null, lastEndLayer: null };
const cloneState = { src: null, offset: null, doc: null };
const PAINT = new Set(['brush', 'pencil', 'eraser', 'clone', 'heal', 'patstamp', 'history', 'spot']); // malują na osobnej kanwie pociągnięcia
const BRUSH_NAMES = { brush: 'Pędzel', pencil: 'Ołówek', eraser: 'Gumka', clone: 'Stempel', heal: 'Pędzel korygujący', spot: 'Punktowy pędzel korygujący', patstamp: 'Stempel ze wzorkiem', history: 'Pędzel historii', blurt: 'Rozmywanie', sharpt: 'Wyostrzanie', smudge: 'Smużenie', dodge: 'Rozjaśnianie', burn: 'Ściemnianie', sponge: 'Gąbka', bgerase: 'Gumka tła', recolor: 'Zastępowanie kolorów' };
function pressureOf(e) { return e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 1; }

function brushBegin(kind, p, e) {
  const T = editTarget(); if (!T) return false;
  const d = T.d, o = Object.assign({}, BR, TO[kind]), W = d.width, H = d.height, isMask = T.kind !== 'layer';
  if (['clone', 'heal'].includes(kind)) {
    if (!cloneState.src) { toast('Przytrzymaj Alt i kliknij, aby wskazać źródło', 'warn'); return false; }
    const sd = App.docs.includes(cloneState.doc) ? cloneState.doc : d, sl = activeLayer(sd); BE.source = o.sample === 'all' ? flatten(sd) : o.sample === 'below' && sd === d ? renderLayers(d, d.layers.slice(0, layerIndex(d, d.activeId) + 1)) : sl.canvas;
    if (!cloneState.offset || !o.aligned) cloneState.offset = { x: Math.round(cloneState.src.x - p.x), y: Math.round(cloneState.src.y - p.y) };
  }
  if (kind === 'history') { const s = d.snapshots[d.hbSource] && d.snapshots[d.hbSource].state, l = s && (s.layers.find(x => x.id === T.L.id) || (s.layers.length === 1 ? s.layers[0] : null)); if (!l || s.width !== W || s.height !== H || T.kind !== 'layer') { toast('Źródło historii nie pasuje do bieżącej warstwy lub rozmiaru', 'warn'); return false; } BE.source = l.canvas; }
  if (kind === 'patstamp') { const c = newCanvas(W, H), g = c.getContext('2d'); g.fillStyle = patternFill(g, +o.pattern); g.fillRect(0, 0, W, H); BE.source = c; }
  let color = kind === 'eraser' ? (isMask ? App.bg : '#000000') : App.fg; if (isMask) { const q = hexToRgb(color), l = Math.round(lum3(q.r, q.g, q.b)); color = rgbToHex(l, l, l); }
  if (kind === 'pencil') o.hardness = 100;
  Object.assign(BE, { kind, T, d, o, isMask, color, active: true, rest: 0, moved: false, rect: null, srcOff: cloneState.offset, stroke: newCanvas(W, H), live: newCanvas(W, H), pts: [], sm: { x: p.x, y: p.y }, sampled: null, tipKey: '', rnd: mkRnd(Date.now() & 0xffff) });
  BE.live.getContext('2d').drawImage(T.canvas, 0, 0);
  if (!PAINT.has(kind)) { BE.work = newCanvas(W, H); BE.wg = BE.work.getContext('2d', { willReadFrequently: true }); BE.wg.drawImage(T.canvas, 0, 0); if (o.finger && kind === 'smudge') BE.smudge = null; else BE.smudge = undefined; if (kind === 'sharpt' || kind === 'blurt') BE.orig = T.canvas; }
  const pr = pressureOf(e);
  if (e.shiftKey && BE.lastEnd && BE.lastEndLayer === (T.L && T.L.id)) { BE.last = BE.lastEnd; brushLine(p, pr); } else { BE.last = { x: p.x, y: p.y }; dab(p.x, p.y, pr); }
  d.live = { kind: T.kind, layerId: T.L && T.L.id, canvas: BE.live, mode: 'replace' };
  BE.dirty = true; requestRender(); return true;
}
function addRect(x, y, r) { const q = { x: Math.floor(x - r) - 2, y: Math.floor(y - r) - 2, w: Math.ceil(r * 2) + 4, h: Math.ceil(r * 2) + 4 }; BE.rect = BE.rect ? unionBounds([BE.rect, q]) : q; BE.all = BE.all ? unionBounds([BE.all, q]) : q; }
function dab(x, y, pr) {
  const o = BE.o, k = BE.kind, R = BE.rnd; let s = o.size * (o.pSize && pr < 1 ? 0.1 + 0.9 * pr : 1) * (1 - o.jSize / 100 * R()), a = o.flow / 100 * (o.pOpacity ? pr : 1) * (1 - o.jOpacity / 100 * R());
  if (o.scatter) { const q = R() * 6.283, m = (R() - 0.5) * 2 * o.size * o.scatter / 100; x += Math.cos(q) * m; y += Math.sin(q) * m; }
  s = Math.max(1, s); if (k === 'pencil') { x = Math.floor(x) + (Math.round(s) % 2 ? 0.5 : 0); y = Math.floor(y) + (Math.round(s) % 2 ? 0.5 : 0); }
  addRect(x, y, s * 0.75 + 2);
  if (!PAINT.has(k)) { pixelDab(x, y, s, a * o.opacity / 100); return; }
  let col = BE.color; if (o.jHue && !BE.isMask) { const c = hexToRgb(col), q = rgbToHsl(c.r, c.g, c.b), n = hslToRgb((q[0] + (R() - 0.5) * o.jHue / 50 + 1) % 1, q[1], clamp(q[2] + (R() - 0.5) * o.jHue / 200, 0, 1)); col = rgbToHex(n[0], n[1], n[2]); BE.tipKey = ''; }
  if (BE.tipKey !== col) { BE.tip = makeTip(o, col); BE.tipKey = col; if (k === 'pencil') { const i = getData(BE.tip); for (let q = 3; q < i.data.length; q += 4) i.data[q] = i.data[q] > 127 ? 255 : 0; putData(BE.tip, i); } }
  const g = BE.stroke.getContext('2d'), w = BE.tip.width * s / o.size; g.globalAlpha = a; g.imageSmoothingEnabled = k !== 'pencil';
  const ang = o.jAngle ? R() * 6.283 * o.jAngle / 100 : 0;
  if (['clone', 'heal', 'patstamp', 'history'].includes(k)) { const n = Math.ceil(w), t = temp('cdab', n, n), tg = t.getContext('2d'), X = Math.round(x - n / 2), Y = Math.round(y - n / 2), of = k === 'clone' || k === 'heal' ? BE.srcOff : { x: 0, y: 0 }; tg.drawImage(BE.source, -(X + of.x), -(Y + of.y)); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(BE.tip, 0, 0, n, n); g.drawImage(t, X, Y); }
  else if (ang) { g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(BE.tip, -w / 2, -w / 2, w, w); g.restore(); } else if (k === 'pencil') g.drawImage(BE.tip, Math.round(x - w / 2), Math.round(y - w / 2), Math.round(w), Math.round(w)); else g.drawImage(BE.tip, x - w / 2, y - w / 2, w, w);
}
/* Narzędzia działające bezpośrednio na pikselach */
function pixelDab(x, y, s, st) {
  const { d, o, kind: k, wg } = BE, n = Math.ceil(s) + 2, X = Math.round(x - n / 2), Y = Math.round(y - n / 2), x0 = Math.max(0, X), y0 = Math.max(0, Y), w = Math.min(d.width, X + n) - x0, hh = Math.min(d.height, Y + n) - y0; if (w < 1 || hh < 1) return;
  const key = n + ''; if (BE.wKey !== key) { BE.wt = getData(makeTip(o, '#000000', s)).data; BE.wN = Math.ceil(Math.max(1, s)) + 2; BE.wKey = key; }
  const I = wg.getImageData(x0, y0, w, hh), a = I.data, wt = (px, py) => { const q = px + x0 - X, z = py + y0 - Y; return q < BE.wN && z < BE.wN ? BE.wt[(z * BE.wN + q) * 4 + 3] / 255 : 0; };
  if (k === 'smudge') { const S = BE.smudge && BE.smudge.n === n ? BE.smudge : null, nx = new Float32Array(n * n * 4), fc = hexToRgb(App.fg); for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const q = (j * w + i) * 4, z = ((j + y0 - Y) * n + i + x0 - X) * 4, m = wt(i, j) * st; const al = a[q + 3]; let r = a[q] * al, g = a[q + 1] * al, b = a[q + 2] * al, A = al; if (S && S.b[z + 3] >= 0) { r += (S.b[z] - r) * m; g += (S.b[z + 1] - g) * m; b += (S.b[z + 2] - b) * m; A += (S.b[z + 3] - A) * m; if (A > 0) { a[q] = r / A; a[q + 1] = g / A; a[q + 2] = b / A; } a[q + 3] = A; } else if (BE.smudge === null) { r = fc.r * 255; g = fc.g * 255; b = fc.b * 255; A = 255; } nx[z] = r; nx[z + 1] = g; nx[z + 2] = b; nx[z + 3] = A; } if (w < n || hh < n) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i + X < x0 || j + Y < y0 || i + X >= x0 + w || j + Y >= y0 + hh) nx[(j * n + i) * 4 + 3] = -1; BE.smudge = { n, b: nx }; wg.putImageData(I, x0, y0); return; }
  let ref = null; if (k === 'bgerase' || k === 'recolor') { const cx = clamp(Math.floor(x) - x0, 0, w - 1), cy = clamp(Math.floor(y) - y0, 0, hh - 1), q = (cy * w + cx) * 4; if (k === 'bgerase' && o.sampling === 'bg') { const c = hexToRgb(App.bg); ref = [c.r, c.g, c.b]; } else if (o.sampling === 'once' && BE.sampled) ref = BE.sampled; else if (a[q + 3] > 10) ref = [a[q], a[q + 1], a[q + 2]]; BE.sampled = BE.sampled || ref; if (!ref) return; }
  const fg = hexToRgb(App.fg), fh = rgbToHsl(fg.r, fg.g, fg.b), src = k === 'blurt' || k === 'sharpt' ? new Uint8ClampedArray(a) : null;
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const m = wt(i, j); if (m <= 0) continue; const q = (j * w + i) * 4; let r = a[q], g = a[q + 1], b = a[q + 2]; if (!a[q + 3]) continue;
    if (k === 'dodge' || k === 'burn') { const l = lum3(r, g, b) / 255, rg = o.range === 's' ? clamp(1.3 - l * 2, 0, 1) : o.range === 'h' ? clamp(l * 2 - 0.5, 0, 1) : 1 - Math.abs(l - 0.5) * 1.1, e = m * st * rg * 0.35; const f = k === 'dodge' ? v => v + (255 - v) * e * (0.3 + v / 255) : v => v * (1 - e * 0.85); a[q] = f(r); a[q + 1] = f(g); a[q + 2] = f(b); }
    else if (k === 'sponge') { const l = lum3(r, g, b), e = m * st * 0.3 * (o.smode === 'sat' ? 1 : -1); a[q] = r + (r - l) * e; a[q + 1] = g + (g - l) * e; a[q + 2] = b + (b - l) * e; }
    else if (k === 'bgerase') { const t = o.tolerance * 2.55, D = Math.max(Math.abs(r - ref[0]), Math.abs(g - ref[1]), Math.abs(b - ref[2])); if (o.protect && Math.max(Math.abs(r - fg.r), Math.abs(g - fg.g), Math.abs(b - fg.b)) < t / 2) continue; const e = clamp((t - D) / Math.max(1, t * 0.35), 0, 1) * m; a[q + 3] *= 1 - e; }
    else if (k === 'recolor') { const t = o.tolerance * 2.55, D = Math.max(Math.abs(r - ref[0]), Math.abs(g - ref[1]), Math.abs(b - ref[2])), e = clamp((t - D) / Math.max(1, t * 0.35), 0, 1) * m * st; if (e <= 0) continue; const c = rgbToHsl(r, g, b), n2 = o.rmode === 'hue' ? hslToRgb(fh[0], c[1], c[2]) : o.rmode === 'saturation' ? hslToRgb(c[0], fh[1], c[2]) : o.rmode === 'luminosity' ? hslToRgb(c[0], c[1], fh[2]) : hslToRgb(fh[0], fh[1], c[2]); a[q] = r + (n2[0] - r) * e; a[q + 1] = g + (n2[1] - g) * e; a[q + 2] = b + (n2[2] - b) * e; }
    else { let R = 0, G = 0, B = 0, A = 0, c = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const z = (clamp(j + v, 0, hh - 1) * w + clamp(i + u, 0, w - 1)) * 4, al = src[z + 3]; R += src[z] * al; G += src[z + 1] * al; B += src[z + 2] * al; A += al; c++; } if (!A) continue; R /= A; G /= A; B /= A; const e = m * st * (k === 'blurt' ? 1 : -0.55); a[q] = r + (R - r) * e; a[q + 1] = g + (G - g) * e; a[q + 2] = b + (B - b) * e; if (k === 'blurt') a[q + 3] += (A / c - a[q + 3]) * e; }
  }
  wg.putImageData(I, x0, y0);
}
function brushLine(p, pr) {
  const o = BE.o; if (o.smooth && BE.pts) { const k = 1 - o.smooth / 100 * 0.92; BE.sm = { x: BE.sm.x + (p.x - BE.sm.x) * k, y: BE.sm.y + (p.y - BE.sm.y) * k }; BE.target = p; p = BE.sm; }
  const dx = p.x - BE.last.x, dy = p.y - BE.last.y, dist = Math.hypot(dx, dy), sp = Math.max(0.5, o.size * (PAINT.has(BE.kind) ? o.spacing : Math.max(o.spacing, 12)) / 100); let pos = sp - BE.rest;
  while (pos <= dist) { const k = dist ? pos / dist : 0; dab(BE.last.x + dx * k, BE.last.y + dy * k, pr); pos += sp; }
  BE.rest = dist - (pos - sp); BE.last = { x: p.x, y: p.y }; BE.dirty = true; BE.pr = pr;
}
function paintStroke(R) { // przelicza BE.live w obszarze R
  const { d, T, kind: k, o } = BE, lv = BE.live.getContext('2d'), box = [R.x, R.y, R.w, R.h, R.x, R.y, R.w, R.h]; resetCtx(lv); lv.clearRect(R.x, R.y, R.w, R.h);
  const sel = d.sel && T.kind !== 'quick' ? d.sel : null;
  if (!PAINT.has(k)) { if (!sel) { lv.drawImage(BE.work, ...box); return; } lv.drawImage(T.canvas, ...box); const m = grab(d.width, d.height), g = m.getContext('2d'); g.drawImage(BE.work, ...box); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel, 0, 0); lv.globalCompositeOperation = 'destination-out'; lv.drawImage(sel, ...box); lv.globalCompositeOperation = 'lighter'; lv.drawImage(m, ...box); resetCtx(lv); drop(m); return; }
  lv.drawImage(T.canvas, ...box); let s = BE.stroke, own = null;
  if (sel) { own = grab(d.width, d.height); const g = own.getContext('2d'); g.drawImage(s, ...box); g.globalCompositeOperation = 'destination-in'; g.drawImage(sel, 0, 0); s = own; }
  if (k === 'eraser' && !BE.isMask) { lv.globalAlpha = o.opacity / 100; lv.globalCompositeOperation = 'destination-out'; lv.drawImage(s, ...box); resetCtx(lv); }
  else if (T.L && T.L.lockA && T.kind === 'layer') { const q = grab(d.width, d.height), g = q.getContext('2d'); g.drawImage(s, ...box); g.globalCompositeOperation = 'destination-in'; g.drawImage(T.canvas, 0, 0); blendDraw(lv, q, o.mode, o.opacity / 100, R); drop(q); }
  else blendDraw(lv, s, k === 'spot' ? 'source-over' : o.mode, k === 'spot' ? 0.45 : o.opacity / 100, R);
  if (own) drop(own);
}
function updateBrushLive() {
  if (!BE.active || !BE.dirty) return; const { d, T } = BE; let R = BE.rect; BE.rect = null; BE.dirty = false; if (!R) return;
  const x = clamp(R.x, 0, d.width), y = clamp(R.y, 0, d.height); R = { x, y, w: clamp(R.x + R.w, 0, d.width) - x, h: clamp(R.y + R.h, 0, d.height) - y }; if (R.w < 1 || R.h < 1) return;
  paintStroke(R); markDirty(d, T.kind === 'quick' || partialOk(d, T.L) ? R : null);
}
App.preRender.push(updateBrushLive);
async function brushEnd() {
  if (!BE.active) return; const { d, T, kind: k, o } = BE;
  if (o.smooth && BE.target) { const s = o.smooth; o.smooth = 0; brushLine(BE.target, BE.pr || 1); o.smooth = s; BE.target = null; }
  updateBrushLive(); BE.active = false; BE.lastEnd = BE.last; BE.lastEndLayer = T.L && T.L.id; BE.all = BE.all || null; let out = BE.live;
  if (k === 'spot' || k === 'heal') {
    const m = BE.stroke; if (d.sel) { const g = m.getContext('2d'); resetCtx(g); g.globalCompositeOperation = 'destination-in'; g.drawImage(d.sel, 0, 0); }
    busy(true, 'Korygowanie…'); await nextFrame();
    try { const base = o.sample === 'all' && k === 'spot' ? flatten(d) : T.canvas; if (k === 'heal') { const full = newCanvas(d.width, d.height); full.getContext('2d').drawImage(BE.source, -BE.srcOff.x, -BE.srcOff.y); const a = resizeAlpha(m, 0); out = healInto(T.canvas, full, a); } else { const a = resizeAlpha(m, 1); out = contentAwareFill(base, a); if (base !== T.canvas) out = lerpCanvas(T.canvas, out, a); } } finally { busy(false); }
  }
  d.live = null; BE.source = null; BE.all = null; BE.wKey = ''; commitTarget(T, BRUSH_NAMES[k], out);
}
function brushOverlay(kind) {
  return (g, z) => {
    if (!App.hover || App.altDown && ['brush', 'pencil'].includes(kind)) return; const src = App.altDown && !BE.active && ['clone', 'heal'].includes(kind); const o = TO[kind], r = o.size / 2, X = App.hover.x, Y = App.hover.y, el = q => { g.beginPath(); g.ellipse(X, Y, Math.max(q, 1 / z), Math.max(q * (o.round || 100) / 100, 1 / z), -(o.angle || 0) * Math.PI / 180, 0, Math.PI * 2); };
    if (!src) {
    g.lineWidth = 1 / z; el(r); g.strokeStyle = 'rgba(0,0,0,.8)'; g.stroke(); el(Math.max(r - 1 / z, 0.5 / z)); g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
    if (r * z < 4) { g.beginPath(); const s = 9 / z, t = 5 / z; g.moveTo(X - s, Y); g.lineTo(X - t, Y); g.moveTo(X + t, Y); g.lineTo(X + s, Y); g.moveTo(X, Y - s); g.lineTo(X, Y - t); g.moveTo(X, Y + t); g.lineTo(X, Y + s); g.strokeStyle = '#000'; g.stroke(); }
    drawBrushCursor(g, X, Y, r, App.tools[App.altDown && kind === 'dodge' ? 'burn' : App.altDown && kind === 'burn' ? 'dodge' : kind].icon);
    }
    if (kind === 'eraser' || !['clone', 'heal'].includes(kind) || !cloneState.src) return; let sx = cloneState.src.x, sy = cloneState.src.y; if (cloneState.offset && (o.aligned || BE.active)) { sx = X + cloneState.offset.x; sy = Y + cloneState.offset.y; }
    const s = 6 / z; g.beginPath(); g.moveTo(sx - s, sy); g.lineTo(sx + s, sy); g.moveTo(sx, sy - s); g.lineTo(sx, sy + s); g.strokeStyle = '#fff'; g.lineWidth = 3 / z; g.stroke(); g.strokeStyle = '#000'; g.lineWidth = 1 / z; g.stroke();
  };
}
function resizeBrush(f) { const t = App.tool && TO[App.tool.id]; if (!t || t.size == null) return; const s = t.size, st = s < 10 ? 1 : s < 50 ? 5 : s < 100 ? 10 : s < 300 ? 25 : 50; t.size = clamp(f > 0 ? Math.floor(s / st) * st + st : Math.ceil(s / st) * st - st, 1, 2500); saveToolOptions(); refreshOptions(); requestRender(); }
function brushTool(id, name, key, ic, hintText, extra) {
  return { id, name, key, icon: ic, cursor: 'none', brush: true, hint: hintText, options(bar) { brushBar(bar, id, extra); },
    down(p, e) { if (e.altKey) { if (id === 'clone' || id === 'heal') { cloneState.src = { x: p.x, y: p.y }; cloneState.offset = null; cloneState.doc = App.cur; toast('Ustawiono źródło'); requestRender(); return; } if (id === 'brush' || id === 'pencil') { App.tools.eyedrop.pick(p, { altKey: false }); this.picking = true; return; } if (id === 'dodge' || id === 'burn') { this.swap = true; brushBegin(id === 'dodge' ? 'burn' : 'dodge', p, e); return; } } brushBegin(id, p, e); },
    move(p, e, pts) { if (this.picking) { App.tools.eyedrop.pick(p, { altKey: false }); return; } if (BE.active) pts.forEach(q => brushLine(q.p, q.pr)); requestRender(); }, up() { if (this.picking) { this.picking = false; return; } brushEnd(); }, overlay: brushOverlay(id), cancel() { if (BE.active) brushEnd(); } };
}
function brushPopup(x, y, id) { // panel pędzla (prawy klik / strzałka przy końcówce)
  const o = TO[id], ch = () => { saveToolOptions(); refreshOptions(); requestRender(); };
  const c = h('div', { class: 'form brush-pop' }, slider({ label: 'Rozmiar', min: 1, max: 1000, value: o.size, unit: 'px', onInput: v => { o.size = v; ch(); } }), slider({ label: 'Twardość', min: 0, max: 100, value: o.hardness, unit: '%', onInput: v => { o.hardness = v; ch(); } }), h('div', { class: 'preset-grid' }, BRUSH_PRESETS.map(([n, p]) => { const t = makeTip(Object.assign({}, BR, p, { size: 26 }), css('--tx').trim() || '#ffffff'); return h('button', { title: n, onclick: () => { Object.assign(o, { round: 100, angle: 0, flow: 100, scatter: 0, jSize: 0, jAngle: 0, jOpacity: 0, jHue: 0, pOpacity: false }, p); ch(); updateSidePanels(); closePopover(); } }, t, h('span', null, n)); }), userTips.map((t, i) => h('button', { title: t.name, onclick: () => { Object.assign(o, { tip: 'u' + i, spacing: 25 }); ch(); closePopover(); } }, (() => { const q = newCanvas(28, 28), k = 26 / Math.max(t.c.width, t.c.height); q.getContext('2d').drawImage(silhouette(t.c, css('--tx').trim() || '#fff'), 1, 1, t.c.width * k, t.c.height * k); return q; })(), h('span', null, t.name)))));
  popover(c, x, y);
}
