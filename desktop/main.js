const { app, BrowserWindow, ipcMain, Menu, protocol, net, shell, Tray, nativeImage, Notification, powerSaveBlocker, globalShortcut, desktopCapturer, dialog } = require('electron');
['disable-background-timer-throttling', 'disable-renderer-backgrounding', 'disable-backgrounding-occluded-windows'].forEach(s => app.commandLine.appendSwitch(s)); // keep the office working when its window is hidden
const { execFile } = require('child_process');
const PRO = !!require('./package.json').marsadPro; // Marsad HQ Pro: separate app with bot rooms and desktop controls
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let BASE = null;
function baseDir() {
  if (BASE) return BASE;
  const NAME = PRO ? 'Marsad-HQ-Pro' : 'Marsad-HQ';
  let root = null;
  try { if (process.platform === 'win32' && fs.existsSync('D:\\')) root = 'D:\\'; } catch (e) {}
  const dir = root ? path.join(root, NAME) : path.join(app.getPath('documents'), NAME);
  // first run of Pro: bring the team's memory, data and notebook over from the normal app
  if (PRO && !fs.existsSync(path.join(dir, 'memory'))) {
    const old = root ? path.join(root, 'Marsad-HQ') : path.join(app.getPath('documents'), 'Marsad-HQ');
    try { ['memory', 'data', 'journal'].forEach(k => { if (fs.existsSync(path.join(old, k))) fs.cpSync(path.join(old, k), path.join(dir, k), { recursive: true }); }); } catch (e) {}
  }
  fs.mkdirSync(path.join(dir, 'memory'), { recursive: true }); return (BASE = dir);
}
const safe = rel => path.join(baseDir(), String(rel).replace(/\.\./g, '').replace(/^[\\/]+/, ''));
// only these hosts may be reached (live prices, news, AI, sync)
const ALLOWED = ['data-api.binance.vision', 'api.binance.com', 'www.federalreserve.gov', 'www.ecb.europa.eu', 'news.google.com', 'api.anthropic.com', 'api.github.com', 'gist.githubusercontent.com', 'generativelanguage.googleapis.com', 't.me', 'raw.githubusercontent.com', 'api.telegram.org'];

ipcMain.handle('mhq:dir', () => baseDir());
ipcMain.handle('mhq:save', (e, rel, content) => { const f = safe(rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content, 'utf8'); return f; });
ipcMain.handle('mhq:load', (e, rel) => { try { return fs.readFileSync(safe(rel), 'utf8'); } catch (err) { return null; } });
ipcMain.handle('mhq:fetch', async (e, url, opts) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !ALLOWED.includes(u.hostname)) return { ok: false, status: 403, text: '' };
    const r = await fetch(url, { method: opts.method || 'GET', headers: Object.assign({ 'User-Agent': 'Mozilla/5.0 MarsadHQ/4.8' }, opts.headers || {}), body: opts.body });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } catch (err) { return { ok: false, status: 0, text: '' }; }
});

// ---- desktop extras: one copy only, keeps working in the tray, never sleeps, notifications, autostart ----
const GOT_LOCK = app.requestSingleInstanceLock(); if (!GOT_LOCK) app.quit();
let WIN = null, TRAY = null, QUIT = false;
app.setAppUserModelId(PRO ? 'com.marsad.hqpro' : 'com.marsad.hq');
// Pro first run: keep the same password, keys and settings as the normal app
if (PRO) { try { const ud = app.getPath('userData'), ls = path.join(ud, 'Local Storage'), old = path.join(app.getPath('appData'), 'marsad-hq', 'Local Storage'); if (!fs.existsSync(ls) && fs.existsSync(old)) { fs.mkdirSync(ud, { recursive: true }); fs.cpSync(old, ls, { recursive: true, filter: f => !/LOCK$/.test(f) }); } } catch (e) {} }

