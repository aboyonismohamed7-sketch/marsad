const { app, BrowserWindow, ipcMain, Menu, protocol, net, shell, Tray, nativeImage, Notification, powerSaveBlocker, globalShortcut } = require('electron');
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
const ALLOWED = ['data-api.binance.vision', 'api.binance.com', 'www.federalreserve.gov', 'www.ecb.europa.eu', 'news.google.com', 'api.anthropic.com', 'api.github.com', 'gist.githubusercontent.com', 'generativelanguage.googleapis.com'];

ipcMain.handle('mhq:dir', () => baseDir());
ipcMain.handle('mhq:save', (e, rel, content) => { const f = safe(rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content, 'utf8'); return f; });
ipcMain.handle('mhq:load', (e, rel) => { try { return fs.readFileSync(safe(rel), 'utf8'); } catch (err) { return null; } });
ipcMain.handle('mhq:fetch', async (e, url, opts) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) return { ok: false, status: 403, text: '' };
    const r = await fetch(url, { method: opts.method || 'GET', headers: Object.assign({ 'User-Agent': 'MarsadHQ/4.3' }, opts.headers || {}), body: opts.body });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } catch (err) { return { ok: false, status: 0, text: '' }; }
});

// ---- desktop extras: one copy only, keeps working in the tray, never sleeps, notifications, autostart ----
if (!app.requestSingleInstanceLock()) app.quit();
let WIN = null, TRAY = null, QUIT = false;
app.setAppUserModelId('com.marsad.hq');
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
ipcMain.handle('mhq:openDir', (e, rel) => shell.openPath(rel ? safe(rel) : baseDir()));
ipcMain.handle('mhq:notify', (e, title, body) => { try { if (Notification.isSupported()) { const n = new Notification({ title: String(title).slice(0, 80), body: String(body).slice(0, 200), icon: path.join(__dirname, 'build', 'icon.png') }); n.on('click', () => { if (WIN) { WIN.show(); WIN.focus(); } }); n.show(); } } catch (err) {} return true; });
ipcMain.handle('mhq:autostart', (e, on) => { if (typeof on === 'boolean') app.setLoginItemSettings({ openAtLogin: on, path: exePath(), args: ['--hidden'] }); return app.getLoginItemSettings({ path: exePath(), args: ['--hidden'] }).openAtLogin; });
ipcMain.handle('mhq:info', () => ({ version: app.getVersion(), dir: baseDir(), autostart: app.getLoginItemSettings({ path: exePath(), args: ['--hidden'] }).openAtLogin, tray: true }));
function makeTray() {
  try {
    TRAY = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 }));
    TRAY.setToolTip('مقر مرصد — الموظفين شغّالين');
    TRAY.setContextMenu(Menu.buildFromTemplate([
      { label: 'افتح المقر', click: () => { WIN.show(); WIN.focus(); } },
      { label: 'افتح مجلد الذاكرة والبيانات', click: () => shell.openPath(baseDir()) },
      { type: 'separator' },
      { label: 'إغلاق نهائي (الموظفين بيوقفوا)', click: () => { QUIT = true; app.quit(); } }
    ]));
    TRAY.on('click', () => { WIN.isVisible() ? WIN.focus() : WIN.show(); });
  } catch (err) {}
}
app.on('second-instance', () => { if (WIN) { WIN.show(); if (WIN.isMinimized()) WIN.restore(); WIN.focus(); } });

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 880, show: false, backgroundColor: '#05080f', title: 'مقر مرصد', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith('app://')) ev.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  win.loadURL('app://hq/index.html');
  WIN = win;
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) { win.maximize(); win.show(); } });
  // closing the window keeps the team working in the tray
  win.on('close', ev => { if (!QUIT && TRAY) { ev.preventDefault(); win.hide(); try { if (Notification.isSupported()) new Notification({ title: 'مقر مرصد', body: 'الموظفين ضلّوا شغّالين بالخلفية — افتحه من الأيقونة جنب الساعة', icon: path.join(__dirname, 'build', 'icon.png') }).show(); } catch (err) {} } });
  win.webContents.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); ev.preventDefault(); } });
  win.webContents.setBackgroundThrottling(false);
}
app.whenReady().then(() => {
  protocol.handle('app', req => { const p = new URL(req.url).pathname.replace(/^\/+/, '') || 'index.html'; return net.fetch(pathToFileURL(path.join(__dirname, 'app', p.replace(/\.\./g, ''))).toString()); });
  createWindow(); makeTray();
  powerSaveBlocker.start('prevent-app-suspension');
});
app.on('before-quit', () => { QUIT = true; });
app.on('window-all-closed', () => { if (QUIT || !TRAY) app.quit(); });
