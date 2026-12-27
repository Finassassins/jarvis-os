// Opens the laptop app that the Mac sent (see home/maclink.js) and goes straight to the tool he pressed.
// That app has a control key of its own, so the Mac can say yes once and remember it (his choice, 27 Dec 2026). Here it only gets one while
// this drive is encrypted: then the key sits in his own locked key safe, on a drive that needs his password. On a drive that isn't
// encrypted there's no key at all, and his phone asks for Face ID every time.
const { app } = require('electron'), path = require('path'), fs = require('fs'), os = require('os'), { encrypted } = require('./encrypted');
const home = os.homedir(), dir = path.join(home, '.local/share/jarvis-laptop/app'), wanted = (l) => (l.find((a) => /^--open=[a-z0-9]{1,10}$/.test(a)) || '').slice(7);
if (!encrypted()) app.commandLine.appendSwitch('password-store', 'basic');
app.setName('JARVIS'); app.setPath('userData', path.join(home, '.config/JARVIS'));
app.setVersion(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version);
// What each tile opens. These go the same way as the app's own buttons, so they can do nothing a click couldn't.
const OPEN = { mac: { type: 'open', what: 'screen' }, pictures: { type: 'open', what: 'pics' }, '3d': { type: 'open', what: 'm3d' }, library: { type: 'open', what: 'nomad' }, maps: { type: 'open', what: 'map' }, ultron: { type: 'action', name: 'assistant', id: 'ultron' }, trading: 'desk' };
let win = null, turn = 0;
async function go(what) {
  if (!Object.hasOwn(OPEN, what)) return; const me = ++turn, m = OPEN[what];
  for (let i = 0; i < 120 && me === turn && win && !win.isDestroyed(); i++) {
    const f = win.webContents.mainFrame.frames.find((x) => /\/hud-index\.html$/.test(x.url.split('?')[0]));
    try {
      if (f && await f.executeJavaScript(`!!document.querySelector('#nav .lap') && parent.document.body.classList.contains('linked')`)) {
        await new Promise((r) => setTimeout(r, 700)); if (me !== turn) return;
        await f.executeJavaScript('parent.goHome(); 1');   // shut whatever was open first
        await new Promise((r) => setTimeout(r, 150));
        await f.executeJavaScript(m === 'desk' ? `window.hud.event({ type: 'open-desk' }); 1` : `parent.postMessage({ hud: ${JSON.stringify(m)} }, '*'); 1`); return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
}
app.on('browser-window-created', (e, w) => { if (!win) { win = w; w.webContents.once('did-finish-load', () => go(wanted(process.argv))); w.on('closed', () => { win = null; }); } });
app.on('second-instance', (e, argv) => go(wanted(argv)));
require(path.join(dir, 'main.js'));
