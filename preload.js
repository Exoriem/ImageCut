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
  recoveryWrite: (id, name, data) => ipcRenderer.invoke('rec:write', id, name, data),
  recoveryClear: id => ipcRenderer.invoke('rec:clear', id),
  recoveryList: () => ipcRenderer.invoke('rec:list'),
  setFullScreen: on => ipcRenderer.send('win:fullscreen', on),
  explorerMenu: () => ipcRenderer.invoke('menu:get'),
  setExplorerMenu: (on, label) => ipcRenderer.invoke('menu:set', on, label),
  refreshExplorerMenu: label => ipcRenderer.invoke('menu:refresh', label),
  initialFiles: () => ipcRenderer.invoke('app:initial-files'),
  version: () => ipcRenderer.invoke('app:version'),
  setTitle: t => ipcRenderer.send('win:title', t),
  confirmClose: () => ipcRenderer.send('app:close-confirmed'),
  onCloseRequest: cb => ipcRenderer.on('app:close-request', () => cb()),
  onOpenPath: cb => ipcRenderer.on('app:open-path', (_e, p) => cb(p)),
  pathForFile: f => { try { return webUtils.getPathForFile(f) || null; } catch { return null; } },
});
