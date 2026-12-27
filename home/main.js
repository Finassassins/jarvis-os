const { app, BrowserWindow, ipcMain, session, Notification } = require('electron');
const path = require('path'), sys = require('./system'), { Brain } = require('./brain'), { list } = require('./assistants'), { Linker, find, load, places } = require('./maclink'), { Talk } = require('./talk'), { Vision } = require('./vision'), parts = require('./parts'), checkup = require('./checkup');
app.setName('jarvis-home');
const PICTURE = process.env.JARVIS_HOME_PICTURE || '';   // used by the tests: save a picture of the screen, then close
if (!app.requestSingleInstanceLock()) app.quit();
let win = null; const tell = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(() => {
  // The microphone, for the home screen only, and only while the voice is on. Never the camera, and nothing else.
  let micUntil = 0;   // the check-up's microphone test, a few seconds at a time
  const micOnly = (w, p, d) => p === 'media' && !!win && w === win.webContents && (talk.mic || Date.now() < micUntil) && (d.mediaTypes ? d.mediaTypes.length > 0 && d.mediaTypes.every((t) => t === 'audio') : d.mediaType === 'audio');
  session.defaultSession.setPermissionRequestHandler((w, p, ok, d) => ok(micOnly(w, p, d || {}))); session.defaultSession.setPermissionCheckHandler((w, p, o, d) => micOnly(w, p, d || {}));
  win = new BrowserWindow({ width: 1440, height: 900, fullscreen: !PICTURE, frame: false, backgroundColor: '#090D12', title: 'Jarvis', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  let talk = null; const said = (m) => { tell('chat', m); if (talk) talk.chat(m); };
  const brain = new Brain({ claude: sys.claudePath, on: said });
  const vision = new Vision({ on: said, act: (w) => (Object.hasOwn(sys.ACTIONS, w) ? sys.ACTIONS[w]() : false), facts: async () => { const b = sys.battery(); return b ? `The battery is at ${b.percent}% (${b.status.toLowerCase()}).` : ''; },
    ring: (label) => { new Notification({ title: 'Time’s up', body: label || 'Your timer has finished.' }).show(); tell('voice', { t: 'ring', label }); } });
  const quiet = () => { brain.stop(); vision.stop(); }; talk = new Talk({ on: (m) => tell('voice', m), stop: quiet });
  const mine = (e) => e.senderFrame === win.webContents.mainFrame;
  ipcMain.handle('assistants', (e) => (mine(e) ? list.map(({ id, name, color, tier, where }) => ({ id, name, color, tier, where })) : []));
  ipcMain.handle('check', (e, id) => (mine(e) ? checkup.one(String(id)) : null)); ipcMain.handle('check-light', (e) => (mine(e) ? checkup.light() : false)); ipcMain.handle('check-keep', (e, all) => (mine(e) ? checkup.keep(all) : null)); ipcMain.handle('check-last', (e) => (mine(e) ? { auto: checkup.AUTO, hand: checkup.HAND, last: checkup.last() } : null));
  ipcMain.handle('check-mic', (e) => { if (mine(e)) micUntil = Date.now() + 8000; });
  let getting = null;   // fetching Vision's model
  ipcMain.handle('status', async (e) => (mine(e) ? { ...await sys.status(), voice: talk.view(), vision: { ready: vision.ready(), getting, bytes: parts.total('vision') } } : null));
  ipcMain.handle('voice', (e, on) => { if (mine(e)) talk.turnOn(on === true); }); ipcMain.on('sound', (e, x) => { if (mine(e)) talk.hear(x); }); ipcMain.on('played', (e, t) => { if (mine(e)) talk.played(t); }); ipcMain.on('tell', (e, t) => { if (mine(e)) talk.tell(t); });
  ipcMain.handle('get-vision', async (e) => { if (!mine(e) || getting !== null) return; getting = 0; let at = 0; const on = (x) => tell('part', x); try { await parts.get('vision', (d, all) => { getting = d / all; if (Date.now() - at > 500) { at = Date.now(); on({ part: getting }); } }); on({ done: true }); } catch (x) { on({ why: x.message }); } finally { getting = null; } });
  ipcMain.handle('act', (e, what) => (mine(e) && Object.hasOwn(sys.ACTIONS, what) ? sys.ACTIONS[what]() : false));
  ipcMain.handle('say', (e, id, text) => { if (!mine(e)) return false; talk.began(); return id === 'vision' ? vision.say(text) : brain.say(String(id), text); });
  // Linking to the Mac. One go at a time, and only when he presses the button.
  let linker = null, looking = 0; const tellLink = (state, x = {}) => tell('link', { state, ...x });
  const endLink = () => { looking++; const l = linker; linker = null; if (l) l.stop(''); };
  ipcMain.handle('link', async (e) => {
    if (!mine(e)) return; endLink(); const me = looking; tellLink('looking');
    const got = await find({ last: load(places().link).host }); if (me !== looking) return; if (!got.length) return tellLink('stopped', { why: 'I can’t find the Mac. Check it’s on, Jarvis is open on it, and both are on the same home Wi-Fi.' });
    const l = linker = new Linker({ host: got[0], on: (s, x) => { if (linker !== l) return; if (s === 'stopped' || s === 'done') linker = null; tellLink(s, x); } }).start();
  });
  ipcMain.on('link-same', (e, same) => { if (mine(e) && linker) linker.confirm(same === true); }); ipcMain.on('link-stop', (e) => { if (mine(e)) endLink(); });
  ipcMain.on('stop', quiet); ipcMain.on('fresh', (e, id) => (id === 'vision' ? vision.fresh() : brain.fresh(String(id))));
  app.on('will-quit', () => { vision.end(); talk.end(); }); win.webContents.once('did-finish-load', () => { if (!PICTURE) { talk.watchLock(); talk.begin(); } });
  // Look for an update shortly after log-in, then a few times a day. Looking never installs anything.
  if (!PICTURE) { setTimeout(sys.ACTIONS.check, 60000); setInterval(sys.ACTIONS.check, 6 * 3600000); }
  win.loadFile('index.html');
  if (PICTURE) setTimeout(async () => { require('fs').writeFileSync(PICTURE, (await win.webContents.capturePage()).toPNG()); app.exit(0); }, 3000);
});
app.on('window-all-closed', () => app.quit());
