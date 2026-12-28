'use strict';
/* ===== Warstwy wektorowe: tekst, kształty, obiekty inteligentne, wypełnienia + przekształcanie ===== */

/* ---- Ścieżki ---- podścieżka: {closed, pts:[{x,y,ix,iy,ox,oy}]} (uchwyty w bezwzględnych współrzędnych) */
const pt0 = (x, y) => ({ x, y, ix: x, iy: y, ox: x, oy: y });
function tracePath(g, subs) {
  subs.forEach(s => {
    if (!s.pts.length) return;
    g.moveTo(s.pts[0].x, s.pts[0].y);
    for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i]; g.bezierCurveTo(a.ox, a.oy, b.ix, b.iy, b.x, b.y); }
    if (s.closed && s.pts.length > 1) { const a = s.pts[s.pts.length - 1], b = s.pts[0]; g.bezierCurveTo(a.ox, a.oy, b.ix, b.iy, b.x, b.y); g.closePath(); }
  });
}
function mapSubs(subs, f) { return subs.map(s => ({ closed: s.closed, pts: s.pts.map(p => { const a = f(p.x, p.y), i = f(p.ix, p.iy), o = f(p.ox, p.oy); return { x: a.x, y: a.y, ix: i.x, iy: i.y, ox: o.x, oy: o.y }; }) })); }
const cloneSubs = subs => mapSubs(subs, (x, y) => ({ x, y }));
function subsBounds(subs) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; subs.forEach(s => s.pts.forEach(p => [[p.x, p.y], [p.ix, p.iy], [p.ox, p.oy]].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }))); return x1 < x0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
const poly = (pts, closed = true) => [{ closed, pts: pts.map(p => pt0(p[0], p[1])) }];
const KAPPA = 0.5522847;
function rectSubs(x, y, w, hh, r = 0) {
  r = clamp(r, 0, Math.min(w, hh) / 2);
  if (!r) return poly([[x, y], [x + w, y], [x + w, y + hh], [x, y + hh]]);
  const k = r * (1 - KAPPA), P = (X, Y, ix, iy, ox, oy) => ({ x: X, y: Y, ix, iy, ox, oy }), X = x + w, Y = y + hh;
  return [{ closed: true, pts: [P(x + r, y, x + k, y, x + r, y), P(X - r, y, X - r, y, X - k, y), P(X, y + r, X, y + k, X, y + r), P(X, Y - r, X, Y - r, X, Y - k), P(X - r, Y, X - k, Y, X - r, Y), P(x + r, Y, x + r, Y, x + k, Y), P(x, Y - r, x, Y - k, x, Y - r), P(x, y + r, x, y + r, x, y + k)] }];
}
function ellipseSubs(x, y, w, hh) { const a = w / 2, b = hh / 2, cx = x + a, cy = y + b, k = KAPPA, P = (X, Y, dx, dy) => ({ x: X, y: Y, ix: X - dx, iy: Y - dy, ox: X + dx, oy: Y + dy }); return [{ closed: true, pts: [P(cx, y, a * k, 0), P(x + w, cy, 0, b * k), P(cx, y + hh, -a * k, 0), P(x, cy, 0, -b * k)] }]; }
function ngonSubs(x, y, w, hh, n, star) { const p = [], t = star < 100 ? n * 2 : n; for (let i = 0; i < t; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / t, r = star < 100 && i % 2 ? star / 100 : 1; p.push([x + w / 2 + Math.cos(a) * r * w / 2, y + hh / 2 + Math.sin(a) * r * hh / 2]); } return poly(p); }
function lineSubs(a, b, w, arrow) { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, q = w / 2, f = (t, s) => [a.x + ux * t - uy * s, a.y + uy * t + ux * s]; if (!arrow) return poly([f(0, -q), f(l, -q), f(l, q), f(0, q)]); const hl = Math.min(l, Math.max(10, w * 4)), hw = hl * 0.5; return poly([f(0, -q), f(l - hl, -q), f(l - hl, -hw), f(l, 0), f(l - hl, hw), f(l - hl, q), f(0, q)]); }
const CUSTOM_SHAPES = {
  heart: ['Serce', () => [{ closed: true, pts: [{ x: .5, y: .25, ix: .5, iy: .1, ox: .5, oy: .1 }, { x: .25, y: 0, ix: .4, iy: 0, ox: .1, oy: 0 }, { x: 0, y: .3, ix: 0, iy: .12, ox: 0, oy: .6 }, { x: .5, y: 1, ix: .35, iy: .82, ox: .65, oy: .82 }, { x: 1, y: .3, ix: 1, iy: .6, ox: 1, oy: .12 }, { x: .75, y: 0, ix: .9, iy: 0, ox: .6, oy: 0 }] }]],
  star: ['Gwiazda', () => ngonSubs(0, 0, 1, 1, 5, 40)], arrow: ['Strzałka', () => poly([[0, .3], [.6, .3], [.6, 0], [1, .5], [.6, 1], [.6, .7], [0, .7]])],
  bubble: ['Dymek', () => { const r = rectSubs(0, 0, 1, .75, .14)[0]; r.pts.splice(5, 0, pt0(.45, .75), pt0(.2, 1), pt0(.25, .75)); return [r]; }],
  check: ['Znacznik', () => poly([[0, .55], [.15, .4], [.38, .62], [.85, .08], [1, .22], [.4, .95]])], bolt: ['Błyskawica', () => poly([[.55, 0], [.1, .58], [.45, .58], [.35, 1], [.9, .38], [.52, .38], [.75, 0]])],
  ring: ['Pierścień', () => [...ellipseSubs(0, 0, 1, 1), ...ellipseSubs(.2, .2, .6, .6)]], plus: ['Krzyż', () => poly([[.35, 0], [.65, 0], [.65, .35], [1, .35], [1, .65], [.65, .65], [.65, 1], [.35, 1], [.35, .65], [0, .65], [0, .35], [.35, .35]])],
  drop: ['Kropla', () => [{ closed: true, pts: [pt0(.5, 0), { x: 1, y: .65, ix: .95, iy: .42, ox: 1, oy: .86 }, { x: .5, y: 1, ix: .78, iy: 1, ox: .22, oy: 1 }, { x: 0, y: .65, ix: 0, iy: .86, ox: .05, oy: .42 }] }]],
};
function drawShapeTo(g, S) {
  g.beginPath(); tracePath(g, S.subs);
  if (S.fill) { g.fillStyle = S.fill; g.fill('evenodd'); }
  if (S.stroke && S.width > 0) { g.strokeStyle = S.stroke; g.lineWidth = S.width; g.lineJoin = S.join || 'miter'; g.lineCap = S.cap || 'butt'; g.setLineDash((S.dash || []).map(x => x * S.width)); g.stroke(); g.setLineDash([]); }
}

