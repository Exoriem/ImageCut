'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeImage, Menu, ClipboardItem } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const EXTS = ['icut', 'png', 'jpg', 'jpeg', 'jfif', 'gif', 'bmp', 'webp', 'ico', 'svg', 'avif', 'tif', 'tiff', 'psd'];
const OPENABLE = new RegExp(`\\.(${EXTS.join('|')})$`, 'i');
let win = null;
let allowClose = false;
let pendingFiles = [];
let pageReady = false; // okno odebrało pliki startowe i samo przyjmuje następne

function filesFromArgs(args) {
  return args
    .filter(a => { try { return OPENABLE.test(a) && fs.statSync(a).isFile(); } catch { return false; } })
    .map(a => path.resolve(a));
}

// wspólna pamięć dla wątków liczących filtry
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  pendingFiles = filesFromArgs(process.argv.slice(1));
  app.on('second-instance', (_e, argv) => {
    const files = filesFromArgs(argv.slice(1));
    // kilka plików zaznaczonych w Eksploratorze to kilka uruchomień naraz: te sprzed startu okna czekają w kolejce
    if (pageReady) files.forEach(f => win.webContents.send('app:open-path', f)); else pendingFiles.push(...files);
    if (win && win.isVisible()) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#161616', title: 'ImageCut',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false,
    },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  win.on('close', e => {
    if (!allowClose && !win.webContents.isCrashed()) {
      e.preventDefault();
      win.webContents.send('app:close-request');
    }
  });
  win.on('unresponsive', () => { allowClose = true; });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12' && input.control && input.shift) win.webContents.toggleDevTools();
  });
}

async function readEntry(p) {
  const data = await fs.promises.readFile(p);
  return { path: p, name: path.basename(p), data };
}

ipcMain.handle('dlg:open', async (_e, opts = {}) => {
  const r = await dialog.showOpenDialog(win, {
    title: opts.title || 'Otwórz',
    defaultPath: opts.folder === 'pictures' ? app.getPath('pictures') : undefined,
    properties: ['openFile', ...(opts.multi ? ['multiSelections'] : [])],
    filters: opts.filters,
  });
  if (r.canceled) return [];
  return Promise.all(r.filePaths.map(readEntry));
});

ipcMain.handle('fs:read', (_e, p) => readEntry(p));

ipcMain.handle('dlg:save', async (_e, opts = {}) => {
  const r = await dialog.showSaveDialog(win, {
    title: opts.title || 'Zapisz',
    defaultPath: opts.defaultPath,
    filters: opts.filters,
  });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('fs:write', async (_e, p, data) => {
  const tmp = p + '.tmp-' + process.pid;
  await fs.promises.writeFile(tmp, Buffer.from(data));
  await fs.promises.rename(tmp, p);
  return true;
});

ipcMain.handle('shell:open', (_e, url) => {
  if (typeof url === 'string' && /^https:\/\//i.test(url)) shell.openExternal(url);
});
ipcMain.handle('shell:show', (_e, p) => { if (p) shell.showItemInFolder(p); });

ipcMain.handle('clip:read', async () => {
  if (typeof clipboard.readImage === 'function') {
    const img = clipboard.readImage();
    return img.isEmpty() ? null : img.toPNG();
  }
  const items = await clipboard.read();
  for (const it of items) {
    const type = it.types.find(t => t === 'image/png') || it.types.find(t => t.startsWith('image/'));
    if (!type) continue;
    const blob = await it.getType(type);
    const buf = Buffer.from(await blob.arrayBuffer());
    if (type === 'image/png') return buf;
    const img = nativeImage.createFromBuffer(buf);
    if (!img.isEmpty()) return img.toPNG();
  }
  return null;
});
ipcMain.handle('clip:write', async (_e, png) => {
  const buf = Buffer.from(png);
  if (typeof clipboard.writeImage === 'function') { clipboard.writeImage(nativeImage.createFromBuffer(buf)); return true; }
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([buf], { type: 'image/png' }) })]);
  return true;
});

/* Kopie do odzyskania po awarii */
const recDir = () => path.join(app.getPath('userData'), 'recovery');
const recFile = id => path.join(recDir(), String(id).replace(/[^a-z0-9]/gi, '') + '.icut');
ipcMain.handle('rec:write', async (_e, id, name, data) => { await fs.promises.mkdir(recDir(), { recursive: true }); await fs.promises.writeFile(recFile(id), Buffer.from(data)); await fs.promises.writeFile(recFile(id) + '.name', String(name)); });
ipcMain.handle('rec:clear', async (_e, id) => { if (!id) return; await fs.promises.rm(recFile(id), { force: true }); await fs.promises.rm(recFile(id) + '.name', { force: true }); });
ipcMain.handle('rec:list', async () => { try { const f = (await fs.promises.readdir(recDir())).filter(x => x.endsWith('.icut')); return await Promise.all(f.map(async x => ({ id: x.slice(0, -5), name: await fs.promises.readFile(path.join(recDir(), x + '.name'), 'utf8').catch(() => 'Dokument'), data: await fs.promises.readFile(path.join(recDir(), x)) }))); } catch { return []; } });
ipcMain.on('win:fullscreen', (_e, on) => { if (win) win.setFullScreen(!!on); });

/* „Otwórz w ImageCut” pod prawym przyciskiem myszy w Eksploratorze: tylko konto użytkownika, bez uprawnień administratora, odwracalne */
const menuKey = ext => `HKEY_CURRENT_USER\\Software\\Classes\\SystemFileAssociations\\.${ext}\\shell\\ImageCut`;
const reg = (...args) => new Promise(res => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), args, { windowsHide: true }, err => res(!err)));
const menuOn = () => reg('query', menuKey('png'));
async function setMenu(on, label) {
  const q = s => '"' + String(s).replace(/[\\"]/g, '\\$&') + '"', exe = process.execPath;
  const command = [exe, ...(app.isPackaged ? [] : [app.getAppPath()]), '%1'].map(x => `"${x}"`).join(' ');
  const rows = EXTS.flatMap(e => on ? [`[${menuKey(e)}]`, '@=' + q(label), '"Icon"=' + q(exe), `[${menuKey(e)}\\command]`, '@=' + q(command)] : [`[-${menuKey(e)}]`]);
  const file = path.join(app.getPath('temp'), `imagecut-menu-${process.pid}.reg`);
  await fs.promises.writeFile(file, '\ufeff' + ['Windows Registry Editor Version 5.00', '', ...rows, ''].join('\r\n'), 'utf16le');
  try { await reg('import', file); } finally { await fs.promises.rm(file, { force: true }); }
}
ipcMain.handle('menu:get', menuOn);
ipcMain.handle('menu:set', async (_e, on, label) => { await setMenu(!!on, label); return menuOn(); });
// po przeniesieniu programu do innego folderu wpis wskazywałby stare miejsce
ipcMain.handle('menu:refresh', async (_e, label) => { if (await menuOn() && !(await reg('query', menuKey('png') + '\\command', '/d', '/f', process.execPath))) await setMenu(true, label); });

ipcMain.handle('app:initial-files', () => { pageReady = true; const f = pendingFiles; pendingFiles = []; return f; });
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.on('win:title', (_e, t) => { if (win) win.setTitle(String(t)); });
ipcMain.on('app:close-confirmed', () => { allowClose = true; if (win) win.close(); });
