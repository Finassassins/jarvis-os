const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('os', {
  assistants: () => ipcRenderer.invoke('assistants'), status: () => ipcRenderer.invoke('status'), act: (w) => ipcRenderer.invoke('act', String(w)),
  link: () => ipcRenderer.invoke('link'), linkSame: (yes) => ipcRenderer.send('link-same', yes === true), linkStop: () => ipcRenderer.send('link-stop'), onLink: (f) => ipcRenderer.on('link', (e, m) => f(m)),
  voice: (on) => ipcRenderer.invoke('voice', on === true), sound: (x) => ipcRenderer.send('sound', x), played: (t) => ipcRenderer.send('played', t), tell: (t) => ipcRenderer.send('tell', String(t)), onVoice: (f) => ipcRenderer.on('voice', (e, m) => f(m)), getVision: () => ipcRenderer.invoke('get-vision'), onPart: (f) => ipcRenderer.on('part', (e, m) => f(m)),
  check: (id) => ipcRenderer.invoke('check', id), checkLight: () => ipcRenderer.invoke('check-light'), checkMic: () => ipcRenderer.invoke('check-mic'), checkKeep: (all) => ipcRenderer.invoke('check-keep', all), checkLast: () => ipcRenderer.invoke('check-last'),
  files: () => ipcRenderer.invoke('files'), sendFiles: () => ipcRenderer.invoke('send-files'), dropFiles: (l) => ipcRenderer.invoke('drop-files', [...l].map((f) => webUtils.getPathForFile(f)).filter(Boolean)), fetchFile: (n) => ipcRenderer.invoke('fetch-file', String(n)), onFiles: (f) => ipcRenderer.on('files', (e, m) => f(m)),
  backup: () => ipcRenderer.invoke('backup'), backupSet: (p) => ipcRenderer.invoke('backup-set', String(p)), backupNow: () => ipcRenderer.invoke('backup-now'), backupBring: (n, p) => ipcRenderer.invoke('backup-bring', String(n), String(p)), onBackup: (f) => ipcRenderer.on('backup', (e, m) => f(m)),
  problems: () => ipcRenderer.invoke('problems'), problem: (t) => ipcRenderer.invoke('problem', String(t)), look: (id) => ipcRenderer.invoke('look', String(id)), fix: (id) => ipcRenderer.invoke('fix', String(id)), report: () => ipcRenderer.invoke('report'),
  game: (on) => ipcRenderer.invoke('game', on === true), intro: () => ipcRenderer.invoke('intro'),
  say: (id, t) => ipcRenderer.invoke('say', id, t), stop: () => ipcRenderer.send('stop'), fresh: (id) => ipcRenderer.send('fresh', id), onChat: (f) => ipcRenderer.on('chat', (e, m) => f(m)),
});
