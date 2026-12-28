'use strict';
/* ===== Okno główne: karty, pasek narzędzi, skróty, obszar roboczy, ustawienia ===== */
let APP_VERSION = '';

/* ---- Dokumenty i karty ---- */
function addDoc(d) { if (!d.selIds.length) d.selIds = [d.activeId]; if (!d.snapshots.length) d.snapshots.push({ name: d.name, state: snap(d) }); App.docs.push(d); switchDoc(d); }
function switchDoc(d) {
  commitTool(); _liveBefore = null;
  App.cur = d; App.snapLines = [];
  document.body.classList.remove('home');
  $('#welcome').classList.toggle('hidden', !!d);
  document.body.classList.toggle('has-doc', !!d);
  if (App.tool && App.tool.enter) App.tool.enter();
  refreshUI(); PANEL.color.upd && updPanel('color'); refreshOptions(); requestRender();
}
async function closeDoc(d = App.cur) {
  if (!d) return;
  if (App.cur === d) commitTool();
  if (isDirty(d)) {
    if (App.cur !== d) switchDoc(d);
    const r = await saveChangesDialog(d.name);
    if (!r) return false;
    if (r === 'save' && !(await saveProject(d))) return false;
  }
  if (d.recId) api.recoveryClear(d.recId);
  const i = App.docs.indexOf(d);
  if (i < 0) return true;
  App.docs.splice(i, 1);
  if (App.cur === d) switchDoc(App.docs[Math.min(i, App.docs.length - 1)] || null); else updateTabs();
  return true;
}
function updateTabs() {
  const t = $('#tabs'); t.innerHTML = '';
  App.docs.forEach((d, i) => {
    const tab = h('div', { translate: 'no', class: 'tab' + (d === App.cur ? ' on' : ''), title: d.path || d.name, draggable: 'true' }, h('span', { class: 'tab-name' }, `${d.name} @ ${Math.round(d.zoom * 1000) / 10}%${d === App.cur && activeLayer(d) ? ` (${activeLayer(d).name}, RGB/8)` : ''}${isDirty(d) ? ' *' : ''}`), h('button', { class: 'tab-x', html: icon('close', 11), onclick: e => { e.stopPropagation(); closeDoc(d); } }));
    tab.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); closeDoc(d); } });
    tab.addEventListener('click', () => { if (App.cur !== d) switchDoc(d); });
    tab.addEventListener('dragstart', () => { App.dragTab = i; }); tab.addEventListener('dragover', e => { if (App.dragTab != null || dragLayer) e.preventDefault(); if (dragLayer && App.cur !== d) { dragLayer.src = dragLayer.src || App.cur; } });
    tab.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); if (App.dragTab != null) { const [x] = App.docs.splice(App.dragTab, 1); App.docs.splice(i, 0, x); App.dragTab = null; updateTabs(); } else if (dragLayer && d !== App.cur) { const s = App.cur, list = topSelected(s).flatMap(l => blockOf(s, l)).map(l => Object.assign({}, l)); dragLayer = null; layersToDoc(s, list, d); } });
    tab.addEventListener('dragend', () => { App.dragTab = null; }); t.append(tab);
  });
}
function layersToDoc(s, list, d) { switchDoc(d); docAction('Powielenie warstwy z „' + s.name + '”', dd => { const map = new Map(), out = list.map(l => { const L = Object.assign({}, l, { id: uid(), link: null }); map.set(l.id, L.id); return L; }); out.forEach(L => { L.parent = map.has(L.parent) ? map.get(L.parent) : null; xformLayer(L, s, T3(Math.round((dd.width - s.width) / 2), Math.round((dd.height - s.height) / 2)), dd.width, dd.height, { mask: 'all' }); dd.layers.push(L); }); dd.activeId = out[out.length - 1].id; dd.selIds = [dd.activeId]; }); }
function updateTitle() { const d = App.cur; document.title = d ? `${d.name}${isDirty(d) ? ' *' : ''} — ImageCut` : 'ImageCut'; api.setTitle(document.title); }
let _stZ = 0;
function updateStatus() {
  const d = App.cur, z = $('#zoom-input'); $('#status-tool').textContent = App.tool ? App.tool.hint || App.tool.name : '';
  $('#status-doc').textContent = d ? `${d.width} × ${d.height} px (${d.dpi} ppi)` : ''; if (document.activeElement !== z) z.value = d ? Math.round(d.zoom * 10000) / 100 + '%' : ''; z.style.visibility = d ? '' : 'hidden';
  $('#status-sel').textContent = !d ? '' : App.tool && App.tool.status && App.tool.status() || (d.selBounds ? `Zazn.: ${d.selBounds.w} × ${d.selBounds.h}` : ''); $('#status-pos').textContent = d && App.hover ? `X: ${Math.floor(App.hover.x)}  Y: ${Math.floor(App.hover.y)}` : ''; if (d && d.zoom !== _stZ) { _stZ = d.zoom; const n = $('#tabs .tab.on .tab-name'); if (n) n.textContent = n.textContent.replace(/@ [\d.]+%/, `@ ${Math.round(d.zoom * 1000) / 10}%`); } updPanel('info');
}

