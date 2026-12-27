const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('os', {
  assistants: () => ipcRenderer.invoke('assistants'), status: () => ipcRenderer.invoke('status'), act: (w) => ipcRenderer.invoke('act', String(w)),
  link: () => ipcRenderer.invoke('link'), linkSame: (yes) => ipcRenderer.send('link-same', yes === true), linkStop: () => ipcRenderer.send('link-stop'), onLink: (f) => ipcRenderer.on('link', (e, m) => f(m)),
  voice: (on) => ipcRenderer.invoke('voice', on === true), sound: (x) => ipcRenderer.send('sound', x), played: (t) => ipcRenderer.send('played', t), tell: (t) => ipcRenderer.send('tell', String(t)), onVoice: (f) => ipcRenderer.on('voice', (e, m) => f(m)), getVision: () => ipcRenderer.invoke('get-vision'), onPart: (f) => ipcRenderer.on('part', (e, m) => f(m)),
  check: (id) => ipcRenderer.invoke('check', id), checkLight: () => ipcRenderer.invoke('check-light'), checkMic: () => ipcRenderer.invoke('check-mic'), checkKeep: (all) => ipcRenderer.invoke('check-keep', all), checkLast: () => ipcRenderer.invoke('check-last'),
  say: (id, t) => ipcRenderer.invoke('say', id, t), stop: () => ipcRenderer.send('stop'), fresh: (id) => ipcRenderer.send('fresh', id), onChat: (f) => ipcRenderer.on('chat', (e, m) => f(m)),
});
