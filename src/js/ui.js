'use strict';
/* ===== Interfejs: menu, panele, karty, skróty, ustawienia ===== */

const GITHUB_URL = 'https://github.com/Exoriem';
let APP_VERSION = '1.0.0';

/* ---- Dokumenty i karty ---- */
function addDoc(d) {
  App.docs.push(d);
  switchDoc(d);
}
function switchDoc(d) {
  if (App.tool && App.tool.cancel) App.tool.cancel(true);
  App.cur = d;
  $('#welcome').classList.toggle('hidden', !!d);
  document.body.classList.toggle('has-doc', !!d);
  refreshUI();
  requestRender();
}
async function closeDoc(d = App.cur) {
  if (!d) return;
  if (isDirty(d)) {
    if (App.cur !== d) switchDoc(d);
    const r = await saveChangesDialog(d.name);
    if (!r) return false;
    if (r === 'save' && !(await saveProject(d))) return false;
  }
  const i = App.docs.indexOf(d);
  App.docs.splice(i, 1);
  if (App.cur === d) switchDoc(App.docs[Math.min(i, App.docs.length - 1)] || null);
  else updateTabs();
  return true;
}
function updateTabs() {
  const t = $('#tabs');
  t.innerHTML = '';
  App.docs.forEach(d => {
    const tab = h('div', { class: 'tab' + (d === App.cur ? ' on' : ''), title: d.path || d.name },
      h('span', { class: 'tab-name' }, d.name), isDirty(d) ? h('span', { class: 'dot' }, '●') : null,
      h('button', { class: 'tab-x', html: icon('close', 12), onclick: e => { e.stopPropagation(); closeDoc(d); } }));
    tab.addEventListener('mousedown', e => { if (e.button === 1) { e.preventDefault(); closeDoc(d); } });
    tab.addEventListener('click', () => { if (App.cur !== d) switchDoc(d); });
    t.append(tab);
  });
}
function updateTitle() {
  const d = App.cur;
  const t = d ? `${d.name}${isDirty(d) ? ' *' : ''} (${d.width}×${d.height}) — ImageCut` : 'ImageCut';
  document.title = t;
  api.setTitle(t);
}
function updateStatus() {
  const d = App.cur;
  const s = $('#status-doc'), z = $('#zoom-input'), p = $('#status-pos'), tl = $('#status-tool'), sel = $('#status-sel');
  if (!s) return;
  tl.textContent = App.tool ? App.tool.hint || App.tool.name : '';
  if (!d) { s.textContent = ''; z.value = ''; p.textContent = ''; sel.textContent = ''; return; }
  s.textContent = `${d.width} × ${d.height} px · ${d.layers.length} warstw${d.layers.length === 1 ? 'a' : ''}`;
  if (document.activeElement !== z) z.value = Math.round(d.zoom * 1000) / 10 + '%';
  sel.textContent = d.selBounds ? `Zazn.: ${d.selBounds.w} × ${d.selBounds.h}` : '';
  if (App.hover) p.textContent = `X: ${Math.floor(App.hover.x)}  Y: ${Math.floor(App.hover.y)}`;
}

/* ---- Panel warstw ---- */
const THUMB_W = 46, THUMB_H = 34;
/* Miniatura dopasowana do zawartości warstwy (przycięta do nieprzezroczystego obszaru) */
function makeLayerThumb(L, d) {
  const box = h('div', { class: 'thumb-box' });
  // szybkie wyznaczenie obszaru zawartości na pomniejszonej kopii
  const s = Math.min(1, 256 / Math.max(d.width, d.height));
  const sw = Math.max(1, Math.round(d.width * s)), sh = Math.max(1, Math.round(d.height * s));
  const probe = temp('thumbProbe', sw, sh);
  probe.getContext('2d').drawImage(L.canvas, 0, 0, sw, sh);
  const b = alphaBounds(probe);
  let src;
  if (!b) src = { x: 0, y: 0, w: d.width, h: d.height };
  else {
    const x0 = Math.max(0, Math.floor(b.x / s) - 1), y0 = Math.max(0, Math.floor(b.y / s) - 1);
    const x1 = Math.min(d.width, Math.ceil((b.x + b.w) / s) + 1), y1 = Math.min(d.height, Math.ceil((b.y + b.h) / s) + 1);
    src = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }
  const k = Math.min(THUMB_W / src.w, THUMB_H / src.h);
  const cw = Math.max(2, Math.round(src.w * k)), ch = Math.max(2, Math.round(src.h * k));
  const dpr = window.devicePixelRatio || 1;
  const th = newCanvas(cw * dpr, ch * dpr);
  th.className = 'thumb' + (b ? '' : ' empty');
  th.style.width = cw + 'px'; th.style.height = ch + 'px';
  const tg = th.getContext('2d');
  tg.imageSmoothingQuality = 'high';
  // stopniowe zmniejszanie dla ostrości przy dużych obrazach
  let img = L.canvas, ix = src.x, iy = src.y, iw = src.w, ih = src.h;
  while (iw / 2 > th.width * 1.5 && ih / 2 > th.height * 1.5) {
    const t = newCanvas(iw / 2, ih / 2), g2 = t.getContext('2d');
    g2.imageSmoothingQuality = 'high';
    g2.drawImage(img, ix, iy, iw, ih, 0, 0, t.width, t.height);
    img = t; ix = 0; iy = 0; iw = t.width; ih = t.height;
  }
  tg.drawImage(img, ix, iy, iw, ih, 0, 0, th.width, th.height);
  box.append(th);
  box.title = 'Ctrl+klik: zaznacz zawartość warstwy';
  return box;
}

