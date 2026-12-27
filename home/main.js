const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('path'), sys = require('./system'), { Brain } = require('./brain'), { list } = require('./assistants'), { Linker, find, load, places } = require('./maclink');
app.setName('jarvis-home');
const PICTURE = process.env.JARVIS_HOME_PICTURE || '';   // used by the tests: save a picture of the screen, then close
if (!app.requestSingleInstanceLock()) app.quit();
let win = null; const tell = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((w, p, ok) => ok(false));
  win = new BrowserWindow({ width: 1440, height: 900, fullscreen: !PICTURE, frame: false, backgroundColor: '#090D12', title: 'Jarvis', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
  const brain = new Brain({ claude: sys.claudePath, on: (m) => tell('chat', m) });
  const mine = (e) => e.senderFrame === win.webContents.mainFrame;
  ipcMain.handle('assistants', (e) => (mine(e) ? list.map(({ id, name, color, tier, where }) => ({ id, name, color, tier, where })) : []));
  ipcMain.handle('status', (e) => (mine(e) ? sys.status() : null));
  ipcMain.handle('act', (e, what) => (mine(e) && Object.hasOwn(sys.ACTIONS, what) ? sys.ACTIONS[what]() : false));
  ipcMain.handle('say', (e, id, text) => mine(e) && brain.say(String(id), text));
  // Linking to the Mac. One go at a time, and only when he presses the button.
  let linker = null, looking = 0; const tellLink = (state, x = {}) => tell('link', { state, ...x });
  const endLink = () => { looking++; const l = linker; linker = null; if (l) l.stop(''); };
  ipcMain.handle('link', async (e) => {
    if (!mine(e)) return; endLink(); const me = looking; tellLink('looking');
    const got = await find({ last: load(places().link).host }); if (me !== looking) return; if (!got.length) return tellLink('stopped', { why: 'I can’t find the Mac. Check it’s on, Jarvis is open on it, and both are on the same home Wi-Fi.' });
    const l = linker = new Linker({ host: got[0], on: (s, x) => { if (linker !== l) return; if (s === 'stopped' || s === 'done') linker = null; tellLink(s, x); } }).start();
  });
  ipcMain.on('link-same', (e, same) => { if (mine(e) && linker) linker.confirm(same === true); }); ipcMain.on('link-stop', (e) => { if (mine(e)) endLink(); });
  ipcMain.on('stop', () => brain.stop()); ipcMain.on('fresh', (e, id) => brain.fresh(String(id)));
  // Look for an update shortly after log-in, then a few times a day. Looking never installs anything.
  if (!PICTURE) { setTimeout(sys.ACTIONS.check, 60000); setInterval(sys.ACTIONS.check, 6 * 3600000); }
  win.loadFile('index.html');
  if (PICTURE) setTimeout(async () => { require('fs').writeFileSync(PICTURE, (await win.webContents.capturePage()).toPNG()); app.exit(0); }, 3000);
});
app.on('window-all-closed', () => app.quit());
