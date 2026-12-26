const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('os', {
  assistants: () => ipcRenderer.invoke('assistants'), status: () => ipcRenderer.invoke('status'), act: (w) => ipcRenderer.invoke('act', String(w)),
  say: (id, t) => ipcRenderer.invoke('say', id, t), stop: () => ipcRenderer.send('stop'), fresh: (id) => ipcRenderer.send('fresh', id), onChat: (f) => ipcRenderer.on('chat', (e, m) => f(m)),
});