let dragLayerId = null;
function updateLayersPanel() {
  const list = $('#layer-list');
  const d = App.cur;
  list.innerHTML = '';
  const blend = $('#layer-blend'), op = $('#layer-opacity');
  if (!d) { blend.disabled = true; op.disabled = true; return; }
  const A = activeLayer(d);
  blend.disabled = !A; op.disabled = !A;
  if (A) { blend.value = A.blend; op.set(Math.round(A.opacity * 100)); }
  for (let i = d.layers.length - 1; i >= 0; i--) {
    const L = d.layers[i];
    const th = makeLayerThumb(L, d);
    th.title = 'Ctrl+klik: zaznacz zawartość warstwy';
    th.addEventListener('click', e => { if (e.ctrlKey) { e.stopPropagation(); selectionFromLayer(L); } });
    const row = h('div', { class: 'layer' + (L.id === d.activeId ? ' on' : '') + (L.visible ? '' : ' hidden-layer'), draggable: 'true' },
      h('button', { class: 'icon-btn eye', title: 'Pokaż/ukryj', html: icon(L.visible ? 'eye' : 'eyeoff', 16), onclick: e => { e.stopPropagation(); LayerOps.setProp(L.id, 'visible', !L.visible, L.visible ? 'Ukrycie warstwy' : 'Pokazanie warstwy'); } }),
      th,
      h('div', { class: 'layer-name' }, h('span', null, L.name), h('small', null, (L.text ? 'Tekst · ' : '') + (BLEND_MODES.find(b => b[0] === L.blend) || ['', ''])[1] + (L.opacity < 1 ? ` · ${Math.round(L.opacity * 100)}%` : ''))),
      h('button', { class: 'icon-btn lock' + (L.locked ? ' on' : ''), title: 'Zablokuj/odblokuj', html: icon(L.locked ? 'lock' : 'unlock', 15), onclick: e => { e.stopPropagation(); LayerOps.setProp(L.id, 'locked', !L.locked, L.locked ? 'Odblokowanie warstwy' : 'Zablokowanie warstwy'); } }),
    );
    row.addEventListener('click', () => { if (d.activeId !== L.id) { commitTool(); d.activeId = L.id; updateLayersPanel(); } });
    row.addEventListener('dblclick', e => { if (!e.target.closest('button') && !e.target.closest('.thumb-box')) LayerOps.rename(L.id); });
    row.addEventListener('dragstart', e => { dragLayerId = L.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'layer'); row.classList.add('dragging'); });
    row.addEventListener('dragend', () => { dragLayerId = null; row.classList.remove('dragging'); $$('.layer', list).forEach(x => x.classList.remove('drop-above', 'drop-below')); });
    row.addEventListener('dragover', e => {
      if (dragLayerId == null) return;
      e.preventDefault();
      const r = row.getBoundingClientRect(), above = e.clientY < r.top + r.height / 2;
      row.classList.toggle('drop-above', above); row.classList.toggle('drop-below', !above);
    });
    row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
    row.addEventListener('drop', e => {
      if (dragLayerId == null) return;
      e.preventDefault(); e.stopPropagation();
      const r = row.getBoundingClientRect(), above = e.clientY < r.top + r.height / 2;
      const from = layerIndex(d, dragLayerId);
      let to = layerIndex(d, L.id) + (above ? 1 : 0);
      if (from < to) to--;
      LayerOps.moveTo(dragLayerId, to);
    });
    list.append(row);
  }
}