/* ---- Tekst ---- */
const TEXT_DEF = { family: 'Segoe UI', weight: 400, italic: false, size: 48, leading: 0, tracking: 0, sx: 100, sy: 100, base: 0, caps: 'none', under: false, strike: false, align: 'left', color: '#000000', indent: 0, spaceBefore: 0 };
function setTextFont(g, t) { g.font = `${t.italic ? 'italic ' : ''}${t.weight} ${t.size}px "${t.family}", "Segoe UI"`; g.letterSpacing = t.tracking * t.size / 1000 + 'px'; g.fontVariantCaps = t.caps === 'small' ? 'small-caps' : 'normal'; g.wordSpacing = '0px'; g.fontKerning = 'normal'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; }
function layoutText(t) { // linie: {s, from, x, y, w, ws, adv[]} w układzie lokalnym (punkt = linia bazowa, akapit = lewy górny róg)
  const g = temp('txtm', 4, 4).getContext('2d'); setTextFont(g, t);
  const tr = s => t.caps === 'all' ? s.toLocaleUpperCase('pl') : s, k = t.sx / 100, W = s => g.measureText(tr(s)).width * k, lead = t.leading || t.size * 1.2, lines = [];
  let pos = 0, y = t.boxW ? t.size * t.sy / 100 * 0.93 : 0;
  t.text.split('\n').forEach((para, pi) => {
    if (pi) y += t.spaceBefore || 0;
    const rows = []; let ind = t.boxW ? t.indent || 0 : 0;
    if (!t.boxW) rows.push([para, 0]); else {
      let st = 0, last = -1;
      for (let i = 0; i <= para.length; i++) {
        if (i < para.length && para[i] !== ' ') { if (i + 1 < para.length) { if (W(para.slice(st, i + 1)) + (rows.length ? 0 : ind) <= t.boxW || i === st) continue; } else if (W(para.slice(st)) + (rows.length ? 0 : ind) <= t.boxW || i === st) continue; const cut = last >= st ? last + 1 : i; rows.push([para.slice(st, cut), st]); st = cut; last = -1; i = cut - 1; continue; }
        if (para[i] === ' ') last = i;
      }
      rows.push([para.slice(st), st]);
    }
    rows.forEach(([s, off], ri) => {
      const vis = t.boxW && ri < rows.length - 1 ? s.replace(/ +$/, '') : s, w = W(vis), sp = (vis.match(/ /g) || []).length, i0 = ri ? 0 : ind;
      const ws = t.align === 'justify' && t.boxW && ri < rows.length - 1 && sp ? (t.boxW - i0 - w) / sp / k : 0, BW = t.boxW || 0, fw = w + ws * sp * k;
      const x = t.align === 'center' ? (BW - fw) / 2 : t.align === 'right' ? BW - fw : i0;
      g.wordSpacing = ws + 'px'; const adv = [0]; for (let i = 1; i <= s.length; i++) adv.push(W(s.slice(0, i))); g.wordSpacing = '0px';
      lines.push({ s: tr(s), n: s.length, from: pos + off, x, y, w: fw, ws, adv });
      y += lead;
    });
    pos += para.length + 1;
  });
  return lines;
}
function textBox(t, lines = layoutText(t)) { // prostokąt lokalny
  if (t.boxW) return { x: 0, y: 0, w: t.boxW, h: t.boxH };
  const s = t.size * t.sy / 100, x0 = Math.min(...lines.map(l => l.x)), x1 = Math.max(...lines.map(l => l.x + l.w));
  return { x: x0, y: lines[0].y - s, w: Math.max(2, x1 - x0), h: lines[lines.length - 1].y - lines[0].y + s * 1.3 };
}
function drawTextTo(g, t) {
  layoutText(t).forEach(l => {
    if (t.boxW && l.y - t.size > t.boxH) return;
    g.save(); g.translate(l.x, l.y - t.base); g.scale(t.sx / 100, t.sy / 100); setTextFont(g, t); g.wordSpacing = l.ws + 'px'; g.fillStyle = t.color; g.fillText(l.s, 0, 0);
    const w = l.w / (t.sx / 100), th = Math.max(1, t.size / 16); if (t.under) g.fillRect(0, t.size * 0.12, w, th); if (t.strike) g.fillRect(0, -t.size * 0.28, w, th);
    g.restore();
  });
}
const textName = s => (s.replace(/\s+/g, ' ').trim().slice(0, 30) || (LANG.en ? 'Text' : 'Tekst'));

