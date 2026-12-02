const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('marsadNative', {
  fetch: (url, opts) => ipcRenderer.invoke('mhq:fetch', url, opts || {}),
  save: (rel, content) => ipcRenderer.invoke('mhq:save', rel, content),
  load: (rel) => ipcRenderer.invoke('mhq:load', rel),
  dir: () => ipcRenderer.invoke('mhq:dir')
});
