// The bridge for the "Saved and history" window.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('past', {
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('history', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  onChange: f => ipcRenderer.on('changed', () => f()),
});
