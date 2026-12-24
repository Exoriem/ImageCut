'use strict';
/* ===== Wczytywanie, zapis projektu, eksport, schowek ===== */

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'jfif', 'gif', 'bmp', 'webp', 'ico', 'svg', 'avif', 'tif', 'tiff', 'psd'];
const OPEN_FILTERS = [
  { name: 'Obrazy i projekty', extensions: ['icut', ...IMAGE_EXTS] },
  { name: 'Projekt ImageCut', extensions: ['icut'] },
  { name: 'Obrazy', extensions: IMAGE_EXTS },
  { name: 'Wszystkie pliki', extensions: ['*'] },
];
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml', avif: 'image/avif' };

/* ---- Dekodowanie ---- */
async function decodeImage(bytes, ext) {
  if (ext === 'psd') return flatten(await loadPSD(bytes, ''));
  if (ext === 'tif' || ext === 'tiff') return dataToCanvas(decodeTIFF(bytes));
  const blob = new Blob([bytes], { type: MIME[ext] || '' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let w = img.naturalWidth, hh = img.naturalHeight;
    if (!w || !hh) { w = 1024; hh = 1024; }
    const c = newCanvas(w, hh);
    c.getContext('2d').drawImage(img, 0, 0, w, hh);
    return c;
  } catch (e) {
    throw new Error('Nie można odczytać obrazu (nieobsługiwany lub uszkodzony plik)');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* Minimalny dekoder TIFF: 8-bit, RGB/RGBA/szarość, bez kompresji, LZW, PackBits, predyktor 2 */
function decodeTIFF(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const le = dv.getUint16(0) === 0x4949;
  const u16 = o => dv.getUint16(o, le), u32 = o => dv.getUint32(o, le);
  if (u16(2) !== 42) throw new Error('Nieobsługiwany plik TIFF');
  const ifd = u32(4);
  const n = u16(ifd);
  const tags = {};
  const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8 };
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
    const size = (typeSize[type] || 1) * count;
    const off = size <= 4 ? e + 8 : u32(e + 8);
    const vals = [];
    for (let k = 0; k < Math.min(count, 100000); k++) {
      if (type === 3) vals.push(u16(off + k * 2));
      else if (type === 4) vals.push(u32(off + k * 4));
      else if (type === 1 || type === 7) vals.push(u8[off + k]);
      else if (type === 5) vals.push(u32(off + k * 8) / u32(off + k * 8 + 4));
      else vals.push(u8[off + k]);
    }
    tags[tag] = vals;
  }
  const W = tags[256][0], H = tags[257][0];
  const bps = (tags[258] || [1])[0];
  const comp = (tags[259] || [1])[0];
  const photo = (tags[262] || [2])[0];
  const spp = (tags[277] || [1])[0];
  const rps = (tags[278] || [H])[0];
  const offs = tags[273], counts = tags[279];
  const pred = (tags[317] || [1])[0];
  const planar = (tags[284] || [1])[0];
  if (bps !== 8 || planar !== 1) throw new Error('Obsługiwane są tylko 8-bitowe pliki TIFF');
  if (![1, 5, 32773].includes(comp)) throw new Error('Nieobsługiwana kompresja TIFF (obsługiwane: brak, LZW, PackBits)');
  const rowBytes = W * spp;
  const raw = new Uint8Array(rowBytes * H);
  let pos = 0;
  for (let s = 0; s < offs.length; s++) {
    const chunk = u8.subarray(offs[s], offs[s] + counts[s]);
    let dec;
    if (comp === 1) dec = chunk;
    else if (comp === 32773) dec = unpackBits(chunk);
    else dec = lzwDecode(chunk, rowBytes * Math.min(rps, H - (s * rps)));
    if (pred === 2) {
      const rows = Math.floor(dec.length / rowBytes);
      for (let r = 0; r < rows; r++) for (let x = spp; x < rowBytes; x++) dec[r * rowBytes + x] = (dec[r * rowBytes + x] + dec[r * rowBytes + x - spp]) & 255;
    }
    raw.set(dec.subarray(0, Math.min(dec.length, raw.length - pos)), pos);
    pos += dec.length;
  }
  const img = new ImageData(W, H), o = img.data;
  for (let i = 0, j = 0; i < W * H; i++, j += spp) {
    let r, g, b, a = 255;
    if (spp >= 3) { r = raw[j]; g = raw[j + 1]; b = raw[j + 2]; if (spp >= 4) a = raw[j + 3]; }
    else { let v = raw[j]; if (photo === 0) v = 255 - v; r = g = b = v; if (spp === 2) a = raw[j + 1]; }
    o[i * 4] = r; o[i * 4 + 1] = g; o[i * 4 + 2] = b; o[i * 4 + 3] = a;
  }
  return img;
}
function unpackBits(src) {
  const out = [];
  for (let i = 0; i < src.length;) {
    const n = (src[i++] << 24) >> 24;
    if (n >= 0) { for (let k = 0; k <= n; k++) out.push(src[i++]); }
    else if (n !== -128) { const v = src[i++]; for (let k = 0; k < 1 - n; k++) out.push(v); }
  }
  return new Uint8Array(out);
}
function lzwDecode(src, expected) {
  const out = new Uint8Array(Math.max(expected, 1));
  let op = 0, bitPos = 0, codeLen = 9;
  let dict = [], prev = null;
  const reset = () => { dict = []; for (let i = 0; i < 256; i++) dict[i] = [i]; dict[256] = null; dict[257] = null; codeLen = 9; };
  const read = () => {
    let v = 0;
    for (let i = 0; i < codeLen; i++) {
      const byte = src[(bitPos >> 3)];
      if (byte === undefined) return 257;
      v = (v << 1) | ((byte >> (7 - (bitPos & 7))) & 1);
      bitPos++;
    }
    return v;
  };
  reset();
  while (op < out.length) {
    const code = read();
    if (code === 257) break;
    if (code === 256) { reset(); prev = null; continue; }
    let entry;
    if (code < dict.length && dict[code]) entry = dict[code];
    else if (prev) entry = prev.concat(prev[0]);
    else break;
    for (let k = 0; k < entry.length && op < out.length; k++) out[op++] = entry[k];
    if (prev) dict.push(prev.concat(entry[0]));
    prev = entry;
    if (dict.length + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
  }
  return out;
}

/* ---- Otwieranie ---- */
async function openDialog(folder) { // folder: 'pictures' = zacznij w folderze Obrazy, inaczej ostatnio używany
  const files = await api.openDialog({ title: 'Otwórz obraz lub projekt', multi: true, filters: OPEN_FILTERS, folder });
  for (const f of files) await openEntry(f);
}
async function openPath(p) {
  try { await openEntry(await api.readFile(p)); }
  catch (e) { console.error(e); toast('Nie można otworzyć: ' + basename(p), 'error'); removeRecent(p); }
}
async function openEntry({ path, name, data }) {
  const ext = extOf(name);
  try {
    busy(true, 'Wczytywanie ' + name + '…');
    await nextFrame();
    const existing = path && App.docs.find(d => d.path === path);
    if (existing) { switchDoc(existing); return existing; }
    let d;
    if (ext === 'icut') d = await loadProject(data, name, path);
    else if (ext === 'psd') { d = await loadPSD(data, name); d.path = path; }
    else {
      const c = await decodeImage(data, ext);
      d = createDoc(c.width, c.height, name);
      const L = createLayer(c.width, c.height, 'Tło');
      L.canvas = c;
      d.layers.push(L); d.activeId = L.id; d.selIds = [L.id];
      d.path = path; d.baseName = 'Otwarcie';
    }
    addDoc(d);
    if (path) addRecent(path);
    return d;
  } catch (e) {
    console.error(e);
    toast(e.message || 'Błąd wczytywania', 'error', 4000);
  } finally { busy(false); }
}
async function openBlobFiles(files, asLayers) {
  for (const f of files) {
    const ext = extOf(f.name);
    if (ext !== 'icut' && !IMAGE_EXTS.includes(ext)) { toast('Nieobsługiwany plik: ' + f.name, 'warn'); continue; }
    const data = new Uint8Array(await f.arrayBuffer());
    const p = api.pathForFile(f);
    if (asLayers && App.cur && ext !== 'icut') await placeBytes(data, f.name, files.length > 1);
    else await openEntry({ path: p, name: f.name, data });
  }
}
async function placeDialog() {
  if (!App.cur) return openDialog();
  const files = await api.openDialog({ title: 'Umieść obraz', multi: true, filters: [{ name: 'Obrazy', extensions: IMAGE_EXTS }] });
  for (const f of files) await placeBytes(f.data, f.name, files.length > 1);
}
/* Umieszczony plik staje się obiektem inteligentnym, dopasowanym do kadru */
async function placeBytes(data, name, noXform) {
  try {
    const c = await decodeImage(data, extOf(name)), d = App.cur, k = Math.min(1, d.width / c.width, d.height / c.height);
    docAction('Umieszczenie pliku', dd => {
      const L = createLayer(dd.width, dd.height, stripExt(name));
      L.smart = { src: c, m: mat3mul(T3(Math.round((dd.width - c.width * k) / 2), Math.round((dd.height - c.height * k) / 2)), S3(k, k)) };
      rebuildLayer(L, dd.width, dd.height); insertLayer(dd, L, dd.activeId);
    });
    if (!noXform) TRANSFORM.start();
  } catch (e) { console.error(e); toast(e.message, 'error'); }
}
async function stackFiles() { // Plik > Skrypty > Wczytaj pliki do stosu
  const files = await api.openDialog({ title: 'Wczytaj pliki do stosu', multi: true, filters: [{ name: 'Obrazy', extensions: IMAGE_EXTS }] }); if (!files.length) return;
  busy(true, 'Wczytywanie…'); try { const cs = []; for (const f of files) cs.push([stripExt(f.name), await decodeImage(f.data, extOf(f.name))]); const W = Math.max(...cs.map(c => c[1].width)), H = Math.max(...cs.map(c => c[1].height)), d = createDoc(W, H, 'Stos'); cs.forEach(([n, c]) => { const L = createLayer(W, H, n); L.canvas.getContext('2d').drawImage(c, 0, 0); d.layers.push(L); }); d.activeId = d.layers[d.layers.length - 1].id; d.selIds = [d.activeId]; addDoc(d); } catch (e) { toast(e.message, 'error'); } finally { busy(false); }
}
function placeCanvasAsLayer(img, name, x, y, into) {
  const d = App.cur;
  if (x == null) { const b = d.selBounds || { x: 0, y: 0, w: d.width, h: d.height }; x = Math.round(b.x + (b.w - img.width) / 2); y = Math.round(b.y + (b.h - img.height) / 2); }
  docAction(into ? 'Wklejenie do środka' : 'Wklejenie', dd => {
    const L = createLayer(dd.width, dd.height, name || nextLayerName(dd));
    setContent(L, dd.width, dd.height, img, x, y);
    if (into && dd.sel) { L.mask = maskFromAlpha(dd.sel, dd.width, dd.height); L.maskLink = false; }
    insertLayer(dd, L, dd.activeId); applySelection(dd, null);
  });
}

/* ---- Projekt .icut ---- wersja 2: "ICUT" u32 wersja, u32 długość JSON, JSON, bloki PNG */
const LAYER_KEYS = ['name', 'visible', 'opacity', 'fill', 'blend', 'locked', 'lockA', 'lockP', 'lockM', 'clip', 'link', 'color', 'maskOn', 'maskLink', 'fx', 'text', 'shape', 'fillc', 'adj', 'group', 'open'];
async function projectBytes(d) {
  const blobs = [], seen = new Map(); let off = 0;
  const put = async c => { if (!c) return null; if (seen.has(c)) return seen.get(c); const b = await canvasToBytes(c, 'image/png'), r = [off, b.length]; blobs.push(b); off += b.length; seen.set(c, r); return r; };
  const layers = [], pats = {}, usePat = i => { const p = PATTERNS[i]; if (p && p.user) pats[i] = { name: p.name, d: p.user }; };
  for (const L of d.layers) {
    const o = {}; LAYER_KEYS.forEach(k => { if (L[k] != null && L[k] !== '') o[k] = L[k]; });
    o.parent = L.parent != null ? layerIndex(d, L.parent) : null; if (!L.group && !L.adj) o.c = await put(L.canvas); o.mask = await put(L.mask); if (L.ext) o.ext = { c: await put(L.ext.c), x: L.ext.x, y: L.ext.y }; if (L.smart) o.smart = { src: await put(L.smart.src), m: L.smart.m };
    if (L.fillc && L.fillc.type === 'pattern') usePat(L.fillc.pattern); if (L.fx && L.fx.patternOverlay) usePat(L.fx.patternOverlay.pattern); layers.push(o);
  }
  const f = flatten(d), s = Math.min(1, 256 / Math.max(d.width, d.height)), t = newCanvas(d.width * s, d.height * s); t.getContext('2d').drawImage(f, 0, 0, t.width, t.height);
  const channels = []; for (const c of d.channels) channels.push({ name: c.name, c: await put(c.c) });
  const json = new TextEncoder().encode(JSON.stringify({ format: 'ImageCut', version: 2, width: d.width, height: d.height, dpi: d.dpi, active: layerIndex(d, d.activeId), layerCounter: d.layerCounter, thumbnail: await put(t), sel: await put(d.sel), guides: d.guides, channels, paths: d.paths, work: d.work, patterns: pats, layers }));
  const out = new Uint8Array(12 + json.length + off), dv = new DataView(out.buffer); out.set([73, 67, 85, 84]); dv.setUint32(4, 2); dv.setUint32(8, json.length); out.set(json, 12); let p = 12 + json.length; blobs.forEach(b => { out.set(b, p); p += b.length; }); return out;
}
async function saveProject(d = App.cur, saveAs = false) {
  if (!d) return false;
  commitTool();
  if (d.smartOf && !saveAs) return LayerOps.updateSmart(d);
  let path = d.path && /\.icut$/i.test(d.path) && !saveAs ? d.path : null;
  if (!path) {
    const base = stripExt(d.name || 'projekt');
    path = await api.saveDialog({ title: 'Zapisz projekt', defaultPath: (d.path ? dirname(d.path) + '\\' : '') + base + '.icut', filters: [{ name: 'Projekt ImageCut', extensions: ['icut'] }, { name: 'Photoshop (PSD)', extensions: ['psd'] }] });
    if (!path) return false;
  }
  busy(true, 'Zapisywanie…');
  try {
    await nextFrame();
    const psd = /\.psd$/i.test(path), b = psd ? encodePSD(d) : await projectBytes(d);
    await api.writeFile(path, b);
    if (psd && (b.lost.adj || b.lost.vec)) toast('W PSD uproszczono: ' + [b.lost.vec ? `zrasteryzowane warstwy (${b.lost.vec})` : '', b.lost.adj ? `pominięte warstwy dopasowania (${b.lost.adj})` : ''].filter(Boolean).join(', ') + '. Pełną wersję zapisz jako .icut.', 'warn', 7000);
    else { d.path = path; d.name = basename(path); d.savedId = currentStateId(d); api.recoveryClear(d.recId); }
    addRecent(path);
    refreshUI();
    toast('Zapisano: ' + basename(path), 'ok');
    return true;
  } catch (e) {
    console.error(e);
    toast('Błąd zapisu: ' + e.message, 'error', 5000);
    return false;
  } finally { busy(false); }
}
function loadImageFromDataURL(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Uszkodzona warstwa w projekcie')); i.src = url; });
}
async function loadProject(data, name, path) {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  let obj, base = 0;
  try {
    if (u8[0] === 73 && u8[1] === 67 && u8[2] === 85 && u8[3] === 84) { const dv = new DataView(u8.buffer, u8.byteOffset), n = dv.getUint32(8); if (dv.getUint32(4) > 2) throw new Error('nowsza wersja'); obj = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + n))); base = 12 + n; } else obj = JSON.parse(new TextDecoder().decode(u8));
  } catch (e) { throw new Error(e.message === 'nowsza wersja' ? 'Projekt zapisano w nowszej wersji programu' : 'Plik projektu jest uszkodzony'); }
  if (!obj || obj.format !== 'ImageCut' || !Array.isArray(obj.layers)) throw new Error('To nie jest plik projektu ImageCut');
  const W = obj.width, H = obj.height, d = createDoc(W, H, name);
  if (obj.version >= 2) {
    const memo = new Map(), get = async r => { if (!r) return null; if (!memo.has(r[0])) memo.set(r[0], await decodeImage(u8.slice(base + r[0], base + r[0] + r[1]), 'png')); return memo.get(r[0]); };
    const pm = {}; for (const i in obj.patterns || {}) { const p = obj.patterns[i]; let k = PATTERNS.findIndex(x => x.user === p.d); if (k < 0) { const im = await loadImageFromDataURL(p.d), c = newCanvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); PATTERNS.push({ name: p.name, c, user: p.d }); k = PATTERNS.length - 1; } pm[i] = k; }
    const links = new Map();
    for (const l of obj.layers) {
      const small = l.group || l.adj, L = createLayer(small ? 1 : W, small ? 1 : H, l.name); LAYER_KEYS.forEach(k => { if (l[k] !== undefined) L[k] = l[k]; });
      if (l.link) { if (!links.has(l.link)) links.set(l.link, uid()); L.link = links.get(l.link); }
      if (L.fillc && L.fillc.type === 'pattern' && pm[L.fillc.pattern] != null) L.fillc.pattern = pm[L.fillc.pattern]; if (L.fx && L.fx.patternOverlay && pm[L.fx.patternOverlay.pattern] != null) L.fx.patternOverlay.pattern = pm[L.fx.patternOverlay.pattern];
      if (l.c) L.canvas = await get(l.c); L.mask = await get(l.mask); if (l.ext) L.ext = { c: await get(l.ext.c), x: l.ext.x, y: l.ext.y }; if (l.smart) L.smart = { src: await get(l.smart.src), m: l.smart.m }; d.layers.push(L);
    }
    obj.layers.forEach((l, i) => { d.layers[i].parent = l.parent != null && d.layers[l.parent] ? d.layers[l.parent].id : null; });
    d.dpi = obj.dpi || 72; d.guides = obj.guides || d.guides; d.paths = obj.paths || []; d.work = obj.work || null; for (const c of obj.channels || []) d.channels.push({ name: c.name, c: await get(c.c) }); if (obj.sel) applySelection(d, await get(obj.sel));
  } else for (const l of obj.layers) {
    const L = createLayer(W, H, l.name);
    Object.assign(L, { visible: l.visible !== false, opacity: l.opacity != null ? l.opacity : 1, blend: l.blend || 'source-over', locked: !!l.locked });
    if (l.png) { const img = await loadImageFromDataURL('data:image/png;base64,' + l.png); L.canvas.getContext('2d').drawImage(img, 0, 0); }
    if (l.text && l.text.text) { // starszy zapis tekstu → edytowalna warstwa tekstowa
      const t = l.text, s = t.size || 48; L.text = Object.assign({}, TEXT_DEF, { text: t.text, family: t.family || t.font || 'Segoe UI', size: s, weight: t.bold ? 700 : 400, italic: !!t.italic, align: t.align || 'left', color: t.color || '#000000', m: T3(t.x || 0, (t.y || 0) + 0.93 * s) });
      L.text.leading = Math.round(s * 1.25 * 100) / 100; const fx = {}; if (t.outline) fx.stroke = Object.assign({}, FX_DEFAULTS.stroke, { on: true, size: t.outline, color: t.outlineColor || '#000000' }); if (t.shadow) fx.dropShadow = Object.assign({}, FX_DEFAULTS.dropShadow, { on: true }); if (Object.keys(fx).length) L.fx = fx; rebuildLayer(L, W, H);
    }
    d.layers.push(L);
  }
  if (!d.layers.length) d.layers.push(createLayer(W, H, 'Tło'));
  d.activeId = (d.layers[obj.active] || d.layers[d.layers.length - 1]).id; d.selIds = [d.activeId];
  d.layerCounter = obj.layerCounter || d.layers.length;
  d.path = path;
  d.baseName = 'Otwarcie projektu';
  return d;
}
/* Autozapis kopii do odzyskania po awarii */
async function autosaveTick() {
  if (Modal.open || App.pointerDown || TXT.st || TRANSFORM.st) return;
  for (const d of App.docs.slice()) { if (d.smartOf || !isDirty(d) || d.recState === currentStateId(d)) continue; d.recId = d.recId || Date.now().toString(36) + d.id; const id = currentStateId(d); try { await api.recoveryWrite(d.recId, stripExt(d.name), await projectBytes(d)); d.recState = id; } catch (e) { console.warn(e); } }
}
async function offerRecovery() {
  const l = await api.recoveryList(); if (!l.length) return;
  const ok = await confirmDialog(`Program nie został poprzednio zamknięty prawidłowo. Odzyskać ${l.length === 1 ? 'dokument „' + l[0].name + '”' : 'dokumenty (' + l.length + ')'}?`, { title: 'Odzyskiwanie', ok: 'Odzyskaj', cancel: 'Odrzuć' });
  for (const r of l) { if (ok) try { const d = await loadProject(r.data, r.name + ' (odzyskany)', null); d.savedId = -1; addDoc(d); } catch (e) { toast(e.message, 'error'); } await api.recoveryClear(r.id); }
}
async function revertDoc() { const d = App.cur; if (!d || !d.path) { toast('Dokument nie był jeszcze zapisany', 'warn'); return; } if (isDirty(d) && !(await confirmDialog('Przywrócić wersję z dysku? Tę operację można cofnąć.', { title: 'Przywróć' }))) return; try { const f = await api.readFile(d.path), e = extOf(f.name), n = e === 'icut' ? await loadProject(f.data, f.name, d.path) : e === 'psd' ? await loadPSD(f.data, f.name) : (() => null)(); let s = n; if (!s) { const c = await decodeImage(f.data, e); s = createDoc(c.width, c.height, d.name); const L = createLayer(c.width, c.height, 'Tło'); L.canvas = c; s.layers = [L]; s.activeId = L.id; s.selIds = [L.id]; } const before = snap(d); restore(d, snap(s)); pushState(d, 'Przywrócenie', before); d.savedId = currentStateId(d); refreshUI(); fitView(); } catch (e) { toast(e.message, 'error'); } }

