// The settings window. It keeps nothing itself: each part of the app keeps its own settings, and this only shows and changes them.
const { app, BrowserWindow, dialog, ipcMain, screen } = require('electron');
const path = require('path');
const helper = require('./helper');
const history = require('./history');
const nosy = require('./nosy');
const reminders = require('./reminders');

let win = null, d = null, soon = 0;
const calls = {
  // How the character looks and sounds is kept by its page. The page checks the name and the value.
  look: () => d.page('window.skull.prefs()'),
  setLook: ({ name, value }) => d.page(`window.skull.set(${JSON.stringify(String(name))}, ${JSON.stringify(value ?? null)}); 0`),
  ai: () => helper.ai.get(),
  models: f => helper.ai.models(f),
  saveAi: f => helper.ai.save(f),
  keyPage: id => helper.ai.keyPage(id),
  nosy: () => nosy.prefs(),
  setNosy: change => nosy.set(change),
  reminders: () => reminders.list(),
  remind: mins => reminders.ask(mins ?? undefined),
  cancel: id => reminders.cancel(id),
  general: () => ({ version: app.getVersion(), keep: history.keep(), login: d.login.get() }),
  setLogin: on => d.login.set(!!on),
  setKeep: days => history.setKeep(days, win),
  history: () => history.open(),
};
ipcMain.handle('settings', async (e, name, arg) => {
  if (!win || e.sender !== win.webContents || !Object.hasOwn(calls, name)) return { error: 'Not allowed' };
  try { return { value: await calls[name](arg) }; } catch (err) { return { error: err.message }; }
});

const open = (section = '') => {
  if (win) {
    win.webContents.send('open', section);
    if (win.isMinimized()) win.restore();
    win.show();
    return win.focus();
  }
  win = new BrowserWindow({
    width: 720, height: Math.min(700, screen.getPrimaryDisplay().workArea.height - 40), minWidth: 560, minHeight: 420, title: 'Settings', fullscreenable: false, autoHideMenuBar: true, backgroundColor: '#fff6ec',
    webPreferences: { preload: path.join(__dirname, 'settings-preload.js'), contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('render-process-gone', () => { dialog.showErrorBox('Settings', 'The settings window stopped working. Open it again.'); win?.destroy(); });
  win.on('closed', () => { win = null; });
  win.loadFile('settings.html', { hash: section });
};

module.exports = {
  // deps: page(code) runs in the character's page, login { get, set } for starting with the computer
  start: deps => { d = deps; },
  open,
  // Something changed elsewhere, such as in the right-click menu.
  changed: () => { clearTimeout(soon); soon = setTimeout(() => win?.webContents.send('changed'), 60); },
  menu: () => [{ label: 'Settings…', click: () => open() }],
};
