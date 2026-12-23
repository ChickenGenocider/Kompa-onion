// The bridge for the answer bubble and the settings window. main decides which calls each one may make.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('helper', {
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('helper', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  on: (name, f) => { if (name === 'say' || name === 'pick') ipcRenderer.on(name, (_e, v) => f(v)); },
});