/* ---- Pasek narzędzi ---- */
function buildToolbar() {
  const tb = $('#tools'); tb.innerHTML = '';
  TOOL_GROUPS.forEach((g, gi) => {
    if (!g) { tb.append(h('div', { class: 'tool-sep' })); return; }
    const cur = App.tool && App.tool.id === 'transform' ? TRANSFORM.prev : App.tool && App.tool.id, id = g.includes(cur) ? cur : groupPick[gi] || g[0], t = App.tools[id];
    const b = h('button', { class: 'tool' + (g.includes(cur) ? ' on' : '') + (g.length > 1 ? ' multi' : ''), 'data-id': id, title: t.name + (t.key ? ` (${t.key})` : ''), html: icon(t.icon, 19) }); let tm = 0;
    const fly = () => { const r = b.getBoundingClientRect(); popover(h('div', { class: 'flyout' }, g.map(x => { const q = App.tools[x]; return h('button', { class: x === id ? 'on' : '', onclick: () => { closePopover(); setTool(x); } }, h('span', { class: 'ico', html: icon(q.icon, 17) }), h('span', { class: 'grow' }, q.name), h('kbd', null, q.key || '')); })), r.right + 2, r.top); };
    b.addEventListener('pointerdown', e => { if (e.button === 0 && g.length > 1) tm = setTimeout(() => { tm = -1; fly(); }, 320); }); b.addEventListener('pointerup', () => { if (tm > 0) clearTimeout(tm); }); b.addEventListener('pointerleave', () => { if (tm > 0) clearTimeout(tm); });
    b.addEventListener('click', e => { if (tm === -1) { tm = 0; return; } if (e.altKey && g.length > 1) { setTool(g[(g.indexOf(id) + 1) % g.length]); return; } setTool(id); }); b.addEventListener('contextmenu', e => { e.preventDefault(); if (g.length > 1) fly(); }); b.addEventListener('dblclick', () => { if (id === 'hand') fitView(); if (id === 'zoom') setZoom(1); if (id === 'rotate') setRotation(0); }); tb.append(b);
  });
}
function buildOptions() { const bar = $('#optionsbar'), t = App.tool; bar.innerHTML = ''; if (!t) return; bar.append(h('button', { class: 'opt-title', title: t.name + ' – kliknij, aby przywrócić ustawienia narzędzia', html: icon(t.icon, 18) + '<span>▾</span>', onclick: e => { if (t.id === 'transform') return; popMenu([{ label: t.name, disabled: true }, '-', { label: 'Wyzeruj narzędzie', action: () => { TO[t.id] = Object.assign({}, TO_DEFAULTS[t.id]); saveToolOptions(); buildOptions(); requestRender(); } }, { label: 'Wyzeruj wszystkie narzędzia', action: () => { localStorage.removeItem('imagecut.tools2'); loadToolOptions(); buildOptions(); requestRender(); } }], e.currentTarget); } }), sep()); if (t.options) t.options(bar); }
function refreshOptions() { if (App.tool) buildOptions(); }
function startPan(e) { const d = App.cur; App.panning = { x: e.clientX, y: e.clientY, px: d.panX, py: d.panY }; updateCursor(); }
const TOOL_MARKS = { move: 'arrow', psel: 'arrow', dsel: 'arrowW', row: 'row', col: 'col', lasso: 'dot', plasso: 'dot', mlasso: 'dot', patch: 'dot', fpen: 'dot', rotate: 'dot', pen: 'node', addanchor: 'node', delanchor: 'node', convert: 'node', pcrop: 'node', eyedrop: 'target', wand: 'target', fill: 'target', magice: 'target', redeye: 'target', zoom: 'target', transform: 'target', text: 'ibeam', textmask: 'ibeam' };
/* Kursor ogólny (krzyżyk, strzałka, lupa…) -> kursor z ikoną narzędzia; uchwyty zmiany rozmiaru, obrotu i rączka zostają systemowe */
function withToolIcon(t, c) {
  if (t.id === 'hand' || t.id === 'transform' && c !== 'crosshair') return c; const m = TOOL_MARKS[t.id] || 'cross';
  if (t.id === 'move' && (c === 'move' || c === 'copy')) return toolCursor(m, c === 'copy' ? 'dup' : 'move');
  if (c === 'zoom-in' || c === 'zoom-out') return toolCursor(m, c === 'zoom-in' ? 'zoom' : 'zoomout');
  return ['crosshair', 'default', 'text'].includes(c) || t.id === 'rotate' ? toolCursor(m, t.icon) : c;
}
function updateCursor(e) {
  const cv = view.canvas, t = App.ptrTool || App.tool; if (!cv || !t) return; let c; if (!App.cur) c = 'default'; else if (App.panning) c = 'grabbing'; else if (App.spaceDown && !App.pointerDown) c = 'grab'; else if (App.canvasPick) c = toolCursor('target', 'eyedrop'); else if (App.altDown && ['brush', 'pencil', 'fill', 'gradient'].includes(t.id)) c = toolCursor('target', 'eyedrop'); else if (App.altDown && !App.pointerDown && ['clone', 'heal'].includes(t.id)) c = toolCursor('target', t.icon); else c = withToolIcon(t, t.hoverCursor && App.hover ? t.hoverCursor(App.hover, e || {}) : t.cursor || 'default'); if (cv._c !== c) { cv._c = c; cv.style.cursor = c; }
}
let scrMode = 0;
function screenMode(m) { scrMode = m; document.body.classList.toggle('scr1', m >= 1); document.body.classList.toggle('scr2', m === 2); api.setFullScreen(m === 2); requestRender(); }
function numberAsk(title, label, value, min, max, fn, step) { const s = slider({ label, min, max, step: step || (min < 1 && min > 0 ? 0.5 : 1), value }); openModal({ title, width: 380, content: h('div', { class: 'form' }, s), buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => fn(s.get()) }] }); }

