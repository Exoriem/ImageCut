'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeImage, Menu, ClipboardItem } = require('electron');
const path = require('path');
const fs = require('fs');

const OPENABLE = /\.(icut|png|jpe?g|jfif|gif|bmp|webp|ico|svg|avif|tiff?|psd)$/i;
let win = null;
let allowClose = false;
let pendingFiles = [];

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
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      files.forEach(f => win.webContents.send('app:open-path', f));
    }
  });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#1b1c1f', title: 'ImageCut',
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

ipcMain.handle('app:initial-files', () => { const f = pendingFiles; pendingFiles = []; return f; });
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.on('win:title', (_e, t) => { if (win) win.setTitle(String(t)); });
ipcMain.on('app:close-confirmed', () => { allowClose = true; if (win) win.close(); });
