const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hud', {
  onState: (cb) => ipcRenderer.on('hud:state', (e, s) => cb(s)),
  act: (a) => ipcRenderer.send('hud:act', String(a))
});