/* ---- Skróty ---- */
function keyString(e) {
  const parts = []; if (e.ctrlKey || e.metaKey) parts.push('Ctrl'); if (e.altKey) parts.push('Alt'); if (e.shiftKey) parts.push('Shift');
  const c = e.code || ''; let k = e.key; const M = { BracketLeft: '[', BracketRight: ']', Equal: '=', NumpadAdd: '=', Minus: '-', NumpadSubtract: '-', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/' };
  if (c.startsWith('Key')) k = c.slice(3); else if (c.startsWith('Digit')) k = c.slice(5); else if (/^Numpad\d$/.test(c)) k = c.slice(6); else if (M[c]) k = M[c]; else if (k.length === 1) k = k.toUpperCase(); parts.push(k); return parts.join('+');
}
function eachItem(fn) { const go = (l, m) => l.forEach(i => { if (!i || i === '-') return; if (i.sub) go(i.sub, m); else fn(i, m); }); MENUS.forEach(m => go(m.items(), m.label)); }
function findShortcut(ks) { let r = null; eachItem(i => { if (!r && (i.key === ks || i.alt === ks)) r = i; }); return r; }
let _dig = { t: 0, v: '' }; const cycleBlend = f => { const l = BLEND_MODES.filter(Boolean).map(b => b[0]), t = App.tool, o = t && t.brush && TO[t.id].mode && ['brush', 'pencil', 'clone', 'patstamp', 'history', 'heal'].includes(t.id) ? TO[t.id] : null, A = activeLayer(); if (!A) return; const i = l.indexOf(o ? o.mode : A.blend), n = l[(i + f + l.length) % l.length]; if (o) { o.mode = n; saveToolOptions(); refreshOptions(); } else LayerOps.setProp(null, 'blend', n, 'Tryb mieszania'); };
function onKeyDown(e) {
  if ($('#busy').classList.contains('on')) { e.preventDefault(); return; }
  if (e.key === 'Alt') { e.preventDefault(); App.altDown = true; updateCursor(); requestRender(); }
  if (Modal.open) {
    const top = Modal.top; if (_pop && e.key === 'Escape') { closePopover(); return; }
    if (e.key === 'Escape') { e.preventDefault(); top.cancel(); }
    else if (e.key === 'Enter' && (e.ctrlKey || (!top.noPrimaryEnter && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON'))) { e.preventDefault(); if (document.activeElement && document.activeElement.type === 'number') document.activeElement.dispatchEvent(new Event('change')); top.primary(); }
    else if (e.key === ' ' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { App.spaceDown = true; updateCursor(); e.preventDefault(); } else if (e.ctrlKey && ['=', '-', '0', '1'].includes(keyString(e).slice(5))) { e.preventDefault(); findShortcut(keyString(e)).action(); }
    return;
  }
  if ((_menus.length || _pop) && e.key === 'Escape') { closeMenu(); closePopover(); return; }
  if (homeOpen()) { if (e.key === 'Escape') { toggleHome(false); return; } const sc = findShortcut(keyString(e)); if (sc && (!sc.doc || sc.label === 'Wklej')) { e.preventDefault(); if (!sc.disabled) { leaveHomeFor(sc); sc.action(); } } else if (e.ctrlKey || e.altKey) e.preventDefault(); return; }
  if (e.target === TXT.ta && TXT.st) { if (TXT.onKey(e)) return; if (e.ctrlKey && !e.altKey && ['=', '-', '0', '1'].includes(keyString(e).slice(5))) { e.preventDefault(); findShortcut(keyString(e)).action(); } return; }
  const tag = e.target.tagName, typing = (tag === 'INPUT' && !['range', 'checkbox', 'color', 'button'].includes(e.target.type)) || tag === 'TEXTAREA' || (tag === 'SELECT' && !e.ctrlKey);
  if (typing) { if (e.key === 'Escape') e.target.blur(); if (e.key !== 'Tab' && !(e.ctrlKey && /^[szno]$/i.test(e.key))) return; if (e.key === 'Tab') return; }
  if (e.key === ' ') { e.preventDefault(); if (!e.repeat) { App.spaceDown = true; updateCursor(); } return; }
  if (keyString(e) === 'Ctrl+Enter' && App.cur && App.tool.id !== 'transform' && pathCtx().subs.length) { e.preventDefault(); if (App.tool.cancel) App.tool.cancel(true); pathToSelection(); return; }
  if (App.tool && App.cur && App.tool.keydown && App.tool.keydown(e)) { e.preventDefault(); return; }
  const ks = keyString(e), d = App.cur; if (d && App.tool.id === 'transform' && !/^Ctrl\+[-=01]$/.test(ks) && ks !== 'Ctrl+Z') { if (e.ctrlKey) e.preventDefault(); return; }
  if (ks === 'Ctrl+Tab' || ks === 'Ctrl+Shift+Tab') { e.preventDefault(); if (App.docs.length > 1) switchDoc(App.docs[(App.docs.indexOf(d) + (e.shiftKey ? App.docs.length - 1 : 1)) % App.docs.length]); return; }
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mv) { if (!d) return; e.preventDefault(); const s = e.shiftKey ? 10 : 1; if (App.tool.id === 'move' || e.ctrlKey) nudge(mv[0] * s, mv[1] * s, e.altKey); else if (App.tool.sel && d.sel) SELMOVE.shift(d, mv[0] * s, mv[1] * s); return; }
  if (ks !== 'Q') { const sc = findShortcut(ks); if (sc) { e.preventDefault(); if ((sc.doc && !d) || sc.disabled) return; sc.action(); return; } }
  if (e.ctrlKey || e.metaKey) return; const k = ks.replace(/^(Alt\+)?(Shift\+)?/, '');
  if (e.key === 'Tab') { e.preventDefault(); const c = document.body.classList; if (e.shiftKey) c.toggle('no-panels'); else { const on = !c.contains('no-tools'); c.toggle('no-tools', on); c.toggle('no-panels', on); } buildDock(); requestRender(); return; }
  if (e.key === 'Escape') { if (scrMode) { screenMode(0); return; } if (d && (d.viewMask || d.viewAlpha)) { d.viewMask = d.viewAlpha = null; requestRender(); } if (App.tool && App.tool.cancel) App.tool.cancel(false); requestRender(); return; }
  if (e.altKey) { if (k === '[' || k === ']') { if (!d) return; const l = d.layers.filter(x => layerShown(d, x)), i = l.findIndex(x => x.id === d.activeId), n = l[clamp(i + (k === ']' ? 1 : -1), 0, l.length - 1)]; if (n) { setActive(d, n.id); refreshUI(); } } return; }
  if (k === 'X') { swapColors(); return; } if (k === 'D') { resetColors(); return; } if (k === 'F') { screenMode((scrMode + 1) % 3); return; } if (k === 'Q') { if (d) toggleQuickMask(); return; }
  if (k === '/') { const L = activeLayer(); if (L) LayerOps.setProp(null, 'lockA', !L.lockA, 'Blokada przezroczystości'); return; }
  if (e.shiftKey && (k === '=' || k === '-')) { e.preventDefault(); cycleBlend(k === '=' ? 1 : -1); return; }
  const o = App.tool && TO[App.tool.id]; if (k === '[' || k === ']') { if (o && o.size != null) { if (e.shiftKey && o.hardness != null) { o.hardness = clamp(o.hardness + (k === ']' ? 25 : -25), 0, 100); saveToolOptions(); refreshOptions(); requestRender(); } else resizeBrush(k === ']' ? 1 : -1); } return; }
  if (/^\d$/.test(k) && d) { const now = Date.now(); _dig.v = now - _dig.t < 600 && _dig.v.length === 1 ? _dig.v + k : k; _dig.t = now; const v = _dig.v.length === 2 ? Math.max(1, +_dig.v) : (+k || 10) * 10; if (App.tool.brush && o.opacity != null) { o[e.shiftKey ? 'flow' : 'opacity'] = v; saveToolOptions(); refreshOptions(); } else if (['gradient', 'fill'].includes(App.tool.id)) { o.opacity = v; saveToolOptions(); refreshOptions(); } else LayerOps.setProp(null, e.shiftKey ? 'fill' : 'opacity', v / 100, e.shiftKey ? 'Krycie wypełnienia' : 'Zmiana krycia'); return; }
  if (/^[A-Z]$/.test(k) && !e.repeat) { const prev = App.tool.id; if (toolByKey(k, e.shiftKey)) App.spring = { k: e.code, prev, t: Date.now() }; }
}
function onKeyUp(e) {
  if (e.key === ' ') { App.spaceDown = false; updateCursor(); } if (e.key === 'Alt') { e.preventDefault(); App.altDown = false; updateCursor(); requestRender(); }
  const s = App.spring; if (s && s.k === e.code) { App.spring = null; if (s.used && Date.now() - s.t > 350 && App.tool.id !== s.prev) setTool(s.prev); }
}

/* ---- Menu kontekstowe obrazu ---- */
function canvasMenu(p, e) {
  const d = App.cur, t = App.tool, n = s => ({ disabled: !s }); if (t.menu) { popMenu(t.menu(), e); return; } if (t.brush && TO[t.id].hardness != null) { brushPopup(e.clientX, e.clientY, t.id); return; }
  if (t.id === 'move') { const l = pickLayerAt(d, p, true); popMenu([...l.map(L => I(L.name, '', () => { setActive(d, L.id); refreshUI(); }, { check: L.id === d.activeId })), l.length ? '-' : null, ...layerMenu(activeLayer(d)).slice(0, 7)], e); return; }
  if (PATH_TOOLS.has(t.id)) { popMenu([I('Utwórz zaznaczenie', '', () => pathToSelection()), I('Wypełnij ścieżkę', '', fillPath), I('Obrysuj ścieżkę', '', () => strokePath()), I('Zdefiniuj jako kształt', '', () => d.work && shapeLayerFrom(d.work)), '-', I('Przekształć ścieżkę', '', () => TRANSFORM.start('path'), n(d.work)), I('Zapisz ścieżkę', '', savePath, n(d.work)), I('Usuń ścieżkę', '', () => docAction('Usunięcie ścieżki', x => { x.work = null; }), n(d.work))], e); return; }
  if (t.id.startsWith('text')) { popMenu(MENUS.find(m => m.label === 'Tekst').items(), e); return; } if (t.id === 'zoom' || t.id === 'hand' || t.id === 'rotate') { popMenu(MENUS.find(m => m.label === 'Widok').items().slice(0, 6), e); return; }
  if (d.sel) popMenu([I('Usuń zaznaczenie', '', deselect), I('Zaznacz odwrotność', '', invertSelection), I('Wtapianie…', '', () => numberAsk('Wtapianie zaznaczenia', 'Promień (px)', 5, 0.1, 250, featherSelection, 0.1)), I('Zaznacz i maskuj…', '', () => SelectOps.refine()), '-', I('Zapisz zaznaczenie…', '', () => SelectOps.saveDialog()), I('Utwórz ścieżkę roboczą', '', () => selectionToPath()), '-', I('Warstwa przez kopiowanie', '', () => LayerOps.viaCopy()), I('Warstwa przez wycięcie', '', () => LayerOps.viaCopy(true)), '-', I('Przekształć swobodnie', '', () => TRANSFORM.start()), I('Przekształć zaznaczenie', '', () => TRANSFORM.start('sel')), '-', I('Wypełnij…', '', () => LayerOps.fillDialog()), I('Obrysuj…', '', () => LayerOps.strokeDialog()), I('Usuń i wypełnij', '', () => LayerOps.contentAware())], e); else popMenu([I('Zaznacz wszystko', '', selectAll), I('Zaznacz ponownie', '', reselect), I('Zakres kolorów…', '', () => SelectOps.colorRange()), I('Zaznacz obiekt', '', () => SelectOps.subject()), '-', I('Powiel warstwę', '', () => LayerOps.duplicate()), I('Przekształć swobodnie', '', () => TRANSFORM.start())], e);
}

/* ---- Wskaźnik / płótno ---- */
const CTRL_MOVE = t => (t.sel && !(['plasso', 'mlasso'].includes(t.id))) || t.brush || ['gradient', 'fill', 'eyedrop', 'magice', 'redeye'].includes(t.id);
function setupViewport() {
  const cv = view.canvas, vp = view.vp; new ResizeObserver(() => requestRender()).observe(vp); let last = 0, lp = null;
  cv.addEventListener('pointerdown', e => {
    const d = App.cur; if (!d) return; if (document.activeElement && document.activeElement !== TXT.ta && document.activeElement.blur) document.activeElement.blur(); if (TXT.st) e.preventDefault(); if (App.pointerDown) return;
    cv.setPointerCapture(e.pointerId); const p = screenToDoc(e); App.hover = p; if (App.spring) App.spring.used = true;
    if (App.spaceDown && e.button === 0 && (e.ctrlKey || e.altKey)) { App.ptrTool = ZOOM; App.pointerDown = true; ZOOM.down(p, e); return; } if (e.button === 1 || App.spaceDown) { startPan(e); e.preventDefault(); return; }
    if (Modal.open) { if (App.canvasPick && e.button === 0) { App.canvasPick(p, e); App.picking = true; } else startPan(e); return; }
    if (e.button === 2) { const o = TO[App.tool.id]; if (e.altKey && App.tool.brush && o.size != null) { App.brushDrag = { x: e.clientX, y: e.clientY, s: o.size, h: o.hardness, o, p }; } return; } if (e.button !== 0) return;
    App.pointerDown = true; const now = Date.now(), dbl = now - last < 380 && lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) < 5; last = dbl ? 0 : now; lp = { x: e.clientX, y: e.clientY }; App.ptrTool = null;
    if (e.ctrlKey && CTRL_MOVE(App.tool)) { App.ptrTool = MOVE; App.ctrlTemp = true; } else if (e.ctrlKey && App.tool.id === 'hand') App.ptrTool = ZOOM;
    if (dbl && App.tool.dbl) { App.tool.dbl(p, e); return; } const t = App.ptrTool || App.tool; if (t.down) t.down(p, App.ctrlTemp ? { altKey: e.altKey, shiftKey: e.shiftKey, ctrlKey: false, clientX: e.clientX, clientY: e.clientY } : e); updateCursor(e);
  });
  cv.addEventListener('pointermove', e => {
    const d = App.cur; if (!d) return; if (App.panning) { d.panX = App.panning.px + e.clientX - App.panning.x; d.panY = App.panning.py + e.clientY - App.panning.y; requestRender(); return; }
    if (App.brushDrag) { const b = App.brushDrag; b.o.size = clamp(Math.round(b.s + (e.clientX - b.x) / d.zoom * 1.5), 1, 2500); if (b.h != null) b.o.hardness = clamp(Math.round(b.h - (e.clientY - b.y) / 2), 0, 100); b.m = true; App.hover = b.p; requestRender(); return; }
    const p = screenToDoc(e); App.hover = p; if (App.picking) { App.canvasPick && App.canvasPick(p, e); return; } const t = App.ptrTool || App.tool;
    if (App.pointerDown) { if (t.move) { const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [], pts = (ev.length ? ev : [e]).map(q => ({ p: screenToDoc(q), pr: pressureOf(q) })); t.move(p, App.ctrlTemp ? { altKey: e.altKey, shiftKey: e.shiftKey, ctrlKey: false, clientX: e.clientX, clientY: e.clientY } : e, pts); } } else { if (t.hover) t.hover(p, e); if (t.overlay) requestRender(); updateCursor(e); } updateStatus(); if (App.settings.rulers) requestRender();
  });
  const end = e => { if (App.panning) { App.panning = null; updateCursor(); return; } if (App.picking) { App.picking = false; return; } if (App.brushDrag) { saveToolOptions(); refreshOptions(); App.noMenu = App.brushDrag.m; App.brushDrag = null; return; } if (!App.pointerDown) return; App.pointerDown = false; const t = App.ptrTool || App.tool; if (App.cur && t.up) t.up(screenToDoc(e), e); App.ptrTool = null; App.ctrlTemp = false; updateCursor(e); updateStatus(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { if (!App.pointerDown) { App.hover = null; requestRender(); updateStatus(); } });
  cv.addEventListener('contextmenu', e => { e.preventDefault(); if (App.noMenu) { App.noMenu = false; return; } if (!App.cur || Modal.open || e.altKey) return; canvasMenu(screenToDoc(e), e); });
  vp.addEventListener('wheel', e => { const d = App.cur; if (!d || homeOpen()) return; e.preventDefault(); const r = cv.getBoundingClientRect(), zm = App.settings.wheel === 'zoom' ? !e.shiftKey && !e.ctrlKey : e.altKey || e.ctrlKey; if (zm) setZoom(d.zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)), e.clientX - r.left, e.clientY - r.top); else { if (e.shiftKey || (App.settings.wheel === 'zoom' && e.ctrlKey)) d.panX -= e.deltaY || e.deltaX; else { d.panX -= e.deltaX; d.panY -= e.deltaY; } requestRender(); } }, { passive: false });
  [['#ruler-h', 'h'], ['#ruler-v', 'v']].forEach(([s, k]) => { const c = $(s); c.addEventListener('pointerdown', e => { if (!App.cur || e.button || Modal.open) return; commitTool(); App.settings.guides = App.settings.extras = true; c.setPointerCapture(e.pointerId); GD.start(e.altKey ? (k === 'h' ? 'v' : 'h') : k); const mv = m => { const p = screenToDoc(m); GD.move(m.shiftKey ? { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 } : p); }; c.addEventListener('pointermove', mv); c.addEventListener('pointerup', u => { c.removeEventListener('pointermove', mv); const r = cv.getBoundingClientRect(); GD.end(u.clientX < r.left + 18 && k === 'v' || u.clientY < r.top + 18 && k === 'h' || u.clientX > r.right || u.clientY > r.bottom); }, { once: true }); }); });
}
function drawRulers(d) {
  const on = App.settings.rulers && d; document.body.classList.toggle('rulers', !!on); if (!on) return; const v = viewSize(), dpr = window.devicePixelRatio || 1, z = d.zoom, steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000], st = steps.find(s => s * z >= 60) || 20000, fg = css('--tx2'), bg = css('--bg1');
  [['#ruler-h', v.w, d.panX, 0], ['#ruler-v', v.h, d.panY, 1]].forEach(([s, L, o, ver]) => { const c = $(s), W = ver ? 18 : L, H = ver ? L : 18; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = W * dpr; c.height = H * dpr; } const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = fg; g.font = '9px "Segoe UI"'; g.lineWidth = 1; g.beginPath(); for (let i = Math.floor(-o / z / st); i * st * z + o < L; i++) { for (let k = 0; k < 10; k++) { const p = Math.round((i + k / 10) * st * z + o) + 0.5, l = k === 0 ? 18 : k === 5 ? 8 : 4; if (ver) { g.moveTo(18 - l, p); g.lineTo(18, p); } else { g.moveTo(p, 18 - l); g.lineTo(p, 18); } } const p = i * st * z + o + 2; if (ver) { g.save(); g.translate(9, p + 1); g.rotate(-Math.PI / 2); g.textAlign = 'right'; g.fillText(i * st, 0, 0); g.restore(); } else g.fillText(i * st, p, 9); } g.stroke(); if (App.hover) { const q = docToView(d, App.hover.x, App.hover.y), p = Math.round(ver ? q.y : q.x) + 0.5; g.strokeStyle = css('--acl'); g.beginPath(); if (ver) { g.moveTo(0, p); g.lineTo(18, p); } else { g.moveTo(p, 0); g.lineTo(p, 18); } g.stroke(); } });
}

