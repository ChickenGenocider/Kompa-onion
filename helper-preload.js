// The bridge for the answer bubble. helper.js decides which calls it may make.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('helper', {
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('helper', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  on: (name, f) => { if (name === 'say') ipcRenderer.on(name, (_e, v) => f(v)); },
});