/* ---- Odtwarzanie rastra z danych wektorowych ---- */
function rebuildLayer(L, W, H) {
  if (L.text) {
    const t = L.text, b = textBox(t), pad = t.size * 0.6 + 4, q = [[b.x - pad, b.y - pad], [b.x + b.w + pad, b.y - pad], [b.x + b.w + pad, b.y + b.h + pad], [b.x - pad, b.y + b.h + pad]].map(p => mat3pt(t.m, p[0], p[1]));
    const x0 = Math.floor(Math.min(...q.map(p => p.x))), y0 = Math.floor(Math.min(...q.map(p => p.y))), x1 = Math.ceil(Math.max(...q.map(p => p.x))), y1 = Math.ceil(Math.max(...q.map(p => p.y)));
    const c = newCanvas(Math.min(16000, x1 - x0), Math.min(16000, y1 - y0)), g = c.getContext('2d'), m = t.m; g.setTransform(m[0], m[3], m[1], m[4], m[2] - x0, m[5] - y0); drawTextTo(g, t); resetCtx(g);
    setContent(L, W, H, c, x0, y0);
  } else if (L.shape) {
    const b = subsBounds(L.shape.subs); if (!b) { L.canvas = newCanvas(W, H); L.ext = null; return; }
    const pad = (L.shape.stroke ? L.shape.width * 2 : 0) + 3, x0 = Math.floor(b.x - pad), y0 = Math.floor(b.y - pad), c = newCanvas(clamp(b.w + pad * 2 + 2, 1, 16000), clamp(b.h + pad * 2 + 2, 1, 16000)), g = c.getContext('2d'); g.translate(-x0, -y0); drawShapeTo(g, L.shape); resetCtx(g);
    setContent(L, W, H, c, x0, y0);
  } else if (L.smart) { const r = warpCanvas(L.smart.src, 0, 0, L.smart.m); setContent(L, W, H, r.c, r.x, r.y); }
  else if (L.fillc) {
    const f = L.fillc, c = newCanvas(W, H), g = c.getContext('2d'); L.ext = null;
    if (f.type === 'solid') { g.fillStyle = f.color; g.fillRect(0, 0, W, H); }
    else if (f.type === 'pattern') { g.fillStyle = patternFill(g, f.pattern, f.scale / 100); g.fillRect(0, 0, W, H); }
    else { const a = f.angle * Math.PI / 180, r = (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * H) / 2 * f.scale / 100; paintGradient(g, W, H, f.gtype, f.grad, f.gtype === 'linear' ? { x: W / 2 - Math.cos(a) * r, y: H / 2 + Math.sin(a) * r } : { x: W / 2, y: H / 2 }, { x: W / 2 + Math.cos(a) * r, y: H / 2 - Math.sin(a) * r }, f.reverse); }
    L.canvas = c;
  }
}
function xformMask(c, M, W, H, smooth) {
  const p = c.getContext('2d').getImageData(0, 0, 1, 1).data, o = newMask(W, H, rgbToHex(p[0], p[1], p[2])), r = warpCanvas(c, 0, 0, M, smooth);
  o.getContext('2d').drawImage(r.c, r.x, r.y); return o;
}
/* Przekształca warstwę macierzą M; W,H – rozmiar docelowego dokumentu */
function xformLayer(L, d, M, W, H, { smooth = true, mask = 'link', noExt } = {}) {
  if (L.mask && (mask === 'all' || L.maskLink)) L.mask = xformMask(L.mask, M, W, H, smooth);
  if (L.group || L.adj) return;
  const af = isAffine(M);
  if (L.fillc) { if (mask === 'all') rebuildLayer(L, W, H); return; }
  if (L.text && af) { L.text = Object.assign({}, L.text, { m: mat3mul(M, L.text.m) }); rebuildLayer(L, W, H); }
  else if (L.shape) {
    const S = L.shape, k = af ? Math.sqrt(Math.abs(M[0] * M[4] - M[1] * M[3])) : 1; let live = null;
    if (S.live && af && Math.abs(M[1]) < 1e-9 && Math.abs(M[3]) < 1e-9) { const v = S.live, p = mat3pt(M, v.x, v.y), q = mat3pt(M, v.x + v.w, v.y + v.h); live = { type: v.type, x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y), r: v.r * k }; }
    L.shape = Object.assign({}, S, { subs: live && live.type === 'rect' ? rectSubs(live.x, live.y, live.w, live.h, live.r) : mapSubs(S.subs, (x, y) => mat3pt(M, x, y)), width: S.width * k, live }); rebuildLayer(L, W, H);
  } else if (L.smart) { L.smart = Object.assign({}, L.smart, { m: mat3mul(M, L.smart.m) }); rebuildLayer(L, W, H); }
  else { L.text = null; const f = fullContent(L, d), r = warpCanvas(f.c, f.x, f.y, M, smooth); setContent(L, W, H, r.c, r.x, r.y); }
  if (noExt) L.ext = null;
}
/* Przekształcenie całego dokumentu */
function docXform(d, M, W, H, opt = {}) {
  d.layers.forEach(L => xformLayer(L, d, M, W, H, Object.assign({ mask: 'all' }, opt)));
  const one = c => { const r = warpCanvas(c, 0, 0, M), o = newCanvas(W, H); o.getContext('2d').drawImage(r.c, r.x, r.y); return o; };
  d.channels = d.channels.map(c => ({ name: c.name, c: xformMask(c.c, M, W, H) }));
  const P = s => mapSubs(s, (x, y) => mat3pt(M, x, y)); if (d.work) d.work = P(d.work); d.paths = d.paths.map(p => ({ name: p.name, subs: P(p.subs) }));
  const v = [], hh = []; d.guides.v.forEach(x => { const a = mat3pt(M, x, 0), b = mat3pt(M, x, 1); if (Math.abs(a.x - b.x) < 1e-6) v.push(a.x); else if (Math.abs(a.y - b.y) < 1e-6) hh.push(a.y); }); d.guides.h.forEach(y => { const a = mat3pt(M, 0, y), b = mat3pt(M, 1, y); if (Math.abs(a.y - b.y) < 1e-6) hh.push(a.y); else if (Math.abs(a.x - b.x) < 1e-6) v.push(a.x); }); d.guides = { v, h: hh };
  const sel = d.sel && opt.keepSel ? one(d.sel) : null;
  if (d.quick) d.quick = xformMask(d.quick, M, W, H);
  d.width = W; d.height = H; d.composite = newCanvas(W, H); d.lastSel = null; applySelection(d, sel);
}