/* ---- Eksport ---- */
function encodeBMP(img) {
  const W = img.width, H = img.height, s = img.data;
  const row = Math.floor((24 * W + 31) / 32) * 4, size = 54 + row * H;
  const buf = new ArrayBuffer(size), dv = new DataView(buf), u8 = new Uint8Array(buf);
  u8[0] = 0x42; u8[1] = 0x4d;
  dv.setUint32(2, size, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true);
  dv.setInt32(18, W, true); dv.setInt32(22, H, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true);
  dv.setUint32(34, row * H, true); dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true);
  for (let y = 0; y < H; y++) {
    let o = 54 + (H - 1 - y) * row;
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; u8[o++] = s[i + 2]; u8[o++] = s[i + 1]; u8[o++] = s[i]; }
  }
  return u8;
}
function encodeTIFF(img) {
  const W = img.width, H = img.height, n = 14;
  const ifdSize = 2 + n * 12 + 4, bpsOff = 8 + ifdSize, xOff = bpsOff + 8, yOff = xOff + 8, dataOff = yOff + 8;
  const total = dataOff + W * H * 4;
  const buf = new ArrayBuffer(total), dv = new DataView(buf), u8 = new Uint8Array(buf);
  u8[0] = 0x49; u8[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, 8, true);
  dv.setUint16(8, n, true);
  let e = 10;
  const tag = (t, type, count, val) => {
    dv.setUint16(e, t, true); dv.setUint16(e + 2, type, true); dv.setUint32(e + 4, count, true);
    if (type === 3 && count === 1) dv.setUint16(e + 8, val, true); else dv.setUint32(e + 8, val, true);
    e += 12;
  };
  tag(256, 4, 1, W); tag(257, 4, 1, H); tag(258, 3, 4, bpsOff); tag(259, 3, 1, 1); tag(262, 3, 1, 2);
  tag(273, 4, 1, dataOff); tag(277, 3, 1, 4); tag(278, 4, 1, H); tag(279, 4, 1, W * H * 4);
  tag(282, 5, 1, xOff); tag(283, 5, 1, yOff); tag(284, 3, 1, 1); tag(296, 3, 1, 2); tag(338, 3, 1, 2);
  dv.setUint32(e, 0, true);
  for (let i = 0; i < 4; i++) dv.setUint16(bpsOff + i * 2, 8, true);
  dv.setUint32(xOff, 72, true); dv.setUint32(xOff + 4, 1, true); dv.setUint32(yOff, 72, true); dv.setUint32(yOff + 4, 1, true);
  u8.set(img.data, dataOff);
  return u8;
}
async function encodeICO(canvas) {
  const sizes = [256, 128, 64, 48, 32, 16];
  const pngs = [];
  for (const s of sizes) {
    const c = newCanvas(s, s), g = c.getContext('2d');
    const k = Math.min(s / canvas.width, s / canvas.height);
    const w = canvas.width * k, hh = canvas.height * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, (s - w) / 2, (s - hh) / 2, w, hh);
    pngs.push(await canvasToBytes(c, 'image/png'));
  }
  const head = 6 + 16 * sizes.length;
  const total = head + pngs.reduce((a, p) => a + p.length, 0);
  const u8 = new Uint8Array(total), dv = new DataView(u8.buffer);
  dv.setUint16(2, 1, true); dv.setUint16(4, sizes.length, true);
  let off = head;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    u8[e] = s >= 256 ? 0 : s; u8[e + 1] = s >= 256 ? 0 : s;
    dv.setUint16(e + 4, 1, true); dv.setUint16(e + 6, 32, true);
    dv.setUint32(e + 8, pngs[i].length, true); dv.setUint32(e + 12, off, true);
    u8.set(pngs[i], off); off += pngs[i].length;
  });
  return u8;
}
const EXPORT_FORMATS = {
  psd: { label: 'PSD (Photoshop, z warstwami)', ext: 'psd', alpha: true, layers: true },
  png: { label: 'PNG (bezstratny, przezroczystość)', ext: 'png', alpha: true },
  jpg: { label: 'JPG (stratny, mały rozmiar)', ext: 'jpg', alpha: false, quality: true },
  webp: { label: 'WEBP (nowoczesny, przezroczystość)', ext: 'webp', alpha: true, quality: true },
  bmp: { label: 'BMP (bitmapa 24-bit)', ext: 'bmp', alpha: false },
  tiff: { label: 'TIFF (bezstratny, przezroczystość)', ext: 'tif', alpha: true },
  ico: { label: 'ICO (ikona Windows, do 256 px)', ext: 'ico', alpha: true },
};
async function encodeExport(canvas, fmt, quality, bgColor) {
  const F = EXPORT_FORMATS[fmt];
  if (fmt === 'psd') { const b = encodePSD(App.cur); return b; }
  let c = canvas;
  if (!F.alpha) {
    c = newCanvas(canvas.width, canvas.height);
    const g = c.getContext('2d'); g.fillStyle = bgColor || '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, 0);
  }
  switch (fmt) {
    case 'png': return canvasToBytes(c, 'image/png');
    case 'jpg': return canvasToBytes(c, 'image/jpeg', quality / 100);
    case 'webp': return canvasToBytes(c, 'image/webp', quality / 100);
    case 'bmp': return encodeBMP(getData(c));
    case 'tiff': return encodeTIFF(getData(c));
    case 'ico': return encodeICO(c);
  }
}
function exportDialog(quickFmt) {
  const d = App.cur;
  if (!d) return;
  commitTool();
  const last = JSON.parse(localStorage.getItem('imagecut.export') || '{}');
  const st = Object.assign({ fmt: 'png', quality: App.settings.jpgQuality, scale: 100, bg: '#ffffff', onlySel: false }, last);
  if (quickFmt) st.fmt = quickFmt;
  const fmt = h('select', null, Object.entries(EXPORT_FORMATS).map(([k, f]) => h('option', { value: k }, f.label)));
  fmt.value = st.fmt;
  const q = slider({ label: 'Jakość', min: 1, max: 100, value: st.quality, unit: '%', onInput: v => { st.quality = v; est(); } });
  const sc = slider({ label: 'Skala', min: 1, max: 400, value: st.scale, unit: '%', onInput: v => { st.scale = v; dims(); est(); } });
  const bg = h('input', { type: 'color', value: st.bg, oninput: e => { st.bg = e.target.value; est(); } });
  const onlySel = h('input', { type: 'checkbox', checked: st.onlySel && !!d.selBounds, disabled: !d.selBounds, onchange: e => { st.onlySel = e.target.checked; dims(); est(); } });
  const info = h('div', { class: 'muted small' });
  const sizeInfo = h('div', { class: 'muted small' });
  const bgRow = field('Kolor tła (dla formatów bez przezroczystości)', bg);
  const srcCanvas = () => {
    let c = flatten(d);
    if (st.onlySel && d.selBounds) {
      const b = d.selBounds, m = maskedCopy(c, d), t = newCanvas(b.w, b.h);
      t.getContext('2d').drawImage(m, -b.x, -b.y); c = t;
    }
    const k = st.scale / 100;
    if (k !== 1) { const t = newCanvas(c.width * k, c.height * k), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); c = t; }
    return c;
  };
  const dims = () => {
    const b = st.onlySel && d.selBounds ? d.selBounds : { w: d.width, h: d.height };
    info.textContent = `Wymiary wyjściowe: ${Math.max(1, Math.round(b.w * st.scale / 100))} × ${Math.max(1, Math.round(b.h * st.scale / 100))} px`;
  };
  const est = debounce(async () => {
    try {
      if (st.fmt === 'psd') { const n = App.cur.layers.filter(l => l.adj && !['invert', 'posterize', 'threshold'].includes(l.adj.type)).length; sizeInfo.textContent = 'Zapisuje warstwy, grupy, maski, tryby mieszania i krycie. Tekst, kształty i style zostaną zrasteryzowane.' + (n ? ` Warstwy dopasowania (${n}) zostaną pominięte – pełna wersja zostaje w projekcie .icut.` : ''); return; }
      const c = srcCanvas();
      if (c.width * c.height > 40e6) { sizeInfo.textContent = ''; return; }
      const bytes = await encodeExport(c, st.fmt, st.quality, st.bg);
      sizeInfo.textContent = 'Szacowany rozmiar pliku: ' + fmtBytes(bytes.length);
    } catch { sizeInfo.textContent = ''; }
  }, 350);
  const upd = () => {
    st.fmt = fmt.value;
    const F = EXPORT_FORMATS[st.fmt];
    q.style.display = F.quality ? '' : 'none'; sc.style.display = F.layers ? 'none' : '';
    bgRow.style.display = F.alpha ? 'none' : '';
    est();
  };
  fmt.addEventListener('change', upd);
  upd(); dims();
  openModal({
    title: 'Eksportuj obraz', width: 460,
    content: h('div', { class: 'form' }, field('Format', fmt), q, sc, bgRow,
      h('label', { class: 'opt-check' }, onlySel, 'Eksportuj tylko zaznaczony obszar'), info, sizeInfo),
    buttons: [{ label: 'Anuluj' }, {
      label: 'Eksportuj…', primary: true, action: async () => {
        localStorage.setItem('imagecut.export', JSON.stringify(st));
        const F = EXPORT_FORMATS[st.fmt];
        const base = stripExt(d.name || 'obraz');
        const defaultPath = (d.path ? dirname(d.path) + '\\' : '') + base + '.' + F.ext;
        const path = await api.saveDialog({ title: 'Eksportuj jako ' + st.fmt.toUpperCase(), defaultPath, filters: [{ name: st.fmt.toUpperCase(), extensions: F.ext === 'jpg' ? ['jpg', 'jpeg'] : F.ext === 'tif' ? ['tif', 'tiff'] : [F.ext] }] });
        if (!path) return false;
        busy(true, 'Eksportowanie…');
        try {
          const bytes = await encodeExport(st.fmt === 'psd' ? null : srcCanvas(), st.fmt, st.quality, st.bg);
          await api.writeFile(path, bytes);
          toastWithAction('Wyeksportowano: ' + basename(path), 'Pokaż w folderze', () => api.showInFolder(path));
        } catch (e) {
          toast('Błąd eksportu: ' + e.message, 'error', 5000);
          return false;
        } finally { busy(false); }
      },
    }],
  });
}
function fmtBytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
function toastWithAction(msg, label, fn) {
  const t = h('div', { class: 'toast ok' }, msg, h('button', { class: 'link', onclick: () => { fn(); t.remove(); } }, label));
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 5000);
  setTimeout(() => t.remove(), 5400);
}

