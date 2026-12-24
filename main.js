// Skull Clock: a small see-through window that stays on top, plus a tray icon.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, powerMonitor, screen } = require('electron');
const path = require('path');
const helper = require('./helper');
const history = require('./history');
const journal = require('./journal');
const nosy = require('./nosy');
const reminders = require('./reminders');

let win = null, tray = null, trayItems = [];
const mac = process.platform === 'darwin';

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => win && win.show());

const int = v => Math.round(Number(v));
const goodBounds = b => b && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(Number(b[k])));

// Menu entries arrive from the page as plain data; a pick is sent back by its number.
const build = items => items.map(i => ({
  label: i.label, type: i.type, checked: i.checked,
  submenu: i.submenu ? build(i.submenu) : undefined,
  click: i.pick === undefined ? undefined : () => win && win.webContents.send('pick', i.pick),
}));

const drawTray = () => {
  if (!tray) return;
  const own = [{ type: 'separator' }, { label: 'Show skull', click: () => win && win.show() }];
  // A portable .exe unpacks to a new temporary place each run, so register the real file.
  const login = process.env.PORTABLE_EXECUTABLE_FILE ? { path: process.env.PORTABLE_EXECUTABLE_FILE } : {};
  if (app.isPackaged) own.push({
    label: 'Start with this computer', type: 'checkbox',
    checked: app.getLoginItemSettings(login).openAtLogin,
    click: item => { app.setLoginItemSettings({ ...login, openAtLogin: item.checked }); drawTray(); },
  });
  own.push({ label: 'Quit', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate([...helper.menu(), ...history.menu(), ...reminders.menu(), ...nosy.menu(), { type: 'separator' }, ...build(trayItems), ...own]));
};

const calls = {
  getBounds: () => win.getBounds(),
  setBounds: b => { if (goodBounds(b)) win.setBounds({ x: int(b.x), y: int(b.y), width: int(b.width), height: int(b.height) }); },
  corner: ({ width, height, margin = 12 }) => {
    const a = screen.getDisplayMatching(win.getBounds()).workArea, w = int(width), h = int(height);
    win.setBounds({ x: a.x + a.width - w - margin, y: a.y + a.height - h - margin, width: w, height: h });
  },
  ignoreMouse: on => win.setIgnoreMouseEvents(!!on, { forward: true }),
  cursor: () => screen.getCursorScreenPoint(),
  displays: () => screen.getAllDisplays().map(d => ({ workArea: d.workArea })),
  show: () => win.show(),
  did: history.did,
  tray: items => { trayItems = items; drawTray(); },
  popup: items => Menu.buildFromTemplate([...helper.menu(), ...history.menu(), ...reminders.menu(), ...nosy.menu(), { type: 'separator' }, ...build(items), { type: 'separator' }, { label: 'Quit', click: () => app.quit() }]).popup({ window: win }),
};
ipcMain.handle('skull', (e, name, arg) => {
  if (!win || e.sender !== win.webContents || !Object.hasOwn(calls, name)) return null;
  return calls[name](arg);
});

// The nosy half decides what to say. These are the only things it can reach.
const page = code => win ? win.webContents.executeJavaScript(code) : Promise.reject(new Error('closed'));
const forNosy = {
  folder: () => app.getPath('userData'),
  idle: () => powerMonitor.getSystemIdleTime(),
  name: who => history.NAMES[who],
  who: () => page(`document.getElementById('who').value`),
  remark: m => helper.remark(m),
  mouth: () => page(`{const s = window.skull.st, go = () => { s.chat = performance.now() / 1000; }; go(); setTimeout(go, 900); 0}`).catch(() => {}),
  log: entry => journal.add('touch', entry),
  changed: () => drawTray(),
};

const forReminders = {
  folder: () => app.getPath('userData'),
  awake: () => !!win?.isVisible(),
  ask: form => helper.ask(form),
  remark: m => helper.remark(m),
  holds: m => helper.holds(m),
  drop: m => helper.drop(m),
  chime: () => page('window.skull.chime(); 0').catch(() => {}),
  changed: () => drawTray(),
};

app.whenReady().then(() => {
  if (mac && app.dock) app.dock.hide();
  history.start();
  helper.start(() => win, drawTray);
  reminders.start(forReminders);
  win = new BrowserWindow({
    width: 300, height: 396, show: false,
    frame: false, transparent: true, hasShadow: false, resizable: false,
    maximizable: false, fullscreenable: false, alwaysOnTop: true, skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'floating');
  if (mac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; app.quit(); });
  win.loadFile('skull.html');

  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
  tray = new Tray(icon.resize({ width: mac ? 18 : 32, height: mac ? 18 : 32 }));
  tray.setToolTip('Skull Clock');
  tray.on('click', () => { if (!mac && win) win.show(); });
  drawTray();
  nosy.start(forNosy);
});
app.on('window-all-closed', () => app.quit());