/* ===== Swobodne przekształcanie (Ctrl+T) ===== */
const T3 = (x, y) => [1, 0, x, 0, 1, y, 0, 0, 1], S3 = (x, y) => [x, 0, 0, 0, y, 0, 0, 0, 1], R3 = a => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const about = (p, m) => mat3mul(T3(p.x, p.y), mat3mul(m, T3(-p.x, -p.y)));
const TRANSFORM = {
  id: 'transform', name: 'Przekształcanie swobodne', icon: 'transform', cursor: 'default', st: null,
  hint: 'Przeciągaj uchwyty. Shift = bez proporcji, Alt = od środka, Ctrl = zniekształcenie, poza ramką = obrót. Enter zatwierdza, Esc anuluje',
  start(kind = 'layers', mode = 'free') {
    const d = App.cur; if (!d || this.st) return; commitTool();
    const st = { d, kind, mode, M: ID3, items: [], before: snap(d) }, bs = [];
    if (kind === 'sel') { if (!d.sel) { toast('Brak zaznaczenia', 'warn'); return; } bs.push(contentBounds(d.sel)); }
    else if (kind === 'path') { if (!d.work) return; bs.push(subsBounds(d.work)); }
    else if (d.editMask && activeLayer(d).mask) { const L = activeLayer(d); st.kind = 'mask'; st.maskL = L; bs.push(contentBounds(maskAlpha(L.mask)) || { x: 0, y: 0, w: d.width, h: d.height }); }
    else {
      const all = affectedLayers(d), ls = all.filter(L => !L.group && !L.adj && !L.fillc);
      const lk = all.find(l => l.locked || l.lockM); if (lk) { toast(`Położenie warstwy „${lk.name}” jest zablokowane`, 'warn'); return; }
      ls.forEach(L => {
        const it = { id: L.id, mask: L.mask && L.maskLink ? L.mask : null };
        if (d.sel && isPixelLayer(L)) { it.c = maskedCopy(L.canvas, d); it.x = it.y = 0; it.base = cloneCanvas(L.canvas); const g = it.base.getContext('2d'); g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0); st.selMove = true; }
        else { const f = fullContent(L, d); it.c = f.c; it.x = f.x; it.y = f.y; }
        const b = contentBounds(it.c); if (!b) return; bs.push(L.shape ? subsBounds(L.shape.subs) : { x: b.x + it.x, y: b.y + it.y, w: b.w, h: b.h });
        const cut = newCanvas(b.w, b.h); cut.getContext('2d').drawImage(it.c, -b.x, -b.y); it.c = cut; it.x += b.x; it.y += b.y; st.items.push(it);
      });
    }
    st.b = unionBounds(bs); if (!st.b) { toast('Nie można przekształcić: warstwa jest pusta', 'warn'); return; }
    st.b.w = Math.max(1, st.b.w); st.b.h = Math.max(1, st.b.h); st.pivot = { x: st.b.x + st.b.w / 2, y: st.b.y + st.b.h / 2 };
    this.st = st; this.prev = App.tool && App.tool.id !== 'transform' ? App.tool.id : 'move'; App.tool = this; buildOptions(); this.update();
  },
  quad(M = this.st.M) { const b = this.st.b; return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(p => mat3pt(M, p[0], p[1])); },
  update() { this.st.dirty = true; if (this.bar) this.bar(); updateCursor(); requestRender(); },
  render() {
    const st = this.st; if (!st || !st.dirty) return; st.dirty = false; const d = st.d;
    if (st.kind === 'layers') {
      const map = new Map();
      st.items.forEach(it => { const o = newCanvas(d.width, d.height), g = o.getContext('2d'); if (it.base) g.drawImage(it.base, 0, 0); const r = warpCanvas(it.c, it.x, it.y, st.M); g.drawImage(r.c, r.x, r.y); map.set(it.id, { canvas: o, mask: it.mask && !it.base ? xformMask(it.mask, st.M, d.width, d.height) : null }); });
      d.live = { mode: 'multi', map }; markDirty(d);
    } else if (st.kind === 'mask') { d.live = { kind: 'mask', layerId: st.maskL.id, mode: 'replace', canvas: xformMask(st.maskL.mask, st.M, d.width, d.height) }; markDirty(d); }
  },
  finish(ok) {
    const st = this.st; if (!st) return; this.st = null; this.bar = null; const d = st.d, M = st.M; d.live = null;
    App.tool = App.tools[this.prev] || App.tools.move;
    if (ok && M.some((v, i) => Math.abs(v - ID3[i]) > 1e-9)) {
      const W = d.width, H = d.height, sel = () => { const r = warpCanvas(d.sel, 0, 0, M), o = newCanvas(W, H); o.getContext('2d').drawImage(r.c, r.x, r.y); applySelection(d, o); };
      if (st.kind === 'sel') sel(); else if (st.kind === 'path') d.work = mapSubs(d.work, (x, y) => mat3pt(M, x, y)); else if (st.kind === 'mask') layerById(d, st.maskL.id).mask = xformMask(st.maskL.mask, M, W, H);
      else {
        const done = new Set(st.items.map(i => i.id));
        st.items.forEach(it => { const L = layerById(d, it.id); if (it.base) { const r = warpCanvas(it.c, it.x, it.y, M), g = it.base.getContext('2d'); resetCtx(g); g.drawImage(r.c, r.x, r.y); L.canvas = it.base; } else xformLayer(L, d, M, W, H); });
        if (st.selMove) sel(); else affectedLayers(d).forEach(L => { if (!done.has(L.id) && L.mask && L.maskLink) L.mask = xformMask(L.mask, M, W, H); });
      }
      d.lastXform = M; pushState(d, st.kind === 'sel' ? 'Przekształcenie zaznaczenia' : 'Przekształcenie swobodne', st.before);
    } else markDirty(d);
    buildOptions(); updateCursor(); App.snapLines = [];
  },
  cancel(commit) { if (!this.st) return; this.finish(!!commit); return 'handled'; },
  apply(M) { this.st.M = mat3mul(M, this.st.M); this.st.pivot = mat3pt(M, this.st.pivot.x, this.st.pivot.y); this.update(); },
  hit(p) {
    const st = this.st, q = this.quad(), t = 9 / st.d.zoom, near = a => Math.hypot(p.x - a.x, p.y - a.y) < t;
    for (let i = 0; i < 4; i++) if (near(q[i])) return ['c', i];
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; if (near({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) return ['e', i]; }
    if (near(st.pivot)) return ['p'];
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, k = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2, 0, 1); if (Math.hypot(p.x - a.x - k * (b.x - a.x), p.y - a.y - k * (b.y - a.y)) < t * 0.7) return ['e', i]; }
    let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)); } if (Math.abs(s) === 4) return ['m'];
    return ['r'];
  },
  hoverCursor(p) { const st = this.st; if (!st) return 'default'; const [k, i] = st.drag ? st.drag.h : this.hit(p); if (k === 'm') return 'move'; if (k === 'p') return 'crosshair'; if (k === 'r') return CUR_ROTATE; const q = this.quad(), c = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }, a = k === 'c' ? q[i] : { x: (q[i].x + q[(i + 1) % 4].x) / 2, y: (q[i].y + q[(i + 1) % 4].y) / 2 }; const n = Math.round((Math.atan2(a.y - c.y, a.x - c.x) + st.d.rot) / (Math.PI / 4)); return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((n % 4) + 4) % 4]; },
  down(p, e) { const st = this.st; let hh = this.hit(p); if (st.mode === 'rotate' && hh[0] !== 'p') hh = ['r']; st.drag = { h: hh, p, M: st.M, pv: Object.assign({}, st.pivot), q: this.quad(), l: mat3pt(mat3inv(st.M), p.x, p.y) }; },
  move(p, e) {
    const st = this.st, D = st && st.drag; if (!D) return; const [k, i] = D.h, b = st.b, ctrl = e.ctrlKey, mode = st.mode; let G = null;
    if (k === 'p') { st.pivot = p; requestRender(); return; }
    if (k === 'm') { let dx = p.x - D.p.x, dy = p.y - D.p.y; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } App.snapLines = []; if (App.settings.snap && !ctrl) { const xs = D.q.map(a => a.x), ys = D.q.map(a => a.y), s = snapBox({ x: Math.min(...xs) + dx, y: Math.min(...ys) + dy, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, snapTargets(new Set(st.items.map(q => q.id)))); dx += s.dx; dy += s.dy; } G = T3(Math.round(dx), Math.round(dy)); }
    else if (k === 'r') { let a = Math.atan2(p.y - D.pv.y, p.x - D.pv.x) - Math.atan2(D.p.y - D.pv.y, D.p.x - D.pv.x); if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * Math.PI / 12; G = about(D.pv, R3(a)); }
    else if (k === 'c' && (mode === 'distort' || (ctrl && !e.shiftKey && !e.altKey))) { const q = D.q.map(x => ({ x: x.x, y: x.y })); q[i] = p; st.M = rectToQuad(b, q); this.update(); return; }
    else if (k === 'c' && (mode === 'persp' || (ctrl && e.shiftKey && e.altKey))) { const L = mat3pt(mat3inv(D.M), p.x, p.y), c = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], dx = L.x - D.l.x, dy = L.y - D.l.y; const hz = Math.abs(dx) >= Math.abs(dy), n = hz ? [1, 0, 3, 2][i] : [3, 2, 1, 0][i]; if (hz) { c[i][0] += dx; c[n][0] -= dx; } else { c[i][1] += dy; c[n][1] -= dy; } st.M = rectToQuad(b, c.map(q => mat3pt(D.M, q[0], q[1]))); this.update(); return; }
    else {
      const L = mat3pt(mat3inv(D.M), p.x, p.y);
      if (k === 'e' && (mode === 'skew' || (ctrl && e.shiftKey))) { const hz = i % 2 === 0, dx = L.x - D.l.x, dy = L.y - D.l.y, t = i === 0 || i === 3 ? -1 : 1; const sh = hz ? [1, dx / b.h * t, 0, 0, 1, 0, 0, 0, 1] : [1, 0, 0, dy / b.w * t, 1, 0, 0, 0, 1], an = { x: hz ? b.x : i === 3 ? b.x + b.w : b.x, y: hz ? (i === 0 ? b.y + b.h : b.y) : b.y }; st.M = mat3mul(D.M, about(an, sh)); }
      else {
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, H = k === 'c' ? { x: i === 0 || i === 3 ? b.x : b.x + b.w, y: i < 2 ? b.y : b.y + b.h } : { x: i === 3 ? b.x : i === 1 ? b.x + b.w : cx, y: i === 0 ? b.y : i === 2 ? b.y + b.h : cy }, A = e.altKey ? { x: cx, y: cy } : { x: 2 * cx - H.x, y: 2 * cy - H.y };
        let sx = Math.abs(H.x - A.x) > 1e-6 ? (H.x + L.x - D.l.x - A.x) / (H.x - A.x) : 1, sy = Math.abs(H.y - A.y) > 1e-6 ? (H.y + L.y - D.l.y - A.y) / (H.y - A.y) : 1;
        const prop = TO.transform.link !== e.shiftKey;
        if (prop) { if (k === 'c') { const s = ((sx * (H.x - A.x)) * (H.x - A.x) + (sy * (H.y - A.y)) * (H.y - A.y)) / ((H.x - A.x) ** 2 + (H.y - A.y) ** 2); sx = sy = s; } else if (i % 2) sy = Math.abs(sx); else sx = Math.abs(sy); }
        const nz = v => Math.abs(v) < 0.002 ? 0.002 : v; st.M = mat3mul(D.M, about(A, S3(nz(sx), nz(sy))));
      }
      const pl = mat3pt(mat3inv(D.M), D.pv.x, D.pv.y); st.pivot = mat3pt(st.M, pl.x, pl.y); this.update(); return;
    }
    st.M = mat3mul(G, D.M); if (k === 'm') st.pivot = mat3pt(G, D.pv.x, D.pv.y); this.update();
  },
  up() { if (this.st) { this.st.drag = null; App.snapLines = []; requestRender(); } },
  keydown(e) { if (e.key === 'Enter') { this.finish(true); return true; } if (e.key === 'Escape') { this.finish(false); return true; } const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { const k = e.shiftKey ? 10 : 1; this.apply(T3(m[0] * k, m[1] * k)); return true; } return false; },
  dbl() { this.finish(true); },
  menu() { const M = (l, m) => ({ label: l, check: this.st.mode === m, action: () => { this.st.mode = m; buildOptions(); } }), p = this.st.pivot; return [M('Przekształcanie swobodne', 'free'), '-', M('Skaluj', 'scale'), M('Obróć', 'rotate'), M('Pochyl', 'skew'), M('Zniekształć', 'distort'), M('Perspektywa', 'persp'), '-', { label: 'Obróć o 180°', action: () => this.apply(about(p, R3(Math.PI))) }, { label: 'Obróć o 90° w prawo', action: () => this.apply(about(p, R3(Math.PI / 2))) }, { label: 'Obróć o 90° w lewo', action: () => this.apply(about(p, R3(-Math.PI / 2))) }, '-', { label: 'Odbij w poziomie', action: () => this.apply(about(p, S3(-1, 1))) }, { label: 'Odbij w pionie', action: () => this.apply(about(p, S3(1, -1))) }]; },
  options(bar) {
    const st = this.st, get = () => { const q = this.quad(), w = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), hh = Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y); return { x: st.pivot.x, y: st.pivot.y, w: w / st.b.w * 100, h: hh / st.b.h * 100, a: Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x) * 180 / Math.PI }; };
    const num = (k, l, fn, u) => { const n = h('input', { type: 'number', step: k === 'a' ? 0.1 : 1, onchange: () => { if (n.value !== '') fn(+n.value, get()); } }); n.k = k; return [h('label', { class: 'opt-num' }, l, n, u)]; };
    const loc = m => { const pl = mat3pt(mat3inv(st.M), st.pivot.x, st.pivot.y); st.M = mat3mul(st.M, about(pl, m)); this.update(); };
    const link = h('button', { class: 'icon-btn' + (TO.transform.link ? ' on' : ''), title: 'Zachowaj proporcje', html: icon('link', 15), onclick: () => { TO.transform.link = !TO.transform.link; saveToolOptions(); link.classList.toggle('on', TO.transform.link); } });
    bar.append(...num('x', 'X:', (v, g) => this.apply(T3(v - g.x, 0)), 'px'), ...num('y', 'Y:', (v, g) => this.apply(T3(0, v - g.y)), 'px'), sep(), ...num('w', 'S:', (v, g) => loc(S3((v || 1) / g.w, TO.transform.link ? (v || 1) / g.w : 1)), '%'), link, ...num('h', 'W:', (v, g) => loc(S3(TO.transform.link ? (v || 1) / g.h : 1, (v || 1) / g.h)), '%'), sep(), ...num('a', '∠', (v, g) => this.apply(about(st.pivot, R3((v - g.a) * Math.PI / 180))), '°'), sep(), ...okCancel(() => this.finish(false), () => this.finish(true)));
    this.bar = () => { const v = get(); $$('input[type=number]', bar).forEach(n => { if (document.activeElement !== n) n.value = Math.round(v[n.k] * 100) / 100; }); }; this.bar();
  },
  overlay(g, z) {
    const st = this.st; if (!st) return; const q = this.quad(), s = 7 / z;
    if (st.kind === 'path' || st.kind === 'sel') { g.save(); g.transform(st.M[0], st.M[3], st.M[1], st.M[4], st.M[2], st.M[5]); g.lineWidth = 1 / z; g.strokeStyle = '#4c8dff'; if (st.kind === 'sel') g.stroke(st.d.selPath); else { g.beginPath(); tracePath(g, st.d.work); g.stroke(); } g.restore(); }
    g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.strokeStyle = '#1473e6'; g.lineWidth = 1 / z; g.stroke();
    const box = p => { g.beginPath(); g.rect(p.x - s / 2, p.y - s / 2, s, s); g.fillStyle = '#fff'; g.fill(); g.stroke(); };
    q.forEach((p, i) => { box(p); const b = q[(i + 1) % 4]; box({ x: (p.x + b.x) / 2, y: (p.y + b.y) / 2 }); });
    const c = st.pivot; g.beginPath(); g.arc(c.x, c.y, 4 / z, 0, 7); g.moveTo(c.x - 7 / z, c.y); g.lineTo(c.x + 7 / z, c.y); g.moveTo(c.x, c.y - 7 / z); g.lineTo(c.x, c.y + 7 / z); g.stroke();
  },
};
App.preRender.push(() => TRANSFORM.render());
const CUR_ROTATE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><path id="a" d="M5 17A9 9 0 0 1 19 17M5 17V11M5 17H11M19 17V11M19 17H13" stroke="#fff" stroke-width="5"/><path d="M5 17A9 9 0 0 1 19 17M5 17V11M5 17H11M19 17V11M19 17H13" stroke="#000" stroke-width="2"/></svg>')}") 11 11, crosshair`;
/* Przyciski Anuluj i Zatwierdź na pasku opcji; okState wyłącza je, gdy nie ma czego zatwierdzać */
function okCancel(no, yes, key = 'Enter') { return [h('span', { class: 'okc' }, h('button', { class: 'btn small cancel', title: 'Anuluj (Esc)', onclick: no }, 'Anuluj'), h('button', { class: 'btn small primary ok', title: `Zatwierdź (${key})`, onclick: yes }, 'Zatwierdź'))]; }
function okState(no, yes) { const c = $('#optionsbar .okc'); if (c) { c.firstChild.disabled = !no; c.lastChild.disabled = !yes; } }
/* Jednorazowe przekształcenie bez wchodzenia w tryb */
function quickXform(name, make) { TRANSFORM.start(); if (!TRANSFORM.st) return; TRANSFORM.apply(make(TRANSFORM.st.pivot)); TRANSFORM.finish(true); const d = App.cur; if (d.history[d.hIndex]) { d.history[d.hIndex].name = name; updateHistoryPanel(); } }
