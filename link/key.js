// Hands this laptop's own key for the Mac to the home screen, and closes. The laptop app locks that key in his key safe under its own
// name (JARVIS), so only something running under that name can open it. It goes over a private pipe to the home screen and nowhere else.
const { app, safeStorage } = require('electron'), path = require('path'), fs = require('fs'), os = require('os'), { encrypted } = require('./encrypted');
if (!encrypted()) app.commandLine.appendSwitch('password-store', 'basic');
app.setName('JARVIS'); app.setPath('userData', path.join(os.homedir(), '.cache/jarvis-os/key')); app.disableHardwareAcceleration();
app.whenReady().then(() => {
  let me = null; try { const d = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/JARVIS/link/link.json'), 'utf8')), priv = d.locked ? safeStorage.decryptString(Buffer.from(d.locked, 'base64')) : d.priv; if (priv && d.pub && d.mac && d.host) me = { priv, pub: d.pub, mac: d.mac, host: d.host }; } catch {}
  if (process.send) process.send({ me }, () => app.exit(0)); else app.exit(1);
});