/* ---- Panel historii ---- */
function updateHistoryPanel() {
  const list = $('#history-list');
  const d = App.cur;
  list.innerHTML = '';
  if (!d) return;
  const mk = (name, idx) => h('div', { class: 'hist' + (idx === d.hIndex ? ' on' : '') + (idx > d.hIndex ? ' future' : ''), onclick: () => jumpHistory(idx) }, name);
  list.append(mk(d.baseName || 'Nowy dokument', -1));
  d.history.forEach((e, i) => list.append(mk(e.name, i)));
  const on = list.querySelector('.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

/* ---- Kolory ---- */
const SWATCHES = ['#000000', '#ffffff', '#7f7f7f', '#c3c3c3', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#3949ab', '#8e24aa', '#d81b60', '#6d4c41', '#ff8a80', '#ffd180', '#ffff8d', '#b9f6ca', '#84ffff', '#82b1ff', '#b388ff', '#ff80ab', '#263238', '#795548'];
function updateColorSwatches() {
  $('#fg-swatch').style.background = App.fg;
  $('#bg-swatch').style.background = App.bg;
  $('#fg-input').value = App.fg;
  $('#bg-input').value = App.bg;
  $('#color-hex').value = App.fg.toUpperCase();
  localStorage.setItem('imagecut.colors', JSON.stringify({ fg: App.fg, bg: App.bg }));
}
function buildColorPanel() {
  const pal = $('#palette');
  SWATCHES.forEach(c => {
    const s = h('button', { class: 'sw', style: { background: c }, title: c + ' (Alt+klik = tło)' });
    s.addEventListener('click', e => setColor(e.altKey ? 'bg' : 'fg', c));
    s.addEventListener('contextmenu', e => { e.preventDefault(); setColor('bg', c); });
    pal.append(s);
  });
  $('#fg-swatch').addEventListener('click', () => $('#fg-input').click());
  $('#bg-swatch').addEventListener('click', () => $('#bg-input').click());
  $('#fg-input').addEventListener('input', e => setColor('fg', e.target.value));
  $('#bg-input').addEventListener('input', e => setColor('bg', e.target.value));
  $('#color-swap').addEventListener('click', swapColors);
  $('#color-reset').addEventListener('click', resetColors);
  $('#color-hex').addEventListener('change', e => {
    let v = e.target.value.trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) setColor('fg', rgbToHex(...Object.values(hexToRgb(v))));
    else updateColorSwatches();
  });
}
function swapColors() { const t = App.fg; App.fg = App.bg; App.bg = t; updateColorSwatches(); }
function resetColors() { App.fg = '#000000'; App.bg = '#ffffff'; updateColorSwatches(); }

/* ---- Pasek narzędzi ---- */
function buildToolbar() {
  const tb = $('#tools');
  const groups = [['move'], ['marquee', 'ellipse', 'lasso', 'wand'], ['crop', 'eyedrop'], ['brush', 'eraser', 'clone', 'fill', 'gradient'], ['text', 'shape'], ['hand', 'zoom']];
  groups.forEach((g, gi) => {
    if (gi) tb.append(h('div', { class: 'tool-sep' }));
    g.forEach(id => {
      const t = App.tools[id];
      const b = h('button', { class: 'tool', 'data-id': id, title: `${t.name} (${t.key})`, html: icon(t.icon, 20) });
      b.addEventListener('click', () => setTool(id));
      tb.append(b);
    });
  });
}

/* ---- Menu ---- */
const MENUS = [
  { label: 'Plik', items: () => [
    { label: 'Nowy…', key: 'Ctrl+N', action: newDocDialog },
    { label: 'Otwórz…', key: 'Ctrl+O', action: openDialog },
    { label: 'Nowy ze schowka', key: 'Ctrl+Alt+V', action: newFromClipboard },
    { label: 'Wstaw obraz jako warstwę…', key: 'Ctrl+Shift+O', action: placeDialog, doc: true },
    '-',
    { label: 'Zapisz projekt (.icut)', key: 'Ctrl+S', action: () => saveProject(), doc: true },
    { label: 'Zapisz projekt jako…', key: 'Ctrl+Shift+S', action: () => saveProject(App.cur, true), doc: true },
    { label: 'Eksportuj (PNG, JPG, WEBP…)', key: 'Ctrl+Shift+E', action: () => exportDialog(), doc: true },
    { label: 'Szybki eksport PNG', key: 'Ctrl+Alt+Shift+E', action: () => exportDialog('png'), doc: true },
    '-',
    ...(App.settings.recent.length ? [{ header: 'Ostatnio otwierane' }, ...App.settings.recent.slice(0, 8).map(p => ({ label: basename(p), title: p, action: () => openPath(p) })), '-'] : []),
    { label: 'Zamknij kartę', key: 'Ctrl+W', action: () => closeDoc(), doc: true },
    { label: 'Zakończ', key: 'Alt+F4', action: () => window.close() },
  ] },
  { label: 'Edycja', items: () => [
    { label: 'Cofnij', key: 'Ctrl+Z', action: undo, doc: true },
    { label: 'Ponów', key: 'Ctrl+Y', action: redo, doc: true },
    '-',
    { label: 'Wytnij', key: 'Ctrl+X', action: () => copySelection(false, true), doc: true },
    { label: 'Kopiuj', key: 'Ctrl+C', action: () => copySelection(false), doc: true },
    { label: 'Kopiuj scalone', key: 'Ctrl+Shift+C', action: () => copySelection(true), doc: true },
    { label: 'Wklej', key: 'Ctrl+V', action: paste },
    '-',
    { label: 'Wypełnij kolorem pierwszoplanowym', key: 'Alt+Backspace', action: () => LayerOps.fillWith(App.fg), doc: true },
    { label: 'Wypełnij kolorem tła', key: 'Ctrl+Backspace', action: () => LayerOps.fillWith(App.bg), doc: true },
    { label: 'Obrysuj zaznaczenie…', action: () => LayerOps.strokeSelection(), doc: true },
    { label: 'Usuń (zaznaczenie / warstwę)', key: 'Delete', action: () => LayerOps.clear(), doc: true },
    '-',
    { label: 'Ustawienia…', key: 'Ctrl+K', action: () => settingsDialog() },
  ] },
  { label: 'Obraz', items: () => [
    { label: 'Korekty', header: true },
    { label: 'Filtr Camera Raw…', key: 'Ctrl+Shift+A', action: openCameraRaw, doc: true },
    { label: 'Jasność / Kontrast…', action: Adjust.brightnessContrast, doc: true },
    { label: 'Poziomy…', key: 'Ctrl+L', action: Adjust.levels, doc: true },
    { label: 'Krzywe…', key: 'Ctrl+M', action: Adjust.curves, doc: true },
    { label: 'Barwa / Nasycenie…', key: 'Ctrl+U', action: Adjust.hueSaturation, doc: true },
    { label: 'Jaskrawość…', action: Adjust.vibrance, doc: true },
    { label: 'Balans kolorów…', key: 'Ctrl+B', action: Adjust.colorBalance, doc: true },
    { label: 'Próg…', action: Adjust.threshold, doc: true },
    { label: 'Posteryzacja…', action: Adjust.posterize, doc: true },
    { label: 'Odwróć kolory', key: 'Ctrl+I', action: Adjust.invert, doc: true },
    { label: 'Desaturacja', key: 'Ctrl+Shift+U', action: Adjust.desaturate, doc: true },
    { label: 'Sepia', action: Adjust.sepia, doc: true },
    { label: 'Autokontrast', key: 'Ctrl+Shift+L', action: Adjust.autoContrast, doc: true },
    '-',
    { label: 'Rozmiar obrazu…', key: 'Ctrl+Alt+I', action: ImageOps.resizeDialog, doc: true },
    { label: 'Rozmiar płótna…', key: 'Ctrl+Alt+C', action: ImageOps.canvasSizeDialog, doc: true },
    { label: 'Kadruj do zaznaczenia', action: ImageOps.cropToSelection, doc: true },
    { label: 'Przytnij przezroczyste krawędzie', action: ImageOps.trim, doc: true },
    '-',
    { label: 'Obróć 90° w prawo', action: () => ImageOps.rotate(90), doc: true },
    { label: 'Obróć 90° w lewo', action: () => ImageOps.rotate(-90), doc: true },
    { label: 'Obróć 180°', action: () => ImageOps.rotate(180), doc: true },
    { label: 'Odbij w poziomie', action: () => ImageOps.flip(true), doc: true },
    { label: 'Odbij w pionie', action: () => ImageOps.flip(false), doc: true },
  ] },
  { label: 'Warstwa', items: () => [
    { label: 'Nowa warstwa', key: 'Ctrl+Shift+N', action: () => LayerOps.add(), doc: true },
    { label: 'Duplikuj warstwę / warstwa przez kopiowanie', key: 'Ctrl+J', action: () => LayerOps.duplicate(), doc: true },
    { label: 'Warstwa przez wycięcie', key: 'Ctrl+Shift+J', action: () => LayerOps.viaCopy(true), doc: true },
    { label: 'Usuń warstwę', action: () => LayerOps.remove(), doc: true },
    { label: 'Zmień nazwę…', key: 'F2', action: () => App.cur && LayerOps.rename(App.cur.activeId), doc: true },
    '-',
    { label: 'Przekształć warstwę (skala, obrót)…', key: 'Ctrl+T', action: () => LayerOps.transformDialog(), doc: true },
    { label: 'Odbij warstwę w poziomie', action: () => LayerOps.flipLayer(true), doc: true },
    { label: 'Odbij warstwę w pionie', action: () => LayerOps.flipLayer(false), doc: true },
    '-',
    { label: 'Przenieś wyżej', key: 'Ctrl+]', action: () => LayerOps.move(1), doc: true },
    { label: 'Przenieś niżej', key: 'Ctrl+[', action: () => LayerOps.move(-1), doc: true },
    '-',
    { label: 'Scal w dół', key: 'Ctrl+E', action: () => LayerOps.mergeDown(), doc: true },
    { label: 'Scal widoczne', key: 'Ctrl+Shift+M', action: () => LayerOps.mergeVisible(), doc: true },
    { label: 'Spłaszcz obraz', action: () => LayerOps.flattenImage(), doc: true },
  ] },
  { label: 'Zaznacz', items: () => [
    { label: 'Wszystko', key: 'Ctrl+A', action: selectAll, doc: true },
    { label: 'Odznacz', key: 'Ctrl+D', action: deselect, doc: true },
    { label: 'Odwróć zaznaczenie', key: 'Ctrl+Shift+I', action: invertSelection, doc: true },
    { label: 'Zaznacz zawartość warstwy', action: () => selectionFromLayer(activeLayer()), doc: true },
    '-',
    { label: 'Wtapianie…', key: 'Shift+F6', action: () => numberAsk('Wtapianie', 'Promień (px)', 5, 0.5, 250, featherSelection), doc: true },
    { label: 'Rozszerz…', action: () => numberAsk('Rozszerz zaznaczenie', 'Piksele', 5, 1, 200, v => growSelection(v)), doc: true },
    { label: 'Zwęź…', action: () => numberAsk('Zwęź zaznaczenie', 'Piksele', 5, 1, 200, v => growSelection(-v)), doc: true },
  ] },
  { label: 'Filtry', items: () => [
    { label: 'Filtr Camera Raw…', action: openCameraRaw, doc: true },
    '-',
    { label: 'Rozmycie gaussowskie…', action: Filters.gaussian, doc: true },
    { label: 'Rozmycie ruchu…', action: Filters.motionBlur, doc: true },
    { label: 'Maska wyostrzająca…', action: Filters.unsharp, doc: true },
    { label: 'Wyostrz', action: Filters.sharpenQuick, doc: true },
    { label: 'Dodaj szum…', action: Filters.noise, doc: true },
    { label: 'Pikselizacja…', action: Filters.pixelate, doc: true },
    { label: 'Płaskorzeźba', action: Filters.emboss, doc: true },
    { label: 'Wykrywanie krawędzi', action: Filters.edges, doc: true },
  ] },
  { label: 'Widok', items: () => [
    { label: 'Powiększ', key: 'Ctrl+=', action: () => zoomStep(1), doc: true },
    { label: 'Pomniejsz', key: 'Ctrl+-', action: () => zoomStep(-1), doc: true },
    { label: 'Dopasuj do okna', key: 'Ctrl+0', action: () => fitView(), doc: true },
    { label: 'Rzeczywiste piksele (100%)', key: 'Ctrl+1', action: () => setZoom(1), doc: true },
    '-',
    { label: (App.settings.pixelGrid ? '✓ ' : '') + 'Siatka pikseli (przy dużym powiększeniu)', action: () => { App.settings.pixelGrid = !App.settings.pixelGrid; saveSettings(); } },
    { label: (App.settings.theme === 'dark' ? 'Motyw jasny' : 'Motyw ciemny'), action: () => { App.settings.theme = App.settings.theme === 'dark' ? 'light' : 'dark'; saveSettings(); } },
  ] },
  { label: 'Pomoc', items: () => [
    { label: 'Skróty klawiszowe', key: 'F1', action: shortcutsDialog },
    { label: 'Ustawienia…', action: () => settingsDialog() },
    { label: 'O programie', action: () => settingsDialog('about') },
    '-',
    { label: 'GitHub twórcy (Exoriem)', action: () => api.openExternal(GITHUB_URL) },
  ] },
];
let openMenuEl = null;
function buildMenubar() {
  const bar = $('#menubar');
  bar.append(h('div', { class: 'brand', html: '<span class="logo"></span>ImageCut' }));
  MENUS.forEach(m => {
    const btn = h('button', { class: 'menu-btn' }, m.label);
    btn.addEventListener('mousedown', e => { e.preventDefault(); if (openMenuEl && openMenuEl.owner === btn) closeMenu(); else showMenu(m, btn); });
    btn.addEventListener('mouseenter', () => { if (openMenuEl && openMenuEl.owner !== btn) showMenu(m, btn); });
    bar.append(btn);
  });
  bar.append(h('div', { class: 'spacer' }),
    h('button', { class: 'icon-btn', title: 'Ustawienia (Ctrl+K)', html: icon('settings', 17), onclick: () => settingsDialog() }));
  document.addEventListener('mousedown', e => { if (openMenuEl && !e.target.closest('.menu-pop') && !e.target.closest('.menu-btn')) closeMenu(); });
}
function showMenu(m, btn) {
  closeMenu();
  const pop = h('div', { class: 'menu-pop' });
  m.items().forEach(it => {
    if (it === '-') { pop.append(h('div', { class: 'menu-sep' })); return; }
    if (it.header === true || (it.header && !it.action)) { pop.append(h('div', { class: 'menu-header' }, it.header === true ? it.label : it.header)); return; }
    const dis = it.doc && !App.cur;
    const el = h('button', { class: 'menu-item', disabled: dis, title: it.title || '' }, h('span', null, it.label), it.key ? h('kbd', null, it.key) : null);
    el.addEventListener('click', () => { closeMenu(); it.action(); });
    pop.append(el);
  });
  const r = btn.getBoundingClientRect();
  pop.style.left = r.left + 'px'; pop.style.top = r.bottom + 'px';
  document.body.append(pop);
  pop.owner = btn;
  btn.classList.add('on');
  openMenuEl = pop;
}
function closeMenu() { if (openMenuEl) { openMenuEl.owner.classList.remove('on'); openMenuEl.remove(); openMenuEl = null; } }

function numberAsk(title, label, value, min, max, fn) {
  const s = slider({ label, min, max, step: min < 1 ? 0.5 : 1, value });
  openModal({ title, width: 380, content: h('div', { class: 'form' }, s), buttons: [{ label: 'Anuluj' }, { label: 'OK', primary: true, action: () => fn(s.get()) }] });
}

/* ---- Skróty ---- */
function keyString(e) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  let k = e.key;
  const c = e.code || '';
  if (c.startsWith('Key')) k = c.slice(3);
  else if (c.startsWith('Digit')) k = c.slice(5);
  else if (c === 'BracketLeft') k = '[';
  else if (c === 'BracketRight') k = ']';
  else if (c === 'Equal' || c === 'NumpadAdd') k = '=';
  else if (c === 'Minus' || c === 'NumpadSubtract') k = '-';
  else if (c === 'Numpad0') k = '0';
  else if (c === 'Numpad1') k = '1';
  else if (k.length === 1) k = k.toUpperCase();
  parts.push(k);
  return parts.join('+');
}
function normKey(s) {
  const p = s.split('+');
  const k = p.pop();
  const mods = ['Ctrl', 'Alt', 'Shift'].filter(m => p.includes(m));
  return [...mods, k].join('+');
}
let SHORTCUTS = {};
function buildShortcuts() {
  SHORTCUTS = {};
  MENUS.forEach(m => m.items().forEach(it => { if (it && it.key && it.action && it.key !== 'Alt+F4') SHORTCUTS[normKey(it.key)] = it; }));
}

function onKeyDown(e) {
  if (e.key === 'Alt') { e.preventDefault(); App.altDown = true; updateCursor(); }
  if (Modal.open) {
    const top = Modal.top;
    if (e.key === 'Escape') { e.preventDefault(); top.cancel(); }
    else if (e.key === 'Enter' && (e.ctrlKey || (!top.noPrimaryEnter && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON'))) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.blur && document.activeElement.type === 'number') document.activeElement.dispatchEvent(new Event('change'));
      top.primary();
    }
    return;
  }
  if (openMenuEl && e.key === 'Escape') { closeMenu(); return; }
  const tag = e.target.tagName;
  const typing = (tag === 'INPUT' && !['range', 'checkbox', 'color', 'button'].includes(e.target.type)) || tag === 'TEXTAREA' || tag === 'SELECT';
  if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.key === ' ' && !e.repeat) { App.spaceDown = true; updateCursor(); e.preventDefault(); return; }
  if (App.tool && App.tool.keydown && App.tool.keydown(e)) { e.preventDefault(); return; }
  const ks = keyString(e);
  if (ks === 'Ctrl+Shift+Z') { e.preventDefault(); redo(); return; }
  const sc = SHORTCUTS[ks];
  if (sc) {
    e.preventDefault();
    if (sc.doc && !App.cur) return;
    sc.action();
    return;
  }
  if (e.ctrlKey || e.metaKey) return;
  const d = App.cur;
  switch (e.key) {
    case 'Escape':
      if (App.tool && App.tool.cancel) App.tool.cancel(false);
      if (d && d.sel && !(App.tool && App.tool.id === 'crop')) deselect();
      return;
    case 'Backspace':
      if (e.altKey) { e.preventDefault(); LayerOps.fillWith(App.fg); }
      return;
    case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown':
      if (d && App.tool && App.tool.id === 'move') {
        e.preventDefault();
        const s = e.shiftKey ? 10 : 1;
        nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0);
      }
      return;
  }
  if (e.altKey) return;
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (k === 'X') { swapColors(); return; }
  if (k === 'D') { resetColors(); return; }
  if (k === '[' || k === ']') {
    const t = App.tool && TO[App.tool.id];
    if (t && t.size != null) {
      const f = k === ']' ? 1 : -1;
      t.size = clamp(Math.round(t.size + f * Math.max(1, t.size * 0.12)), 1, 1000);
      saveToolOptions(); refreshOptions();
      requestRender();
    }
    return;
  }
  const group = TOOL_LIST.filter(t => t.key === k);
  if (group.length) {
    const i = group.indexOf(App.tool);
    setTool(group[(i + 1) % group.length].id);
  }
}
function onKeyUp(e) {
  if (e.key === ' ') { App.spaceDown = false; updateCursor(); }
  if (e.key === 'Alt') { e.preventDefault(); App.altDown = false; updateCursor(); }
}

/* ---- Wskaźnik / płótno ---- */
function setupViewport() {
  const cv = view.canvas;
  const vp = view.vp;
  new ResizeObserver(() => requestRender()).observe(vp);
  cv.addEventListener('pointerdown', e => {
    const d = App.cur;
    if (!d) return;
    closeMenu();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    cv.setPointerCapture(e.pointerId);
    if (e.button === 1 || App.spaceDown || (App.tool.id === 'hand' && e.button === 0)) {
      App.panning = { x: e.clientX, y: e.clientY, px: d.panX, py: d.panY };
      updateCursor();
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;
    App.pointerDown = true;
    const p = screenToDoc(e);
    App.hover = p;
    if (App.tool.down) App.tool.down(p, e);
  });
  cv.addEventListener('pointermove', e => {
    const d = App.cur;
    if (!d) return;
    if (App.panning) {
      d.panX = App.panning.px + e.clientX - App.panning.x;
      d.panY = App.panning.py + e.clientY - App.panning.y;
      requestRender();
      return;
    }
    const p = screenToDoc(e);
    App.hover = p;
    updateStatus();
    if (App.pointerDown && App.tool.move) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const pts = (evs.length ? evs : [e]).map(ev => ({ p: screenToDoc(ev), pr: pressureOf(ev) }));
      App.tool.move(p, e, pts);
    } else if (App.tool.overlay) requestRender();
  });
  const end = e => {
    if (App.panning) { App.panning = null; updateCursor(); return; }
    if (!App.pointerDown) return;
    App.pointerDown = false;
    const d = App.cur;
    if (d && App.tool.up) App.tool.up(screenToDoc(e), e);
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { if (!App.pointerDown) { App.hover = null; requestRender(); } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  vp.addEventListener('wheel', e => {
    const d = App.cur;
    if (!d) return;
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    const zoomMode = App.settings.wheel === 'zoom' ? !e.shiftKey : (e.ctrlKey || e.altKey);
    if (zoomMode) {
      const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
      setZoom(d.zoom * f, e.clientX - r.left, e.clientY - r.top);
    } else {
      if (e.shiftKey) d.panX -= (e.deltaY || e.deltaX);
      else { d.panX -= e.deltaX; d.panY -= e.deltaY; }
      requestRender();
    }
  }, { passive: false });
}

/* ---- Przeciągnij i upuść ---- */
function setupDrop() {
  let depth = 0;
  const ov = $('#drop-overlay');
  window.addEventListener('dragenter', e => { if (dragLayerId != null || !e.dataTransfer.types.includes('Files')) return; depth++; ov.classList.add('on'); e.preventDefault(); });
  window.addEventListener('dragleave', e => { if (dragLayerId != null) return; depth = Math.max(0, depth - 1); if (!depth) ov.classList.remove('on'); });
  window.addEventListener('dragover', e => { e.preventDefault(); });
  window.addEventListener('drop', e => {
    e.preventDefault();
    depth = 0; ov.classList.remove('on');
    if (dragLayerId != null) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length) return;
    const asLayers = !!App.cur && (e.shiftKey || !!e.target.closest('#layers-panel') || !!e.target.closest('.drop-layer'));
    openBlobFiles(files, asLayers);
  });
}

/* ---- Ekran powitalny ---- */
function updateWelcome() {
  const r = $('#recent-list');
  if (!r) return;
  r.innerHTML = '';
  const rec = App.settings.recent;
  $('#recent-wrap').style.display = rec.length ? '' : 'none';
  rec.forEach(p => {
    r.append(h('div', { class: 'recent-item', title: p, onclick: () => openPath(p) },
      h('span', { class: 'ico', html: icon(/\.icut$/i.test(p) ? 'file' : 'image', 16) }),
      h('span', { class: 'rn' }, basename(p)), h('span', { class: 'rp' }, dirname(p)),
      h('button', { class: 'icon-btn', title: 'Usuń z listy', html: icon('close', 12), onclick: ev => { ev.stopPropagation(); removeRecent(p); } })));
  });
}

/* ---- Okna dialogowe ---- */
function newDocDialog() {
  const presets = [['Własny', 0, 0], ['Full HD 1920×1080', 1920, 1080], ['4K 3840×2160', 3840, 2160], ['HD 1280×720', 1280, 720], ['Kwadrat 1080×1080', 1080, 1080], ['Instagram pion 1080×1350', 1080, 1350], ['Story 1080×1920', 1080, 1920], ['A4 300 DPI 2480×3508', 2480, 3508], ['Ikona 512×512', 512, 512], ['Miniatura YouTube 1280×720', 1280, 720]];
  const last = JSON.parse(localStorage.getItem('imagecut.newdoc') || '{"w":1920,"h":1080,"bg":"white"}');
  const pr = h('select', null, presets.map(([l], i) => h('option', { value: i }, l)));
  const wI = h('input', { type: 'number', min: 1, max: 20000, value: last.w });
  const hI = h('input', { type: 'number', min: 1, max: 20000, value: last.h });
  const name = h('input', { type: 'text', value: 'Bez tytułu ' + (App.docs.length + 1) });
  const bg = h('select', null, h('option', { value: 'white' }, 'Białe'), h('option', { value: 'transparent' }, 'Przezroczyste'), h('option', { value: 'black' }, 'Czarne'), h('option', { value: 'bg' }, 'Kolor tła'), h('option', { value: 'fg' }, 'Kolor pierwszoplanowy'));
  bg.value = last.bg;
  pr.addEventListener('change', () => { const p = presets[pr.value]; if (p[1]) { wI.value = p[1]; hI.value = p[2]; } });
  openModal({
    title: 'Nowy dokument', width: 420,
    content: h('div', { class: 'form' }, field('Nazwa', name), field('Szablon', pr), h('div', { class: 'row' }, field('Szerokość (px)', wI), field('Wysokość (px)', hI)), field('Tło', bg)),
    buttons: [{ label: 'Anuluj' }, { label: 'Utwórz', primary: true, action: () => {
      const w = clamp(+wI.value | 0, 1, 20000), hh = clamp(+hI.value | 0, 1, 20000);
      localStorage.setItem('imagecut.newdoc', JSON.stringify({ w, h: hh, bg: bg.value }));
      const d = createDoc(w, hh, name.value.trim() || 'Bez tytułu');
      const L = createLayer(w, hh, bg.value === 'transparent' ? 'Warstwa 1' : 'Tło');
      if (bg.value === 'transparent') d.layerCounter = 1;
      if (bg.value !== 'transparent') {
        const g = L.canvas.getContext('2d');
        g.fillStyle = { white: '#ffffff', black: '#000000', bg: App.bg, fg: App.fg }[bg.value];
        g.fillRect(0, 0, w, hh);
      }
      d.layers.push(L); d.activeId = L.id;
      addDoc(d);
    } }],
  });
}

function settingsDialog(tab = 'general') {
  const s = App.settings;
  const theme = h('select', null, h('option', { value: 'dark' }, 'Ciemny'), h('option', { value: 'light' }, 'Jasny'));
  theme.value = s.theme;
  const accent = h('input', { type: 'color', value: s.accent });
  const hist = slider({ label: 'Limit kroków historii', min: 5, max: 200, value: s.historyLimit });
  const checker = slider({ label: 'Rozmiar szachownicy', min: 4, max: 32, value: s.checkerSize, unit: 'px' });
  const jpg = slider({ label: 'Domyślna jakość JPG/WEBP', min: 1, max: 100, value: s.jpgQuality, unit: '%' });
  const grid = h('input', { type: 'checkbox', checked: s.pixelGrid });
  const wheel = h('select', null, h('option', { value: 'zoom' }, 'Powiększanie (Shift = przewijanie)'), h('option', { value: 'scroll' }, 'Przewijanie (Ctrl = powiększanie)'));
  wheel.value = s.wheel;
  const general = h('div', { class: 'form' },
    h('div', { class: 'row' }, field('Motyw', theme), field('Kolor akcentu', accent)),
    field('Kółko myszy', wheel),
    hist, checker, jpg,
    h('label', { class: 'opt-check' }, grid, 'Pokazuj siatkę pikseli przy powiększeniu ≥ 800%'),
    h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: async () => {
      if (await confirmDialog('Przywrócić domyślne ustawienia narzędzi i programu? Lista ostatnich plików zostanie zachowana.')) {
        const rec = App.settings.recent;
        App.settings = Object.assign({}, DEFAULT_SETTINGS, { recent: rec });
        localStorage.removeItem('imagecut.tools'); loadToolOptions(); saveSettings();
        Modal.top && Modal.top.cancel(); const t = App.tool.id; App.tool = null; setTool(t);
        toast('Przywrócono ustawienia domyślne');
      }
    } }, 'Przywróć domyślne')));
  const about = h('div', { class: 'about' },
    h('div', { class: 'about-logo' }, h('span', { class: 'logo big' })),
    h('h2', null, 'ImageCut'),
    h('div', { class: 'muted' }, 'Wersja ' + APP_VERSION),
    h('p', null, 'Szybki edytor obrazów dla Windows: warstwy, tryby mieszania, pędzle, zaznaczenia, różdżka, Camera Raw, korekty i filtry, projekty .icut zachowujące wszystkie warstwy oraz eksport do PNG, JPG, WEBP, BMP, TIFF i ICO.'),
    h('div', { class: 'author' },
      h('div', null, h('span', { class: 'muted' }, 'Twórca: '), h('b', null, 'Exoriem')),
      h('a', { href: '#', class: 'gh-link', onclick: e => { e.preventDefault(); api.openExternal(GITHUB_URL); } }, h('span', { class: 'ico', html: icon('github', 18) }), GITHUB_URL)),
    h('p', { class: 'muted small' }, 'Zbudowano w oparciu o Electron. Format projektu .icut to plik JSON z warstwami zapisanymi jako PNG.'));
  const tabs = h('div', { class: 'stabs' });
  const pages = { general, about };
  const body = h('div', { class: 'spage' });
  const show = k => { body.innerHTML = ''; body.append(pages[k]); $$('button', tabs).forEach(b => b.classList.toggle('on', b.dataset.k === k)); };
  [['general', 'Ogólne'], ['about', 'O programie']].forEach(([k, l]) => tabs.append(h('button', { 'data-k': k, onclick: () => show(k) }, l)));
  show(tab);
  openModal({
    title: 'Ustawienia', width: 520,
    content: h('div', null, tabs, body),
    buttons: [{ label: 'Anuluj' }, { label: 'Zapisz', primary: true, action: () => {
      Object.assign(App.settings, { theme: theme.value, accent: accent.value, historyLimit: hist.get(), checkerSize: checker.get(), jpgQuality: jpg.get(), pixelGrid: grid.checked, wheel: wheel.value });
      saveSettings();
      toast('Zapisano ustawienia', 'ok');
    } }],
  });
}