/* ---- Przeciągnij i upuść ---- */
function setupDrop() {
  let depth = 0; const ov = $('#drop-overlay'), own = () => dragLayer || App.dragTab != null;
  window.addEventListener('dragenter', e => { if (own() || !e.dataTransfer.types.includes('Files')) return; depth++; ov.classList.add('on'); e.preventDefault(); });
  window.addEventListener('dragleave', () => { if (own()) return; depth = Math.max(0, depth - 1); if (!depth) ov.classList.remove('on'); });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); depth = 0; ov.classList.remove('on'); if (own() || Modal.open) return; const files = Array.from(e.dataTransfer.files || []); if (files.length) openBlobFiles(files, !!App.cur && !homeOpen() && (e.shiftKey || !!e.target.closest('#panels'))); });
}

/* ---- Ekran powitalny ---- */
const homeOpen = () => document.body.classList.contains('home');
/* Ekran startowy nad otwartym dokumentem (przycisk z ikoną w lewym górnym rogu) */
function toggleHome(on = !homeOpen()) {
  if (!App.cur || on === homeOpen()) return;
  if (on) { commitTool(); closeMenu(); closePopover(); }
  document.body.classList.toggle('home', on); if (on) updateWelcome(); $('#welcome').classList.toggle('hidden', !on); $('#welcome').scrollTop = 0;
  if (!on) requestRender();
}
/* Polecenia działające na dokumencie najpierw wracają do niego, żeby zmiana była widoczna */
function leaveHomeFor(it) { if (homeOpen() && (it.doc || it.label === 'Wklej')) toggleHome(false); }