/* ---- Schowek ---- */
async function copySelection(merged, cut) {
  const d = App.cur; if (!d) return;
  if (cut && !merged && !editTarget()) return;
  const L = activeLayer(d), T = editTarget(true), blk = L.group || L.adj;
  const src = merged ? flatten(d) : T && T.kind === 'mask' ? T.canvas : blk ? renderLayers(d, blockOf(d, L)) : L.canvas;
  const b = d.selBounds || { x: 0, y: 0, w: d.width, h: d.height }, m = maskedCopy(src, d), r = d.sel ? b : contentBounds(m);
  if (!r || !contentBounds(m)) { toast('Zaznaczony obszar jest pusty', 'warn'); return; }
  const c = newCanvas(r.w, r.h); c.getContext('2d').drawImage(m, -r.x, -r.y);
  App.clip = { canvas: c, x: r.x, y: r.y, w: r.w, h: r.h, layers: !merged && !d.sel && !cut ? { W: d.width, H: d.height, list: topSelected(d).flatMap(l => blockOf(d, l)).map(l => Object.assign({}, l)) } : null };
  try { await api.clipboardWriteImage(await canvasToBytes(c, 'image/png')); } catch { /* ignore */ }
  if (cut && !merged) pixelAction('Wycięcie', L, (g, cc) => { if (T.kind !== 'layer') { g.fillStyle = App.bg; g.fillRect(b.x, b.y, b.w, b.h); return; } if (d.sel) { g.globalCompositeOperation = 'destination-out'; g.drawImage(d.sel, 0, 0); } else g.clearRect(0, 0, cc.width, cc.height); });
}
async function readClipboardCanvas() {
  const png = await api.clipboardReadImage();
  if (!png) return App.clip ? App.clip.canvas : null;
  return decodeImage(png, 'png');
}
async function paste(inPlace, into) {
  const c = await readClipboardCanvas(), d = App.cur;
  if (!c) { toast('Schowek nie zawiera obrazu', 'warn'); return; }
  if (!d) { newFromCanvas(c, 'Ze schowka'); return; }
  const cl = App.clip, own = cl && cl.w === c.width && cl.h === c.height;
  if (own && cl.layers && !into) {
    docAction('Wklejenie warstwy', dd => {
      const map = new Map(), out = cl.layers.list.map(l => { const L = Object.assign({}, l, { id: uid(), link: null }); map.set(l.id, L.id); return L; });
      out.forEach(L => { L.parent = map.has(L.parent) ? map.get(L.parent) : null; if (cl.layers.W !== dd.width || cl.layers.H !== dd.height) { const src = { width: cl.layers.W, height: cl.layers.H }; xformLayer(L, src, inPlace ? ID3 : T3(Math.round((dd.width - src.width) / 2), Math.round((dd.height - src.height) / 2)), dd.width, dd.height, { mask: 'all' }); } });
      const top = out.filter(l => l.parent == null), tr = treeOf(dd); let A = activeLayer(dd); const a = tr.get(A.parent); a.splice(a.indexOf(A) + 1, 0, ...top); top.forEach(l => { l.parent = A.parent; }); out.forEach(l => { if (!top.includes(l)) { if (!tr.has(l.parent)) tr.set(l.parent, []); tr.get(l.parent).push(l); } }); applyTree(dd, tr); dd.selIds = top.map(l => l.id); dd.activeId = dd.selIds[dd.selIds.length - 1]; dd.editMask = false; applySelection(dd, null);
    }); return;
  }
  if (own && (inPlace || !d.sel && cl.x + cl.w <= d.width && cl.y + cl.h <= d.height)) placeCanvasAsLayer(cl.canvas, null, cl.x, cl.y, into); else placeCanvasAsLayer(c, null, null, null, into);
}
async function newFromClipboard() {
  const c = await readClipboardCanvas();
  if (!c) { toast('Schowek nie zawiera obrazu', 'warn'); return; }
  newFromCanvas(c, 'Ze schowka');
}
function newFromCanvas(c, name) {
  const d = createDoc(c.width, c.height, name), L = createLayer(c.width, c.height, 'Tło'); L.canvas = cloneCanvas(c);
  d.layers.push(L); d.activeId = L.id; d.selIds = [L.id];
  addDoc(d);
}

/* ---- Ostatnie pliki ---- */
function addRecent(p) {
  const r = App.settings.recent.filter(x => x !== p);
  r.unshift(p);
  App.settings.recent = r.slice(0, 12);
  saveSettings();
  updateWelcome();
}
function removeRecent(p) { App.settings.recent = App.settings.recent.filter(x => x !== p); saveSettings(); updateWelcome(); }
