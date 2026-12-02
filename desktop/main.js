const { app, BrowserWindow, ipcMain, Menu, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let BASE = null;
function baseDir() {
  if (BASE) return BASE;
  try { if (process.platform === 'win32' && fs.existsSync('D:\\')) { fs.mkdirSync('D:\\Marsad-HQ\\memory', { recursive: true }); return (BASE = 'D:\\Marsad-HQ'); } } catch (e) {}
  const p = path.join(app.getPath('documents'), 'Marsad-HQ'); fs.mkdirSync(path.join(p, 'memory'), { recursive: true }); return (BASE = p);
}
const safe = rel => path.join(baseDir(), String(rel).replace(/\.\./g, '').replace(/^[\\/]+/, ''));
// only these hosts may be reached (live prices, news, AI, sync)
const ALLOWED = ['data-api.binance.vision', 'api.binance.com', 'www.federalreserve.gov', 'www.ecb.europa.eu', 'news.google.com', 'api.anthropic.com', 'api.github.com', 'gist.githubusercontent.com'];

ipcMain.handle('mhq:dir', () => baseDir());
ipcMain.handle('mhq:save', (e, rel, content) => { const f = safe(rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content, 'utf8'); return f; });
ipcMain.handle('mhq:load', (e, rel) => { try { return fs.readFileSync(safe(rel), 'utf8'); } catch (err) { return null; } });
ipcMain.handle('mhq:fetch', async (e, url, opts) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) return { ok: false, status: 403, text: '' };
    const r = await fetch(url, { method: opts.method || 'GET', headers: Object.assign({ 'User-Agent': 'MarsadHQ/4.1' }, opts.headers || {}), body: opts.body });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } catch (err) { return { ok: false, status: 0, text: '' }; }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 880, backgroundColor: '#05080f', title: 'مقر مرصد', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith('app://')) ev.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  win.loadURL('app://hq/index.html');
}
app.whenReady().then(() => {
  protocol.handle('app', req => { const p = new URL(req.url).pathname.replace(/^\/+/, '') || 'index.html'; return net.fetch(pathToFileURL(path.join(__dirname, 'app', p.replace(/\.\./g, ''))).toString()); });
  createWindow();
});
app.on('window-all-closed', () => app.quit());