// ---- bot rooms (Pro): read-only views of the owner's own bots; nothing here touches the bots (the execution employee below trades only its own magic number) ----
ipcMain.on('mhq:isPro', e => { e.returnValue = PRO; });
const MQ = () => path.join(app.getPath('appData'), 'MetaQuotes', 'Terminal');
function mt5DataDirs() { try { return fs.readdirSync(MQ()).map(d => path.join(MQ(), d)).filter(d => fs.existsSync(path.join(d, 'MQL5'))); } catch (e) { return []; } }
function decodeText(buf) {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.slice(2).toString('utf16le');
  let zeros = 0; for (let i = 1; i < Math.min(buf.length, 400); i += 2) if (buf[i] === 0) zeros++;
  if (zeros > 60) return buf.toString('utf16le');
  return buf.toString('utf8').replace(/^\ufeff/, '');
}
function tailFile(f, bytes) {
  const st = fs.statSync(f), n = Math.min(st.size, bytes), fd = fs.openSync(f, 'r'), buf = Buffer.alloc(n);
  try { fs.readSync(fd, buf, 0, n, st.size - n); } finally { fs.closeSync(fd); }
  let b = buf; if (st.size > n && b.length > 1 && (st.size - n) % 2 === 1) b = b.slice(1);
  return { text: decodeText(b), mtime: st.mtimeMs, size: st.size };
}
ipcMain.handle('mhq:procs', () => new Promise(res => {
  if (process.platform !== 'win32') return res([]);
  execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
    if (err) return res([]);
    const names = new Set(); String(out).split(/\r?\n/).forEach(l => { const m = l.match(/^"([^"]+)"/); if (m) names.add(m[1]); }); res([...names]);
  });
}));
ipcMain.handle('mhq:mt5', () => {
  const f = path.join(MQ(), 'Common', 'Files', 'marsad_mt5.json');
  try { return { text: decodeText(fs.readFileSync(f)), mtime: fs.statSync(f).mtimeMs, dirs: mt5DataDirs().length }; } catch (e) { return { text: null, mtime: 0, dirs: mt5DataDirs().length }; }
});
// ---- execution employee (Pro): the office hands its strong signals to MarsadTrader in MT5 (demo by default) ----
const CF = n => path.join(MQ(), 'Common', 'Files', n);
ipcMain.handle('mhq:order', (e, o) => {
  try {
    if (!o || !/^[a-z0-9]{3,40}$/i.test(String(o.id)) || !/^(gold|eur)$/.test(o.mk) || !/^(BUY|SELL)$/.test(o.side)) return false;
    const sl = +o.sl, tp = +o.tp, dur = Math.max(0, Math.round(+o.dur || 0)); if (!(sl > 0) || !(tp > 0) || dur > 100000) return false;
    fs.mkdirSync(path.dirname(CF('x')), { recursive: true });
    let lines = []; try { lines = fs.readFileSync(CF('marsad_orders.txt'), 'utf8').split(/\r?\n/).filter(Boolean); } catch (err) {}
    const rk = +o.risk > 0 ? Math.max(0.25, Math.min(2, +o.risk)) : 0; lines.push([o.id, o.mk, o.side, sl, tp, dur, Math.floor(Date.now() / 1000)].concat(rk ? [rk.toFixed(2)] : []).join(';')); lines = lines.slice(-30);
    fs.writeFileSync(CF('marsad_orders.txt'), lines.join('\n') + '\n'); return true;
  } catch (err) { return false; }
});
// the office code lives only in this process's memory while the app runs (never written anywhere): reloads reopen the office by themselves
// after a Windows restart (autostart) the office must also open by itself: the code is kept encrypted by Windows itself
// (Electron safeStorage = Windows DPAPI, readable only by this Windows user on this computer), never in plain text
let HELD = '';
const heldF = () => path.join(app.getPath('userData'), 'hold.bin');
ipcMain.handle('mhq:hold', (e, p) => { if (typeof p === 'string' && p.length >= 4 && p.length < 200) { HELD = p; try { const { safeStorage } = require('electron'); if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(heldF(), safeStorage.encryptString(p)); } catch (er) {} } return true; });
ipcMain.handle('mhq:held', () => { if (HELD) return HELD; try { const { safeStorage } = require('electron'); if (safeStorage.isEncryptionAvailable() && fs.existsSync(heldF())) HELD = safeStorage.decryptString(fs.readFileSync(heldF())); } catch (er) {} return HELD || ''; });
ipcMain.handle('mhq:traderFlat', () => { try { fs.mkdirSync(path.dirname(CF('x')), { recursive: true }); fs.writeFileSync(CF('marsad_trader_flat.txt'), String(Math.floor(Date.now() / 1000))); return true; } catch (err) { return false; } });
ipcMain.handle('mhq:traderCtl', (e, on) => { try { fs.mkdirSync(path.dirname(CF('x')), { recursive: true }); fs.writeFileSync(CF('marsad_trader_ctl.txt'), on ? 'on' : 'off'); return true; } catch (err) { return false; } });
ipcMain.handle('mhq:trader', () => { try { return { text: decodeText(fs.readFileSync(CF('marsad_trader.json'))), mtime: fs.statSync(CF('marsad_trader.json')).mtimeMs }; } catch (err) { return { text: null, mtime: 0 }; } });
ipcMain.handle('mhq:mt5logs', () => {
  const out = [];
  mt5DataDirs().forEach(d => { const ld = path.join(d, 'MQL5', 'Logs'); try { const fl = fs.readdirSync(ld).filter(x => /\.log$/i.test(x)).sort(); if (fl.length) out.push(tailFile(path.join(ld, fl[fl.length - 1]), 96 * 1024).text); } catch (e) {} });
  return out.join('\n');
});
const ALLOWF = () => path.join(baseDir(), 'bots-files.json');
function allowedFiles() { try { return JSON.parse(fs.readFileSync(ALLOWF(), 'utf8')); } catch (e) { return []; } }
ipcMain.handle('mhq:pickFile', async () => {
  const r = await dialog.showOpenDialog(WIN, { title: 'اختار ملف سجل البوت', properties: ['openFile'], filters: [{ name: 'سجلات', extensions: ['log', 'txt', 'csv', 'json'] }, { name: 'كل الملفات', extensions: ['*'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0], a = allowedFiles(); if (!a.includes(f)) { a.push(f); fs.writeFileSync(ALLOWF(), JSON.stringify(a)); }
  return f;
});
ipcMain.handle('mhq:tail', (e, f, bytes) => { if (!allowedFiles().includes(f)) return null; try { return tailFile(f, Math.min(+bytes || 32768, 262144)); } catch (err) { return null; } });
ipcMain.handle('mhq:sources', async () => { try { return (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } })).map(s => ({ id: s.id, name: s.name })); } catch (e) { return []; } });
ipcMain.handle('mhq:installBridge', () => {
  const src = path.join(__dirname, 'bridge', 'MarsadBridge.mq5'), src2 = path.join(__dirname, 'bridge', 'MarsadTrader.mq5'), done = [];
  mt5DataDirs().forEach(d => { try { const dst = path.join(d, 'MQL5', 'Experts', 'Marsad'); fs.mkdirSync(dst, { recursive: true }); fs.copyFileSync(src, path.join(dst, 'MarsadBridge.mq5')); try { fs.copyFileSync(src2, path.join(dst, 'MarsadTrader.mq5')); } catch (e2) {} done.push(dst); } catch (e) {} });
  if (!done.length) { const dst = path.join(baseDir(), 'MarsadBridge.mq5'); try { fs.copyFileSync(src, dst); fs.copyFileSync(src2, path.join(baseDir(), 'MarsadTrader.mq5')); } catch (e) {} shell.showItemInFolder(dst); return { ok: false, copy: dst }; }
  shell.openPath(done[0]); return { ok: true, dirs: done };
});
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
ipcMain.handle('mhq:openDir', (e, rel) => shell.openPath(rel ? safe(rel) : baseDir()));
ipcMain.handle('mhq:notify', (e, title, body) => { try { if (Notification.isSupported()) { const n = new Notification({ title: String(title).slice(0, 80), body: String(body).slice(0, 200), icon: path.join(__dirname, 'build', 'icon.png') }); n.on('click', () => { if (WIN) { WIN.show(); WIN.focus(); } }); n.show(); } } catch (err) {} return true; });
// ---- why did the office stop? every start/stop/shutdown is written to userData/marsad-crash.log ----
const UD = () => app.getPath('userData');
function logEv(why) { try { const f = path.join(UD(), 'marsad-crash.log'); try { if (fs.statSync(f).size > 200000) fs.renameSync(f, f + '.old'); } catch (e) {} fs.appendFileSync(f, new Date().toISOString() + ' ' + why + '\n'); } catch (e) {} }
process.on('uncaughtException', e => logEv('main-error ' + (e && e.stack || e).toString().slice(0, 400)));
process.on('unhandledRejection', e => logEv('main-reject ' + String(e && e.message || e).slice(0, 300)));
const flagF = n => path.join(UD(), n);
function startupChecks() {
  try { if (fs.existsSync(flagF('running.flag'))) logEv('previous run ended suddenly (PC shutdown/restart/crash) — last alive ' + fs.readFileSync(flagF('running.flag'), 'utf8')); } catch (e) {}
  logEv('start ' + app.getVersion() + (process.argv.includes('--hidden') ? ' (autostart)' : ''));
  setInterval(() => { try { fs.writeFileSync(flagF('running.flag'), new Date().toISOString()); } catch (e) {} }, 60000);
  try { fs.writeFileSync(flagF('running.flag'), new Date().toISOString()); } catch (e) {}
  // Pro: run with Windows by default (once; the owner can turn it off in settings)
  if (PRO && process.platform === 'win32' && !fs.existsSync(flagF('autostart.set'))) { try { app.setLoginItemSettings({ openAtLogin: true, path: exePath(), args: ['--hidden'] }); fs.writeFileSync(flagF('autostart.set'), '1'); logEv('autostart enabled by default'); } catch (e) {} }
  try { const { powerMonitor } = require('electron'); ['suspend', 'resume', 'shutdown', 'lock-screen'].forEach(k => powerMonitor.on(k, () => logEv('power ' + k))); } catch (e) {}
}
// Pro: after a restart, open MetaTrader 5 by itself so Sami and the bridge come back (MT5 reopens its charts and EAs)
const mt5AutoOn = () => { try { return fs.readFileSync(flagF('mt5auto.txt'), 'utf8').trim() !== '0'; } catch (e) { return true; } };
function mt5Paths() { const out = []; mt5DataDirs().forEach(d => { try { const t = decodeText(fs.readFileSync(path.join(d, 'origin.txt'))).trim(); const exe = path.join(t, 'terminal64.exe'); if (t && fs.existsSync(exe) && !out.includes(exe)) out.push(exe); } catch (e) {} }); return out; }
function ensureMt5() {
  if (!PRO || process.platform !== 'win32' || !mt5AutoOn()) return;
  execFile('tasklist', ['/FI', 'IMAGENAME eq terminal64.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (err, out) => {
    if (err || /terminal64\.exe/i.test(String(out))) return;
    const exes = mt5Paths(); if (!exes.length) return;
    exes.forEach(exe => { try { require('child_process').spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); logEv('opened MT5 ' + exe); } catch (e) { logEv('MT5 open failed ' + e.message); } });
  });
}
ipcMain.handle('mhq:mt5auto', (e, on) => { if (typeof on === 'boolean') { try { fs.writeFileSync(flagF('mt5auto.txt'), on ? '1' : '0'); } catch (er) {} if (on) ensureMt5(); } return mt5AutoOn(); });
ipcMain.handle('mhq:lastStops', () => { try { return fs.readFileSync(path.join(UD(), 'marsad-crash.log'), 'utf8').split('\n').filter(Boolean).slice(-12); } catch (e) { return []; } });
ipcMain.handle('mhq:autostart', (e, on) => { if (typeof on === 'boolean') app.setLoginItemSettings({ openAtLogin: on, path: exePath(), args: ['--hidden'] }); return app.getLoginItemSettings({ path: exePath(), args: ['--hidden'] }).openAtLogin; });
ipcMain.handle('mhq:info', () => ({ version: app.getVersion(), dir: baseDir(), autostart: app.getLoginItemSettings({ path: exePath(), args: ['--hidden'] }).openAtLogin, tray: true }));
// ---- mini trading panel (always on top) + desktop hotkeys ----
let HUD = null, HUDSTATE = null;
function toggleHud(force) {
  if (HUD && !HUD.isDestroyed()) { if (force === true) { HUD.show(); return; } HUD.close(); HUD = null; return; }
  HUD = new BrowserWindow({ width: 330, height: 470, frame: false, transparent: true, resizable: true, alwaysOnTop: true, skipTaskbar: true, title: 'لوحة مرصد',
    webPreferences: { preload: path.join(__dirname, 'hud-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false } });
  HUD.setAlwaysOnTop(true, 'floating'); HUD.loadFile(path.join(__dirname, 'hud.html'));
  HUD.webContents.on('will-navigate', ev => ev.preventDefault()); HUD.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  HUD.webContents.on('did-finish-load', () => { if (HUDSTATE) HUD.webContents.send('hud:state', HUDSTATE); });
  HUD.on('closed', () => { HUD = null; });
}
ipcMain.on('mhq:hud', (e, st) => { HUDSTATE = st; if (HUD && !HUD.isDestroyed()) HUD.webContents.send('hud:state', st); try { if (TRAY && st && st.tip) TRAY.setToolTip(String(st.tip).slice(0, 120)); } catch (err) {} });
ipcMain.on('hud:act', (e, a) => {
  if (a === 'close') { if (HUD) HUD.close(); }
  else if (a === 'open') { if (WIN) { WIN.show(); if (WIN.isMinimized()) WIN.restore(); WIN.focus(); } }
  else if (a === 'trd') { if (WIN && !WIN.isDestroyed()) WIN.webContents.send('mhq:act', 'trd'); }
});
// panic button: stop the execution employee at once, even if the office page is busy
function panicStop() {
  try { fs.mkdirSync(path.join(MQ(), 'Common', 'Files'), { recursive: true }); fs.writeFileSync(path.join(MQ(), 'Common', 'Files', 'marsad_trader_ctl.txt'), 'off'); } catch (e) {}
  if (WIN && !WIN.isDestroyed()) WIN.webContents.send('mhq:act', 'trdoff');
  try { if (Notification.isSupported()) new Notification({ title: 'مقر مرصد', body: '⏸️ وقّفت سامي (موظف التنفيذ) — ما رح يفتح صفقات جديدة', icon: path.join(__dirname, 'build', 'icon.png') }).show(); } catch (e) {}
}
function makeTray() {
  try {
    TRAY = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 }));
    TRAY.setToolTip(PRO ? 'مقر مرصد Pro — الموظفين شغّالين' : 'مقر مرصد — الموظفين شغّالين');
    TRAY.setContextMenu(Menu.buildFromTemplate([
      { label: 'افتح المقر', click: () => { WIN.show(); WIN.focus(); } },
      { label: 'افتح مجلد الذاكرة والبيانات', click: () => shell.openPath(baseDir()) },
      { label: '📊 لوحة التداول الصغيرة (Ctrl+Shift+M)', click: () => toggleHud() },
      { label: '⏸️ وقّف سامي فوراً (Ctrl+Shift+X)', click: () => panicStop() },
      { type: 'separator' },
      { label: 'إغلاق نهائي (الموظفين بيوقفوا)', click: () => { QUIT = true; app.quit(); } }
    ]));
    TRAY.on('click', () => { WIN.isVisible() ? WIN.focus() : WIN.show(); });
  } catch (err) {}
}
app.on('second-instance', () => { if (WIN) { WIN.show(); if (WIN.isMinimized()) WIN.restore(); WIN.focus(); } });

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 880, show: false, backgroundColor: '#05080f', title: PRO ? 'مقر مرصد Pro' : 'مقر مرصد', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false, backgroundThrottling: false }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith('app://')) ev.preventDefault(); });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  win.loadURL('app://hq/index.html');
  WIN = win;
  win.on('session-end', () => logEv('windows session-end (shutdown/restart/sign-out)'));
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) { win.maximize(); win.show(); } });
  // closing the window keeps the team working in the tray
  win.on('close', ev => { if (!QUIT && TRAY) { ev.preventDefault(); win.hide(); try { if (Notification.isSupported()) new Notification({ title: 'مقر مرصد', body: 'الموظفين ضلّوا شغّالين بالخلفية — افتحه من الأيقونة جنب الساعة', icon: path.join(__dirname, 'build', 'icon.png') }).show(); } catch (err) {} } });
  win.webContents.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); ev.preventDefault(); } });
  win.webContents.setBackgroundThrottling(false);
  // self-healing: if the office page crashes or freezes, bring it back by itself (memory is saved on disk/GitHub)
  let lastAlive = Date.now(), hungAt = 0, gotAlive = false;
  ipcMain.removeAllListeners('mhq:alive'); ipcMain.on('mhq:alive', () => { lastAlive = Date.now(); gotAlive = true; });
  const revive = why => { try { console.log('revive', why); logEv('revive ' + why); lastAlive = Date.now(); hungAt = 0; if (!win.isDestroyed()) win.webContents.reloadIgnoringCache(); } catch (e) {} };
  app.on('child-process-gone', (e, d) => { if (d && d.type === 'GPU') setTimeout(() => revive('gpu ' + d.reason), 3000); });
  win.webContents.on('render-process-gone', (e, d) => setTimeout(() => revive('gone ' + (d && d.reason)), 3000));
  win.webContents.on('unresponsive', () => { hungAt = Date.now(); });
  win.webContents.on('responsive', () => { hungAt = 0; });
  setInterval(() => {
    if (win.isDestroyed()) return;
    if (hungAt && Date.now() - hungAt > 60000) { try { win.webContents.forcefullyCrashRenderer(); } catch (e) {} setTimeout(() => revive('hung'), 2000); return; }
    if (gotAlive && Date.now() - lastAlive > 5 * 60000) revive('silent');
  }, 30000);
}
// ---- live update: newer HQ page builds come from the owner's GitHub repo, no reinstall needed ----
const LIVE_RAW = 'https://raw.githubusercontent.com/aboyonismohamed7-sketch/marsad/hq-android/www/';
const buildOf = html => { const m = String(html || '').match(/<meta name="hq-build" content="(\d+)">/); return m ? +m[1] : 0; };
let BUNDLED = 0; try { BUNDLED = buildOf(fs.readFileSync(path.join(__dirname, 'app', 'index.html'), 'utf8').slice(0, 4000)); } catch (e) {}
function liveBuild() { try { return +fs.readFileSync(path.join(baseDir(), 'live', 'build.txt'), 'utf8') || 0; } catch (e) { return 0; } }
let updBusy = false;
async function checkUpdate() {
  if (updBusy) return { updated: false }; updBusy = true;
  try {
    const cur = Math.max(BUNDLED, liveBuild());
    const v = await fetch(LIVE_RAW + 'version.json?t=' + Date.now()); if (!v.ok) return { updated: false };
    const j = await v.json(); const b = +j.build || 0; if (b <= cur) return { updated: false, build: cur };
    const h = await fetch(LIVE_RAW + 'index.html?b=' + b); if (!h.ok) return { updated: false };
    const html = await h.text(); if (buildOf(html.slice(0, 4000)) !== b || html.length < 100000) return { updated: false };
    const dir = path.join(baseDir(), 'live'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.tmp'), html, 'utf8'); fs.renameSync(path.join(dir, 'index.tmp'), path.join(dir, 'index.html'));
    fs.writeFileSync(path.join(dir, 'build.txt'), String(b));
    if (WIN && !WIN.isDestroyed()) WIN.webContents.send('mhq:updated', b);
    return { updated: true, build: b };
  } catch (e) { return { updated: false }; } finally { updBusy = false; }
}
ipcMain.handle('mhq:checkUpdate', () => checkUpdate());
app.whenReady().then(() => {
  protocol.handle('app', req => { const p = new URL(req.url).pathname.replace(/^\/+/, '') || 'index.html'; if (p === 'index.html' && liveBuild() > BUNDLED) return net.fetch(pathToFileURL(path.join(baseDir(), 'live', 'index.html')).toString()); return net.fetch(pathToFileURL(path.join(__dirname, 'app', p.replace(/\.\./g, ''))).toString()); });
  if (!GOT_LOCK) return;
  startupChecks(); createWindow(); makeTray(); setTimeout(ensureMt5, 8000); setInterval(ensureMt5, 10 * 60000);
  try { globalShortcut.register('CommandOrControl+Shift+M', () => toggleHud()); globalShortcut.register('CommandOrControl+Shift+X', () => panicStop()); globalShortcut.register('CommandOrControl+Shift+O', () => { if (WIN) { WIN.show(); if (WIN.isMinimized()) WIN.restore(); WIN.focus(); } }); } catch (e) {}
  powerSaveBlocker.start('prevent-app-suspension');
  setTimeout(checkUpdate, 20000); setInterval(checkUpdate, 30 * 60000);
});
app.on('before-quit', () => { QUIT = true; logEv('quit (closed from the tray menu or by Windows)'); try { fs.unlinkSync(flagF('running.flag')); } catch (e) {} });
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch (e) {} });
app.on('window-all-closed', () => { if (QUIT || !TRAY) app.quit(); });
