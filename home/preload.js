const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('os', {
  assistants: () => ipcRenderer.invoke('assistants'), status: () => ipcRenderer.invoke('status'), act: (w) => ipcRenderer.invoke('act', String(w)),
  link: () => ipcRenderer.invoke('link'), linkSame: (yes) => ipcRenderer.send('link-same', yes === true), linkStop: () => ipcRenderer.send('link-stop'), onLink: (f) => ipcRenderer.on('link', (e, m) => f(m)),
  say: (id, t) => ipcRenderer.invoke('say', id, t), stop: () => ipcRenderer.send('stop'), fresh: (id) => ipcRenderer.send('fresh', id), onChat: (f) => ipcRenderer.on('chat', (e, m) => f(m)),
});
