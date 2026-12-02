const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('marsadNative', {
  fetch: (url, opts) => ipcRenderer.invoke('mhq:fetch', url, opts || {}),
  save: (rel, content) => ipcRenderer.invoke('mhq:save', rel, content),
  load: (rel) => ipcRenderer.invoke('mhq:load', rel),
  dir: () => ipcRenderer.invoke('mhq:dir'),
  openDir: (rel) => ipcRenderer.invoke('mhq:openDir', rel),
  notify: (title, body) => ipcRenderer.invoke('mhq:notify', title, body),
  autostart: (on) => ipcRenderer.invoke('mhq:autostart', on),
  info: () => ipcRenderer.invoke('mhq:info')
});
