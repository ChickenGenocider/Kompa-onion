// Skull Clock: a small see-through window that stays on top, plus a tray icon.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, powerMonitor, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const helper = require('./helper');
const history = require('./history');
const journal = require('./journal');
const nosy = require('./nosy');
const reminders = require('./reminders');
const settings = require('./settings');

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

// A portable .exe unpacks to a new temporary place each run, so register the real file. null when run from the code.
const real = process.env.PORTABLE_EXECUTABLE_FILE ? { path: process.env.PORTABLE_EXECUTABLE_FILE } : {};
const login = {
  get: () => (app.isPackaged ? app.getLoginItemSettings(real).openAtLogin : null),
  set: on => { if (app.isPackaged) app.setLoginItemSettings({ ...real, openAtLogin: on }); drawTray(); },
};

const drawTray = () => {
  settings.changed();
  if (!tray) return;
  const own = [{ label: 'Show skull', click: () => win && win.show() }];
  if (login.get() !== null) own.push({ label: 'Start with this computer', type: 'checkbox', checked: login.get(), click: item => login.set(item.checked) });
  own.push({ label: 'Quit', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate([...helper.menu(), ...history.menu(), ...reminders.menu(), ...nosy.menu(), { type: 'separator' }, ...build(trayItems), { type: 'separator' }, ...settings.menu(), ...own]));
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
  shape: name => (Object.hasOwn(history.NAMES, name.replace(/-light$/, '')) ? fs.promises.readFile(path.join(__dirname, 'shapes', `${name}.bin`)).catch(() => null) : null),
  did: history.did,
  tray: items => { trayItems = items; drawTray(); },
  popup: items => Menu.buildFromTemplate([...helper.menu(), ...history.menu(), ...reminders.menu(), ...nosy.menu(), { type: 'separator' }, ...build(items), { type: 'separator' }, ...settings.menu(), { label: 'Quit', click: () => app.quit() }]).popup({ window: win }),
};
ipcMain.handle('skull', (e, name, arg) => {
  if (!win || e.sender !== win.webContents || !Object.hasOwn(calls, name)) return null;
  return calls[name](arg);
});

// The nosy half decides what to say. These are the only things it can reach.
const page = code => win ? win.webContents.executeJavaScript(code) : Promise.reject(new Error('closed'));
const act = (what, arg = null) => { page(`window.skull.${what}(${JSON.stringify(arg)}); 0`).catch(() => {}); }; // talk, joke, hush, think or feel
const forNosy = {
  folder: () => app.getPath('userData'),
  idle: () => powerMonitor.getSystemIdleTime(),
  name: who => history.NAMES[who],
  who: () => page(`document.getElementById('who').value`),
  remark: m => helper.remark(m),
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
  chime: () => act('chime'),
  pleased: () => act('feel', 'pleased'),
  changed: () => drawTray(),
};

app.whenReady().then(() => {
  if (mac && app.dock) app.dock.hide();
  history.start();
  helper.start(() => win, drawTray, () => settings.open('ai'), act);
  settings.start({ page, login });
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
  win.webContents.on('will-navigate', e => { if (e.url !== win.webContents.getURL()) e.preventDefault(); }); // it may only start itself again
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; app.quit(); });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['*://fonts.googleapis.com/*', '*://fonts.gstatic.com/*'] }, (_r, answer) => answer({ cancel: true })); // only the web versions need those fonts
  win.loadFile('skull.html');

  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
  tray = new Tray(icon.resize({ width: mac ? 18 : 32, height: mac ? 18 : 32 }));
  tray.setToolTip('Skull Clock');
  tray.on('click', () => { if (!mac && win) win.show(); });
  drawTray();
  nosy.start(forNosy);
});
app.on('window-all-closed', () => app.quit());
