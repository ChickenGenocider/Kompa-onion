// "Save this" and the "Saved and history" window. What is kept, and how, is in journal.js.
const { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, nativeImage } = require('electron');
const path = require('path');
const journal = require('./journal');
const helper = require('./helper');

/* ---------- saving ---------- */
const keepPicture = (title, img, type) => {
  const { width } = img.getSize();
  journal.save({ title }, { type, data: type === 'png' ? img.toPNG() : img.toJPEG(90), small: (width > 480 ? img.resize({ width: 480 }) : img).toJPEG(80) });
};
const copiedPicture = async () => {
  for (const item of await clipboard.read()) for (const t of item.types.filter(x => x.startsWith('image/'))) {
    const img = nativeImage.createFromBuffer(Buffer.from(await (await item.getType(t)).arrayBuffer()));
    if (!img.isEmpty()) return img;
  }
  return null;
};
const SAVES = {
  copied: { label: 'Save what I copied', run: async () => {
    const text = await clipboard.readText();
    if (text.trim()) {
      if (text.length > 200000) throw new Error('That is too much text to save. Copy a smaller part.');
      return journal.save({ title: 'Copied text', text });
    }
    const img = await copiedPicture();
    if (!img) throw new Error('Copy some text or a picture first, then ask me again.');
    keepPicture('Copied picture', img, 'png');
  } },
  screen: { label: 'Save a picture of my screen', run: async () => keepPicture('Picture of my screen', await helper.look(Infinity), 'jpg') },
};
const save = async ({ label, run }) => {
  try {
    await run();
    await helper.say({ state: 'note', title: 'Saved', text: 'It is under “Saved and history” in my menu.', who: 'Kept on this computer' });
  } catch (e) {
    await helper.say({ state: 'error', title: label, text: e.message, who: '' }).catch(() => dialog.showErrorBox(label, e.message));
  }
};

/* ---------- interactions: the page may only name one of these ---------- */
const NAMES = { skull: 'Sugar skull', pig: 'Pig', alien: 'Alien', robot: 'Robot' };
const DID = {
  hour: 'You poked the hour eye', minute: 'You poked the minute eye', nose: 'You poked the nose', mouth: 'You poked the mouth', head: 'You tapped the head',
  cross: 'Screamed after too much poking', time: 'Screamed on time', asked: 'Screamed because you asked', wear: 'You picked this character',
};
const did = d => { if (Object.hasOwn(DID, d?.what) && Object.hasOwn(NAMES, d.who)) journal.add('touch', { title: DID[d.what], who: NAMES[d.who] }); };

/* ---------- the window ---------- */
let win = null;
const open = () => {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); return win.focus(); }
  win = new BrowserWindow({
    width: 560, height: 680, minWidth: 420, minHeight: 360, title: 'Saved and history', fullscreenable: false, autoHideMenuBar: true, backgroundColor: '#fff6ec',
    webPreferences: { preload: path.join(__dirname, 'history-preload.js'), contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadFile('history.html');
};
const calls = {
  list: view => journal.list(view).map(({ id, at, last, n, title, text, who, failed, picture }) => ({ id, at, last, n, title, text, who, failed, picture: !!picture })),
  picture: ({ id, small }) => {
    const e = journal.find('saved', id), type = !small && e.picture.endsWith('.png') ? 'png' : 'jpeg';
    return `data:image/${type};base64,${journal.picture(e, small).toString('base64')}`;
  },
  copy: async ({ view, id }) => {
    const e = journal.find(view, id);
    if (!e.picture) return clipboard.writeText(e.text);
    const png = nativeImage.createFromBuffer(journal.picture(e)).toPNG();
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
  },
  save: id => { const { title, text, who } = journal.find('ai', id); journal.save({ title, text, who }); },
  remove: ({ view, id }) => journal.remove(view, id),
  clear: view => journal.clear(view),
  keep: () => journal.keep(),
  setKeep: d => setKeep(d, win),
};
const setKeep = async (d, parent) => {
  const n = journal.KEEP.includes(d) ? journal.wouldDrop(d) : 0;
  if (n) {
    const { response } = await dialog.showMessageBox(parent, { type: 'warning', buttons: ['Delete them', 'Cancel'], defaultId: 1, cancelId: 1, message: n === 1 ? 'This deletes 1 line of history.' : `This deletes ${n} lines of history.`, detail: 'Saved items stay. This cannot be undone.' });
    if (response !== 0) return journal.keep();
  }
  journal.setKeep(d);
  return journal.keep();
};
ipcMain.handle('history', async (e, name, arg) => {
  if (!win || e.sender !== win.webContents || !Object.hasOwn(calls, name)) return { error: 'Not allowed' };
  try { return { value: await calls[name](arg) }; } catch (err) { return { error: err.message }; }
});

module.exports = {
  NAMES,
  did, open, setKeep,
  keep: () => journal.keep(),
  start: () => journal.open(path.join(app.getPath('userData'), 'history'), () => win?.webContents.send('changed')),
  menu: () => [
    { type: 'separator' },
    ...Object.values(SAVES).map(s => ({ label: s.label, click: () => save(s) })),
    { label: 'Saved and history…', click: open },
  ],
};