/* ---- Kółko myszy w klikniętym polu liczbowym (Shift = 10 razy szybciej) ---- */
function setupNumberWheel() {
  let acc = 0, timer = 0, pend = null;
  const flush = () => {
    clearTimeout(timer); const n = pend; pend = null; if (!n || !n.isConnected) return;
    const box = n.closest('#optionsbar, .pnl'), at = box ? $$('input[type=number]', box).indexOf(n) : -1, had = document.activeElement === n;
    n.dispatchEvent(new Event('change', { bubbles: true }));
    // zmiana mogła przebudować panel: wracamy do tego samego pola, żeby dało się przewijać dalej
    if (had && !n.isConnected && box.isConnected) { const m = $$('input[type=number]', box)[at]; if (m) m.focus({ preventScroll: true }); }
  };
  document.addEventListener('wheel', e => {
    const n = document.activeElement; if (!n || n.tagName !== 'INPUT' || n.disabled || n.readOnly) return;
    const zoom = n.id === 'zoom-input'; if (!zoom && n.type !== 'number') return;
    const area = n.closest('.opt-num, .slider-row, .pf, .cp-n, .field') || n; if (!area.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    const dl = e.deltaY || e.deltaX; acc = Math.sign(acc) === Math.sign(dl) ? acc + dl : dl;
    if (e.deltaMode === 0 && Math.abs(acc) < 40) return; const dir = acc < 0 ? 1 : -1; acc = 0;
    if (zoom) { zoomStep(dir); n.value = Math.round(App.cur.zoom * 10000) / 100 + '%'; return; }
    const cur = +n.value || 0, st = +n.step || (n.step === 'any' && !Number.isInteger(cur) ? 0.1 : 1); let v = Math.round((cur + dir * st * (e.shiftKey ? 10 : 1)) / st) * st;
    if (n.min !== '') v = Math.max(+n.min, v); if (n.max !== '') v = Math.min(+n.max, v); v = Math.round(v * 1000) / 1000; if (v === cur && n.value !== '') return;
    n.value = v; n.dispatchEvent(new Event('input', { bubbles: true }));
    if (pend && pend !== n) flush(); pend = n; clearTimeout(timer);
    // opcje narzędzi od razu; to, co tworzy krok historii, dopiero po zatrzymaniu kółka
    if (n.closest('.modal') || n.closest('.lp-row') || (n.closest('#optionsbar') && !App.tool.id.startsWith('text'))) flush(); else timer = setTimeout(flush, 300);
  }, { capture: true, passive: false });
  document.addEventListener('focusout', e => { if (e.target === pend) flush(); }, true);
  document.addEventListener('pointerdown', flush, true); document.addEventListener('keydown', flush, true);
}
function updateWelcome() {
  const card = (icon, label, key, fn) => ({ icon, label, key, fn });
  $('#welcome').replaceChildren(Brand.start({
    logo: 'img/logo.svg', name: 'ImageCut', tagline: 'Szybki edytor obrazów z warstwami', back: homeOpen() && App.cur && ['Wróć do dokumentu', () => toggleHome(false)],
    cards: [card('plus', 'Nowy dokument', 'Ctrl+N', newDocDialog), card('folder', 'Otwórz plik', 'Ctrl+O', () => openDialog('pictures')), card('clip', 'Ze schowka', 'Ctrl+Alt+V', newFromClipboard)],
    drop: '…lub przeciągnij tu zdjęcia (PNG, JPG, WEBP, GIF, BMP, TIFF, SVG, ICO, AVIF), plik **PSD** albo projekt **.icut**',
    recentTitle: 'Ostatnio otwierane', recentEmpty: 'Tu pojawią się pliki, które otworzysz lub zapiszesz.',
    recent: App.settings.recent.map(p => ({ icon: /\.(icut|psd)$/i.test(p) ? 'file' : 'image', name: basename(p), dir: dirname(p), path: p, open: () => openPath(p), remove: () => removeRecent(p) })),
  }).el);
}

/* ---- Okna dialogowe ---- */
function newDocDialog() {
  const P = { 'Ostatnie': [], 'Zdjęcie': [['Pejzaż 10 × 15 cm', 1795, 1205, 300], ['Portret 13 × 18 cm', 1535, 2126, 300], ['20 × 25 cm', 2362, 2953, 300]], 'Druk': [['A3', 3508, 4961, 300], ['A4', 2480, 3508, 300], ['A5', 1748, 2480, 300], ['Letter', 2550, 3300, 300], ['Wizytówka 85 × 55 mm', 1004, 650, 300]], 'Sieć Web': [['Pełny ekran 1920 × 1080', 1920, 1080, 72], ['1366 × 768', 1366, 768, 72], ['Baner 1200 × 628', 1200, 628, 72], ['Ikona 512', 512, 512, 72]], 'Social media': [['Kwadrat 1080', 1080, 1080, 72], ['Post pionowy 1080 × 1350', 1080, 1350, 72], ['Relacja 1080 × 1920', 1080, 1920, 72], ['Miniatura YouTube', 1280, 720, 72]], 'Film i wideo': [['HD 1080p', 1920, 1080, 72], ['UHD 4K', 3840, 2160, 72]] };
  const last = Object.assign({ w: 1920, h: 1080, bg: 'white', dpi: 72, u: 'px' }, JSON.parse(localStorage.getItem('imagecut.newdoc') || '{}')); P.Ostatnie = [['Ostatnio użyty', last.w, last.h, last.dpi], ...(App.clip ? [['Schowek', App.clip.w, App.clip.h, 72]] : []), ['Domyślny rozmiar', 1920, 1080, 72]];
  let W = last.w, H = last.h; const wI = h('input', { type: 'number', min: 0, step: 'any' }), hI = h('input', { type: 'number', min: 0, step: 'any' }), dpi = h('input', { type: 'number', min: 1, max: 2400, value: last.dpi }), u = h('select', null, ['px', 'cm', 'mm', 'cale'].map(x => h('option', { value: x }, x === 'px' ? 'Piksele' : x))), name = h('input', { type: 'text', value: Tx('Bez tytułu') + '-' + (App.docs.length + 1) });
  const bg = h('select', null, [['white', 'Biały'], ['black', 'Czarny'], ['bg', 'Kolor tła'], ['transparent', 'Przezroczysty'], ['own', 'Własny…']].map(o => h('option', { value: o[0] }, o[1]))), bc = h('input', { type: 'color', value: '#ffffff' }); bg.value = last.bg; bc.addEventListener('input', () => { bg.value = 'own'; });
  const k = () => UNITS[u.value]({ dpi: +dpi.value || 72 }), show = () => { wI.value = Math.round(W / k() * 100) / 100; hI.value = Math.round(H / k() * 100) / 100; }; wI.addEventListener('input', () => { W = wI.value * k(); }); hI.addEventListener('input', () => { H = hI.value * k(); }); u.addEventListener('change', show); dpi.addEventListener('change', () => { if (u.value !== 'px') { W = wI.value * k(); H = hI.value * k(); } }); show();
  const tabs = h('div', { class: 'stabs' }), grid = h('div', { class: 'nd-grid' }), tab = n => { $$('button', tabs).forEach(b => b.classList.toggle('on', b.dataset.n === n)); grid.innerHTML = ''; P[n].forEach(p => { const s = 44 / Math.max(p[1], p[2]), b = h('button', { onclick: () => { [W, H] = [p[1], p[2]]; dpi.value = p[3]; u.value = 'px'; show(); $$('button', grid).forEach(x => x.classList.toggle('on', x === b)); }, ondblclick: () => m.primary() }, h('i', { style: { width: p[1] * s + 'px', height: p[2] * s + 'px' } }), h('span', null, p[0]), h('small', null, `${p[1]} × ${p[2]} px, ${p[3]} ppi`)); grid.append(b); }); }; Object.keys(P).forEach(n => tabs.append(h('button', { 'data-n': n, onclick: () => tab(n) }, n)));
  const m = openModal({ title: 'Nowy dokument', width: 820, content: h('div', { class: 'nd' }, h('div', { class: 'grow' }, tabs, grid), h('div', { class: 'form nd-r' }, field('Nazwa', name), h('div', { class: 'row' }, field('Szerokość', wI), field('Jednostka', u)), h('div', { class: 'row' }, field('Wysokość', hI), h('div', { class: 'seg' }, h('button', { title: 'Pionowo', onclick: () => { if (W > H) { [W, H] = [H, W]; show(); } } }, '▯'), h('button', { title: 'Poziomo', onclick: () => { if (W < H) { [W, H] = [H, W]; show(); } } }, '▭'))), field('Rozdzielczość (ppi)', dpi), h('div', { class: 'row' }, field('Zawartość tła', bg), bc))), buttons: [{ label: 'Zamknij' }, { label: 'Utwórz', primary: true, action: () => { const w = clamp(Math.round(W), 1, 16000), hh = clamp(Math.round(H), 1, 16000); if (w * hh > 2.5e8) { toast('Dokument jest za duży', 'warn'); return false; } localStorage.setItem('imagecut.newdoc', JSON.stringify({ w, h: hh, bg: bg.value === 'own' ? 'white' : bg.value, dpi: +dpi.value || 72 })); const d = createDoc(w, hh, name.value.trim() || Tx('Bez tytułu')), tr = bg.value === 'transparent', L = createLayer(w, hh, Tx(tr ? 'Warstwa 1' : 'Tło')); d.dpi = +dpi.value || 72; if (tr) d.layerCounter = 1; else { const g = L.canvas.getContext('2d'); g.fillStyle = { white: '#ffffff', black: '#000000', bg: App.bg, own: bc.value }[bg.value]; g.fillRect(0, 0, w, hh); } d.layers.push(L); d.activeId = L.id; addDoc(d); } }] }); tab('Ostatnie');
}
/* Zmiany widać od razu, Anuluj przywraca stan sprzed otwarcia okna */
const SETTINGS_KEYS = ['lang', 'theme', 'accent', 'wheel', 'checkerSize', 'gridSize', 'pixelGrid', 'historyLimit', 'autosave', 'jpgQuality'];
function settingsDialog(tab = 'look') {
  const s = App.settings, before = Object.fromEntries(SETTINGS_KEYS.map(k => [k, s[k]])), { row, sw, select, range } = Brand;
  const put = (k, v) => { s[k] = v; saveSettings(); if (k === 'autosave') setAutosave(); }, rng = (k, min, max, unit) => range({ min, max, value: s[k], fmt: v => v + (unit ? ' ' + unit : ''), fn: v => put(k, v) });
  const use = o => { Object.assign(s, o); saveSettings(); setAutosave(); };
  let menu = null, menu0 = null, menuJob = Promise.resolve(); const setMenu = on => menuJob = menuJob.then(async () => { menu = await api.setExplorerMenu(on, Tx('Otwórz w ImageCut')); put('explorerMenu', menu); if (menu !== on) toast('Nie udało się zmienić menu w Windowsie', 'warn'); return menu; });
  const menuSwitch = () => { const e = sw(menu, async on => { e.disabled = true; e.checked = await setMenu(on); e.disabled = false; }); if (menu === null) { e.disabled = true; api.explorerMenu().then(on => { menu = menu0 = e.checked = on; e.disabled = false; }); } return e; };
  const pages = [
    { id: 'look', icon: 'look', label: 'Wygląd', build: () => Brand.look({ ids: ['system', 'dark', 'black', 'light', 'mid'], theme: s.theme, accent: s.accent, onTheme: v => put('theme', v), onAccent: v => put('accent', v), lang: s.lang, onLang: v => { put('lang', v); mount('look'); } }) },
    { id: 'work', icon: 'view', label: 'Obszar roboczy', build: () => [
      row('Kółko myszy', select([['scroll', 'Przewija obraz'], ['zoom', 'Powiększa obraz']], s.wheel, v => put('wheel', v)), 'Ctrl + kółko powiększa, Shift + kółko przesuwa w bok.'),
      row('Rozmiar szachownicy', rng('checkerSize', 4, 32, 'px')), row('Odstęp linii siatki', rng('gridSize', 2, 500, 'px')), row('Siatka pikseli', sw(s.pixelGrid, v => put('pixelGrid', v)), 'Widoczna przy powiększeniu od 800%.')] },
    { id: 'perf', icon: 'files', label: 'Wydajność i pliki', build: () => [
      row('Stany historii', rng('historyLimit', 5, 500)), row('Kopia zapasowa co', range({ min: 0, max: 60, value: s.autosave, fmt: v => v ? v + ' min' : 'Wyłączona', fn: v => put('autosave', v) }), 'Pozwala odzyskać niezapisane dokumenty po awarii.'), row('Domyślna jakość JPG/WEBP', rng('jpgQuality', 1, 100, '%')),
      row('„Otwórz w ImageCut” w menu plików', menuSwitch(), 'Pod prawym przyciskiem myszy na zdjęciach, plikach PSD i .icut.'),
      row('Narzędzia i panele', Brand.button('Przywróć', async () => { if (await confirmDialog('Przywrócić domyślne ustawienia narzędzi i układ paneli?')) { s.panels = {}; localStorage.removeItem('imagecut.tools2'); loadToolOptions(); saveSettings(); buildDock(); refreshOptions(); toast('Przywrócono ustawienia domyślne'); } }), 'Przywraca domyślne opcje narzędzi i układ paneli.')] },
    { id: 'about', icon: 'info', label: 'O programie', build: () => Brand.about({ logo: 'img/logo.svg', name: 'ImageCut', version: APP_VERSION, open: () => api.openExternal(GITHUB_URL), text: 'Edytor obrazów dla Windows z układem i skrótami znanymi z Photoshopa: warstwy, maski, grupy, warstwy dopasowania, style, obiekty inteligentne, tekst, kształty, ścieżki, Camera Raw i filtry. Projekty .icut zachowują wszystko; program otwiera i zapisuje też pliki PSD.', built: 'Zbudowano w oparciu o Electron. Niezależny projekt, niezwiązany z firmą Adobe.' }) },
  ];
  let ui; const mount = page => { const old = ui; ui = Brand.settings({ pages, page, onOk: () => m.close(true), onCancel: () => m.close(false), onReset: () => { use(Object.fromEntries(SETTINGS_KEYS.filter(k => k !== 'lang').map(k => [k, DEFAULT_SETTINGS[k]]))); ui.refresh(); } }); if (old) { old.el.replaceWith(ui.el); ui.el.focus(); updateWelcome(); } };
  mount(tab);
  const m = openModal({ className: 'bare', bare: ui.el, onClose: ok => { if (!ok && SETTINGS_KEYS.some(k => before[k] !== s[k])) use(before); menuJob.then(() => { if (!ok && menu !== menu0) setMenu(menu0); else if (s.explorerMenu && s.lang !== before.lang) setMenu(true); }); buildDock(); buildOptions(); updateWelcome(); } });
}
let _autoT = 0; function setAutosave() { clearInterval(_autoT); const m = App.settings.autosave; if (m > 0) _autoT = setInterval(autosaveTick, m * 60000); }
function shortcutsDialog() {
  const rows = [['Narzędzia (Shift + litera przełącza w grupie)', '']], q = h('input', { type: 'text', placeholder: 'Szukaj polecenia lub skrótu…', autofocus: true, class: 'wide' }), box = h('div', { class: 'shortcuts' }); TOOL_GROUPS.forEach(g => g && g.forEach(id => { if (App.tools[id].key) rows.push([App.tools[id].name, App.tools[id].key]); }));
  rows.push(['Malowanie i widok', '']); [['Przełącz kolory', 'X'], ['Kolory domyślne', 'D'], ['Szybka maska', 'Q'], ['Tryb ekranu', 'F'], ['Ukryj / pokaż panele', 'Tab'], ['Ukryj / pokaż panele po prawej', 'Shift+Tab'], ['Rozmiar pędzla', '[  ]'], ['Twardość pędzla', 'Shift+[  ]'], ['Rozmiar i twardość myszą', 'Alt + prawy przycisk'], ['Krycie narzędzia lub warstwy', '1 … 0'], ['Przepływ / wypełnienie', 'Shift+1 … 0'], ['Następny / poprzedni tryb mieszania', 'Shift+= / Shift+-'], ['Zablokuj przezroczystość', '/'], ['Tymczasowa rączka', 'Spacja'], ['Tymczasowe Przesunięcie', 'Ctrl'], ['Powiększanie kółkiem', 'Ctrl + kółko'], ['Przesuwanie w górę i w dół / w bok', 'Kółko / Shift + kółko'], ['Przesuń o 1 / 10 px', 'Strzałki / Shift'], ['Warstwa wyżej / niżej', 'Alt+] / Alt+['], ['Ścieżka jako zaznaczenie', 'Ctrl+Enter'], ['Następny dokument', 'Ctrl+Tab']].forEach(r => rows.push(r));
  let lm = ''; eachItem((i, m) => { if (!i.key) return; if (m !== lm) { lm = m; rows.push([m, '']); } rows.push([i.label, i.key]); }); const draw = () => { const s = q.value.toLowerCase(); box.innerHTML = ''; rows.filter(r => !s || (r[1] && (Tx(r[0]) + ' ' + Tx(r[1])).toLowerCase().includes(s))).forEach(([a, b]) => box.append(b ? h('div', { class: 'sc-row' }, h('span', null, a), h('kbd', null, b)) : h('div', { class: 'sc-head' }, a))); }; q.addEventListener('input', draw); draw(); openModal({ title: 'Skróty klawiszowe', width: 560, content: h('div', { class: 'form' }, q, box), buttons: [{ label: 'Zamknij', primary: true }] });
}
async function handleCloseRequest() { while (Modal.open) Modal.top.cancel(); commitTool(); for (const d of App.docs.slice()) { if (!isDirty(d)) continue; switchDoc(d); const r = await saveChangesDialog(d.name); if (!r) return; if (r === 'save' && !(await saveProject(d))) return; } for (const d of App.docs) if (d.recId) await api.recoveryClear(d.recId); api.confirmClose(); }

/* ---- Start ---- */
async function init() {
  loadSettings(); loadToolOptions(); applyTheme(); initPatterns(); loadUserTips();
  try { APP_VERSION = await api.version(); } catch { /* ignore */ }
  try { const c = JSON.parse(localStorage.getItem('imagecut.colors') || 'null'); if (c) { App.fg = c.fg; App.bg = c.bg; } } catch { /* ignore */ }
  $$('[data-i]').forEach(e => { e.innerHTML = icon(e.dataset.i, 26); }); $('#color-swap').innerHTML = icon('swap', 13); $('#color-reset').innerHTML = icon('reset', 13); $('#btn-quick').innerHTML = icon('quick', 18); $('#btn-screen').innerHTML = icon('screen', 18);
  view.canvas = $('#view'); view.vp = $('#viewport'); buildMenubar(); buildDock(); buildStrip();
  $('#fg-swatch').addEventListener('click', () => colorPicker('Próbnik kolorów (kolor pierwszego planu)', App.fg, setFg)); $('#bg-swatch').addEventListener('click', () => colorPicker('Próbnik kolorów (kolor tła)', App.bg, setBg)); $('#color-swap').addEventListener('click', swapColors); $('#color-reset').addEventListener('click', resetColors); $('#btn-quick').addEventListener('click', () => App.cur && toggleQuickMask()); $('#btn-screen').addEventListener('click', () => screenMode((scrMode + 1) % 3)); $('#btn-screen').addEventListener('contextmenu', e => { e.preventDefault(); popMenu(MENUS.find(m => m.label === 'Widok').items().find(i => i.label === 'Tryb ekranu').sub, e); }); $('#btn-quick').addEventListener('contextmenu', e => e.preventDefault());
  $('#welcome').addEventListener('dblclick', e => { if (e.target.id === 'welcome') openDialog('pictures'); });
  const zi = $('#zoom-input'); zi.addEventListener('change', () => { const v = parseFloat(zi.value.replace(',', '.')); if (v > 0) setZoom(v / 100); zi.blur(); }); zi.addEventListener('keydown', e => { if (e.key === 'Enter') zi.dispatchEvent(new Event('change')); }); $('#ruler-c').addEventListener('dblclick', () => { App.settings.rulers = false; saveSettings(); });
  document.addEventListener('pointerdown', e => { if (homeOpen() && e.target.closest('#toolbar, #optionsbar, #tabs, #panels, #strip, #popout')) toggleHome(false); }, true);
  setupNumberWheel(); setupViewport(); setupDrop(); document.addEventListener('keydown', onKeyDown); document.addEventListener('keyup', onKeyUp); window.addEventListener('blur', () => { App.spaceDown = App.altDown = false; updateCursor(); });
  document.addEventListener('paste', e => { if (!Modal.open && !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); }); document.addEventListener('contextmenu', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
  api.onCloseRequest(handleCloseRequest); let queue = Promise.resolve(); const openNext = p => { queue = queue.then(() => openPath(p)).catch(() => {}); }; api.onOpenPath(openNext); setTool('move'); switchDoc(null); colorsChanged(); updateWelcome(); setAutosave();
  await offerRecovery(); (await api.initialFiles()).forEach(openNext);
  if (App.settings.explorerMenu) setTimeout(() => api.refreshExplorerMenu(Tx('Otwórz w ImageCut')), 3000);
}
document.addEventListener('DOMContentLoaded', init);
