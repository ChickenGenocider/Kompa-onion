// The bridge for the settings window. settings.js decides which calls it may make.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('settings', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  onOpen: f => ipcRenderer.on('open', (_e, section) => f(section)),
  onChange: f => ipcRenderer.on('changed', () => f()),
});
