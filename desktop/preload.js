const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('marsadNative', {
  fetch: (url, opts) => ipcRenderer.invoke('mhq:fetch', url, opts || {}),
  alive: () => ipcRenderer.send('mhq:alive'),
  save: (rel, content) => ipcRenderer.invoke('mhq:save', rel, content),
  load: (rel) => ipcRenderer.invoke('mhq:load', rel),
  dir: () => ipcRenderer.invoke('mhq:dir'),
  openDir: (rel) => ipcRenderer.invoke('mhq:openDir', rel),
  notify: (title, body) => ipcRenderer.invoke('mhq:notify', title, body),
  autostart: (on) => ipcRenderer.invoke('mhq:autostart', on),
  info: () => ipcRenderer.invoke('mhq:info'),
  pro: ipcRenderer.sendSync('mhq:isPro'),
  procs: () => ipcRenderer.invoke('mhq:procs'),
  mt5: () => ipcRenderer.invoke('mhq:mt5'),
  mt5logs: () => ipcRenderer.invoke('mhq:mt5logs'),
  pickFile: () => ipcRenderer.invoke('mhq:pickFile'),
  tail: (f, bytes) => ipcRenderer.invoke('mhq:tail', f, bytes),
  sources: () => ipcRenderer.invoke('mhq:sources'),
  installBridge: () => ipcRenderer.invoke('mhq:installBridge'),
  checkUpdate: () => ipcRenderer.invoke('mhq:checkUpdate'),
  onUpdate: (cb) => ipcRenderer.on('mhq:updated', (e, b) => cb(b))
});
