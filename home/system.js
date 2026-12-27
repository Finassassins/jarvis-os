// What the home screen knows about the laptop. Everything here only looks; the few things that act are listed in ACTIONS.
const fs = require('fs'), path = require('path'), net = require('net'), os = require('os'), { execFile, spawn } = require('child_process');
const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const run = (cmd, args, ms = 4000) => new Promise((ok) => execFile(cmd, args, { timeout: ms }, (e, out) => ok({ ok: !e, out: String(out || '').trim() })));

function battery(root = '/sys/class/power_supply') {
  let names = []; try { names = fs.readdirSync(root).filter((n) => n.startsWith('BAT')); } catch {}
  if (!names.length) return null;
  const d = path.join(root, names[0]), limit = Number(read(path.join(d, 'charge_control_end_threshold')) || 100);
  return { percent: Number(read(path.join(d, 'capacity')) || 0), status: read(path.join(d, 'status')), limit };
}
async function wifi() {
  const r = await run('nmcli', ['-t', '-f', 'TYPE,STATE', 'device']);
  if (!r.ok) return 'unknown';
  const up = r.out.split('\n').filter((l) => /:connected$/.test(l));
  return up.some((l) => l.startsWith('wifi:')) ? 'wifi' : up.some((l) => l.startsWith('ethernet:')) ? 'cable' : 'off';
}
const keyboard = (root = '/sys/class/leds') => { const b = read(path.join(root, 'asus::kbd_backlight', 'brightness')); return b === '' ? null : Number(b) > 0; };

// The Mac: the link app keeps its last address. Only that is read, never its key.
const linkFile = () => path.join(os.homedir(), '.config', 'JARVIS', 'link', 'link.json');
function macAddress(file = linkFile()) { try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return d.mac && typeof d.host === 'string' ? d.host : ''; } catch { return ''; } }
const reach = (host, port = 8495, ms = 2500) => new Promise((ok) => {
  if (!host) return ok(false);
  const s = net.connect({ host, port }), end = (v) => { s.destroy(); ok(v); };
  s.setTimeout(ms, () => end(false)); s.on('connect', () => end(true)); s.on('error', () => end(false));
});

const claudePath = () => [path.join(os.homedir(), '.local/bin/claude'), '/usr/local/bin/claude'].find((f) => { try { fs.accessSync(f, fs.constants.X_OK); return true; } catch { return false; } }) || '';
const linkApp = () => { const d = path.join(os.homedir(), '.local/share/jarvis-laptop/app'); return fs.existsSync(path.join(d, 'main.js')) ? d : ''; };
/** The user's own links (such as the Sweep Book) stay on the laptop, not in the project. */
function links(file = path.join(os.homedir(), '.config/jarvis-os/links.json')) {
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')), out = {}; for (const [k, v] of Object.entries(d)) if (/^https:\/\//.test(v)) out[k] = v; return out; } catch { return {}; }
}

/** The first name on this login, such as "Sam Smith" -> "Sam". */
function firstName(passwd = read('/etc/passwd'), user = os.userInfo().username) { const l = passwd.split('\n').map((x) => x.split(':')).find((x) => x[0] === user), full = ((l && l[4]) || '').split(',')[0].trim(); return (full || user).split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase()); }

/** What the updater last said. It works by itself as a system service; this only reads its note. */
function update(file = '/run/jarvis-os/update.json') {
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return ['current', 'available', 'installing', 'ready', 'offline', 'refused', 'failed'].includes(d.state) ? { state: d.state, text: String(d.text).slice(0, 200), version: Number(d.new) || 0 } : null; } catch { return null; }
}
const updater = (what) => start('systemctl', ['start', '--no-block', '--no-ask-password', `jarvis-os-update@${what}.service`]);

const start = (cmd, args = []) => new Promise((ok) => { const p = spawn(cmd, args, { detached: true, stdio: 'ignore' }); p.on('error', () => ok(false)); p.on('spawn', () => { p.unref(); ok(true); }); });
const ACTIONS = {
  steam: () => start('steam'), web: () => start('xdg-open', ['https://www.google.com']), files: () => start('nautilus', ['--new-window']), settings: () => start('gnome-control-center'),
  mac: () => (linkApp() ? start(process.execPath, [linkApp()]) : Promise.resolve(false)),
  signin: () => start('ptyxis', ['--new-window', '--', '/usr/libexec/jarvis-os/set-up-claude']),
  sweep: () => (links().sweep ? start('xdg-open', [links().sweep]) : Promise.resolve(false)),
  check: () => updater('check'), install: () => updater('install'),
  lock: () => start('loginctl', ['lock-session']), off: () => start('systemctl', ['poweroff']), restart: () => start('systemctl', ['reboot']),
};
async function status() {
  const host = macAddress(), [net, mac] = await Promise.all([wifi(), reach(host)]);
  return { battery: battery(), net, keyboard: keyboard(), mac, macLinked: !!host, hasLink: !!linkApp(), hasClaude: !!claudePath(), hasSweep: !!links().sweep, name: firstName(), update: update() };
}
module.exports = { status, ACTIONS, battery, keyboard, macAddress, reach, claudePath, links, firstName, update };