function shortcutsDialog() {
  const rows = [];
  rows.push(['Narzędzia', '']);
  TOOL_LIST.forEach(t => rows.push([t.name, t.key]));
  rows.push(['Inne', '']);
  [['Zamień kolory', 'X'], ['Kolory domyślne', 'D'], ['Rozmiar pędzla', '[  ]'], ['Tymczasowa rączka', 'Spacja'], ['Przesuń o 1/10 px (narzędzie Przesuwanie)', 'Strzałki / Shift'], ['Anuluj / odznacz', 'Esc'], ['Ponów', 'Ctrl+Shift+Z'], ['Powiększanie', 'Kółko myszy'], ['Konsola deweloperska', 'F12']].forEach(r => rows.push(r));
  MENUS.forEach(m => { const its = m.items().filter(i => i && i.key && i.label); if (its.length) { rows.push([m.label, '']); its.forEach(i => rows.push([i.label, i.key])); } });
  openModal({
    title: 'Skróty klawiszowe', width: 560,
    content: h('div', { class: 'shortcuts' }, rows.map(([a, b]) => b ? h('div', { class: 'sc-row' }, h('span', null, a), h('kbd', null, b)) : h('div', { class: 'sc-head' }, a))),
    buttons: [{ label: 'Zamknij', primary: true }],
  });
}

