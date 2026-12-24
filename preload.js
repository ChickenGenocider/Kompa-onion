// Gives the page the few desktop abilities it asks for, and nothing else.
const { contextBridge, ipcRenderer } = require('electron');
const call = (name, arg) => ipcRenderer.invoke('skull', name, arg);

// Functions cannot cross to the main process, so number them and keep them here.
const picks = { tray: new Map(), popup: new Map() };
let next = 0;
const plain = (items, map) => items.map(i => {
  const o = { label: i.label, type: i.type, checked: i.checked };
  if (i.submenu) o.submenu = plain(i.submenu, map);
  if (i.click) { o.pick = next++; map.set(o.pick, i.click); }
  return o;
});
ipcRenderer.on('pick', (_e, id) => { const f = picks.tray.get(id) || picks.popup.get(id); if (f) f(); });
const menu = (kind, items) => { picks[kind].clear(); return call(kind, plain(items, picks[kind])); };

// The characters' shapes, worked out ahead of time by tools/shapes.js.
contextBridge.exposeInMainWorld('shapes', { get: who => call('shape', String(who)) });

const desktop = {
  did: d => call('did', { what: d.what, who: d.who }), // ours, not Claude's: writes a poke or a scream in the history
  app: { dock: { setIcon: async () => ({ written: false }) } },
  permissions: { state: async () => 'granted', request: async () => ({ overlay: 'granted', 'menu-bar': 'granted' }), manage: async () => {} },
  window: {
    getOptions: async () => ({ options: {}, applied: { transparent: true } }),
    setOptions: async () => ({ applied: 'now', reloading: false, options: {} }),
    getBounds: () => call('getBounds'),
    setBounds: b => call('setBounds', b),
    place: p => call('corner', { width: p.width, height: p.height, margin: p.margin }),
    setIgnoreMouseEvents: on => call('ignoreMouse', on),
    show: () => call('show'),
  },
  screen: { getCursorScreenPoint: () => call('cursor'), getAllDisplays: () => call('displays') },
  tray: { set: o => menu('tray', o.menu || []) },
  Menu: { popup: items => menu('popup', items) },
};
contextBridge.exposeInMainWorld('claude', { use: async name => (name === 'desktop' ? desktop : null) });
