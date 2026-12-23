'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openDialog: opts => ipcRenderer.invoke('dlg:open', opts),
  saveDialog: opts => ipcRenderer.invoke('dlg:save', opts),
  readFile: p => ipcRenderer.invoke('fs:read', p),
  writeFile: (p, data) => ipcRenderer.invoke('fs:write', p, data),
  openExternal: url => ipcRenderer.invoke('shell:open', url),
  showInFolder: p => ipcRenderer.invoke('shell:show', p),
  clipboardReadImage: () => ipcRenderer.invoke('clip:read'),
  clipboardWriteImage: png => ipcRenderer.invoke('clip:write', png),
  initialFiles: () => ipcRenderer.invoke('app:initial-files'),
  version: () => ipcRenderer.invoke('app:version'),
  setTitle: t => ipcRenderer.send('win:title', t),
  confirmClose: () => ipcRenderer.send('app:close-confirmed'),
  onCloseRequest: cb => ipcRenderer.on('app:close-request', () => cb()),
  onOpenPath: cb => ipcRenderer.on('app:open-path', (_e, p) => cb(p)),
  pathForFile: f => { try { return webUtils.getPathForFile(f) || null; } catch { return null; } },
});