/* ---- Zamykanie aplikacji ---- */
async function handleCloseRequest() {
  if (Modal.open) Modal.stack.slice().forEach(m => m.cancel());
  const dirty = App.docs.filter(isDirty);
  for (const d of dirty) {
    switchDoc(d);
    const r = await saveChangesDialog(d.name);
    if (!r) return;
    if (r === 'save' && !(await saveProject(d))) return;
  }
  api.confirmClose();
}

/* ---- Start ---- */
async function init() {
  loadSettings();
  loadToolOptions();
  applyTheme();
  try { APP_VERSION = await api.version(); } catch { /* ignore */ }
  try { const c = JSON.parse(localStorage.getItem('imagecut.colors') || 'null'); if (c) { App.fg = c.fg; App.bg = c.bg; } } catch { /* ignore */ }
  $$('[data-i]').forEach(e => { e.innerHTML = icon(e.dataset.i, 26); });
  $('#color-swap').innerHTML = icon('swap', 13);
  $('#color-reset').innerHTML = icon('reset', 13);
  view.canvas = $('#view');
  view.vp = $('#viewport');
  buildMenubar();
  buildToolbar();
  buildColorPanel();
  updateColorSwatches();
  buildShortcuts();

  const blend = $('#layer-blend');
  BLEND_MODES.forEach(([v, l]) => blend.append(h('option', { value: v }, l)));
  blend.addEventListener('change', () => { const L = activeLayer(); if (L) LayerOps.setProp(L.id, 'blend', blend.value, 'Tryb mieszania'); });
  let opBefore = null;
  const op = slider({
    label: 'Krycie', min: 0, max: 100, value: 100, unit: '%', className: 'compact',
    onInput: v => {
      const d = App.cur, L = activeLayer(d); if (!L) return;
      if (!opBefore) opBefore = snap(d);
      L.opacity = v / 100; markDirty(d);
    },
    onChange: () => {
      const d = App.cur; if (!d || !opBefore) return;
      const before = opBefore, after = snap(d); opBefore = null;
      pushHistory(d, { name: 'Krycie warstwy', undo() { restore(d, before); }, redo() { restore(d, after); } });
      afterChange(d);
    },
  });
  op.id = 'layer-opacity';
  Object.defineProperty(op, 'disabled', { set(v) { $$('input', op).forEach(i => { i.disabled = v; }); } });
  $('#layer-opacity-slot').replaceWith(op);

  $('#btn-layer-add').addEventListener('click', () => LayerOps.add());
  $('#btn-layer-dup').addEventListener('click', () => LayerOps.duplicate());
  $('#btn-layer-merge').addEventListener('click', () => LayerOps.mergeDown());
  $('#btn-layer-up').addEventListener('click', () => LayerOps.move(1));
  $('#btn-layer-down').addEventListener('click', () => LayerOps.move(-1));
  $('#btn-layer-del').addEventListener('click', () => LayerOps.remove());
  $$('.layer-buttons button').forEach(b => { b.innerHTML = icon(b.dataset.icon, 16); });

  $('#w-new').addEventListener('click', newDocDialog);
  $('#w-open').addEventListener('click', openDialog);
  $('#w-clip').addEventListener('click', newFromClipboard);

  const zi = $('#zoom-input');
  zi.addEventListener('change', () => { const v = parseFloat(zi.value); if (v > 0) setZoom(v / 100); zi.blur(); });
  $('#zoom-fit').addEventListener('click', () => fitView());

  setupViewport();
  setupDrop();
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { App.spaceDown = false; App.altDown = false; updateCursor(); });
  document.addEventListener('paste', e => { if (!Modal.open && !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
  api.onCloseRequest(handleCloseRequest);
  api.onOpenPath(p => openPath(p));

  setTool(localStorage.getItem('imagecut.tool') || 'brush');
  updateWelcome();
  switchDoc(null);

  const files = await api.initialFiles();
  for (const f of files) await openPath(f);
}
document.addEventListener('DOMContentLoaded', init);
