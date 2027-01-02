// What the home screen knows about the laptop. Everything here only looks; the few things that act are listed in ACTIONS.
const fs = require('fs'), path = require('path'), net = require('net'), os = require('os'), { execFile, spawn } = require('child_process'), M = require('./maclink');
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
/** Is Claude signed in? Asked again every few seconds until it is, then only now and then. */
let signed = { at: 0, in: false };
async function signedIn(bin = claudePath(), now = Date.now()) {
  if (!bin) return false; if (now - signed.at < (signed.in ? 600000 : 10000)) return signed.in;
  const r = await run(bin, ['auth', 'status'], 15000); signed = { at: now, in: r.ok || /"loggedIn":\s*true/.test(r.out) }; return signed.in;
}
const linkApp = () => { const d = path.join(os.homedir(), '.local/share/jarvis-laptop/app'); return fs.existsSync(path.join(d, 'main.js')) ? d : ''; };
/** The user's own links (such as the Sweep Book) stay on the laptop, not in the project. If he hasn't added one, his brain note about the book says which is the real one. */
function links(file = path.join(os.homedir(), '.config/jarvis-os/links.json'), note = path.join(os.homedir(), 'Jarvis Brain/Sweep Book.md')) {
  const out = {}; try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); for (const [k, v] of Object.entries(d)) if (/^https:\/\//.test(v)) out[k] = v; } catch {}
  if (!out.sweep) { const m = read(note).match(/\breal book: (https:\/\/claude\.ai\/artifact\/[A-Za-z0-9-]{8,60})(?![A-Za-z0-9-])/); if (m) out.sweep = m[1]; } return out;
}

/** The first name on this login, such as "Sam Smith" -> "Sam". */
function firstName(passwd = read('/etc/passwd'), user = os.userInfo().username) { const l = passwd.split('\n').map((x) => x.split(':')).find((x) => x[0] === user), full = ((l && l[4]) || '').split(',')[0].trim(); return (full || user).split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase()); }

/** What the updater last said. It works by itself as a system service; this only reads its note. */
function update(file = '/run/jarvis-os/update.json') {
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return ['current', 'available', 'installing', 'ready', 'offline', 'refused', 'failed'].includes(d.state) ? { state: d.state, text: String(d.text).slice(0, 200), version: Number(d.new) || 0 } : null; } catch { return null; }
}
const updater = (what) => start('systemctl', ['start', '--no-block', '--no-ask-password', `jarvis-os-update@${what}.service`]);

/** Which system the laptop starts first, read from its own start-up list: true for this drive, false for another, null if it doesn't say. */
function first(dir = '/sys/firmware/efi/efivars') { const g = (n) => { try { const b = fs.readFileSync(path.join(dir, `${n}-8be4df61-93ca-11d2-aa0d-00e098032b8c`)); return b.length >= 6 ? b.readUInt16LE(4) : null; } catch { return null; } }, here = g('BootCurrent'), top = g('BootOrder'); return here === null || top === null ? null : here === top; }
/** Asks the one small service that may change what starts next, and waits for its answer. */
const startUp = async (what) => (await run('systemctl', ['start', '--no-ask-password', `jarvis-os-start-up@${what}.service`], 20000)).ok;
const start = (cmd, args = []) => new Promise((ok) => { const p = spawn(cmd, args, { detached: true, stdio: 'ignore' }); p.on('error', () => ok(false)); p.on('spawn', () => { p.unref(); ok(true); }); });
const reportFile = () => path.join(os.homedir(), 'Jarvis OS report.txt');
/** The next few hours, in a few words, from the Mac's own weather page. */
function outside(w, now = new Date()) { try { const h = w.hours.filter((x) => { const d = new Date(x.t) - now; return d > -3600000 && d < 6 * 3600000; }); if (!h.length || !Number.isFinite(h[0].temp)) return null; const wet = h.find((x) => x.rain >= 50); const d = (w.days || [])[0]; const n = (v) => (Number.isFinite(v) ? v : 0), at = (v) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : ''), hours = w.hours.filter((x) => at(x.t) && Number.isFinite(x.temp) && new Date(x.t) - now > -3600000).slice(0, 12).map((x) => ({ t: x.t, temp: x.temp, rain: n(x.rain), code: n(x.code), gust: n(x.gust) })), today = (h[0].t || '').slice(0, 10), days = (w.days || []).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.d) && x.d >= today).slice(0, 3).map((x) => ({ d: x.d, hi: n(x.hi), lo: n(x.lo), rain: n(x.rain), code: n(x.code), sunrise: at(x.sunrise), sunset: at(x.sunset) })); return { hours, days, temp: h[0].temp, more: d && Number.isFinite(d.hi) ? `Today between ${d.lo}° and ${d.hi}°, ${d.rain}% chance of rain.` : '', text: `${h[0].temp}° outside${!wet ? '' : wet === h[0] ? ', and rain' : `, rain likely from ${new Date(wet.t).toLocaleTimeString('en-GB', { hour: 'numeric', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, a) => a.toLowerCase() + 'm')}`}.` }; } catch { return null; } }
const LINK = process.env.JARVIS_LINK_DIR || path.join(__dirname, '..', 'link');   // see link/main.js
const ACTIONS = {
  steam: () => start('steam'), web: () => start('xdg-open', ['https://www.google.com']), files: () => start('nautilus', ['--new-window']), settings: () => start('gnome-control-center'),
  // Tiles that live on the Mac open its laptop app at the right tool.
  ...Object.fromEntries(['mac', 'pictures', '3d', 'library', 'maps', 'trading', 'ultron'].map((t) => [t, () => (linkApp() ? start(process.execPath, [LINK, `--open=${t}`]) : Promise.resolve(false))])),
  inbox: () => { const d = path.join(os.homedir(), 'From Mac'); fs.mkdirSync(d, { recursive: true }); return start('nautilus', ['--new-window', d]); }, report: () => start('xdg-open', [reportFile()]),
  signin: () => start('ptyxis', ['--new-window', '--', '/usr/libexec/jarvis-os/set-up-claude']),
  sweep: () => (links().sweep ? start('firefox', ['--new-window', links().sweep]) : Promise.resolve(false)),
  check: () => updater('check'), install: () => updater('install'),
  sleep: () => start('systemctl', ['suspend']),
  lock: () => start('loginctl', ['lock-session']), off: () => start('systemctl', ['poweroff']), restart: () => start('systemctl', ['reboot']),
  // Straight back here, or straight into Windows: the laptop is told once, for this restart only. False means it wouldn't, and nothing has restarted.
  again: async () => (await startUp('next')) && start('systemctl', ['reboot']), towindows: async () => (await startUp('windows')) && start('systemctl', ['reboot']),
  first: async () => (await startUp('first')) && first() === true, undofirst: async () => (await startUp('undo')) && first() === false,
};
/** The router can give the Mac a new address, or start using a whole new set. If the Mac stops answering, look for it again by ourselves, at most
 *  every three minutes: always on the same set of addresses, and on a new set only on the Wi-Fi the Mac was last seen from, so nobody else's
 *  network is ever searched. Whatever answers still has to prove it's his Mac before this laptop says a word to it. */
const homeFile = () => path.join(os.homedir(), '.config', 'jarvis-os', 'mac-wifi.json');
async function wifiName() { const l = (await run('nmcli', ['-t', '-f', 'TYPE,STATE,CONNECTION', 'device'])).out.split('\n').find((x) => x.startsWith('wifi:connected:')); return l ? l.slice(15) : ''; }
let seenOn = null;
/** The Mac answered: this Wi-Fi is home. Written only when it changes. */
async function atHome(name) { const n = name === undefined ? await wifiName() : name; if (!n || n === seenOn) return; seenOn = n; fs.mkdirSync(path.dirname(homeFile()), { recursive: true }); fs.writeFileSync(homeFile(), JSON.stringify({ names: [n, ...homeNames().filter((x) => x !== n)].slice(0, 4) }), { mode: 0o600 }); }   // a home often has two names, one ending 5G
const homeNames = () => { try { return JSON.parse(fs.readFileSync(homeFile(), 'utf8')).names.filter((x) => typeof x === 'string' && x); } catch { return []; } };
let lookedAt = 0;
async function moved(host, now = Date.now(), name) {
  if (now - lookedAt < 180000) return false; lookedAt = now;
  const all = M.mine(), here = name === undefined ? await wifiName() : name, home = homeNames();
  // A laptop linked before this was kept has no home Wi-Fi written down, so the first search is allowed.
  const near = here && (!home.length || home.includes(here)) ? all : all.filter((a) => a.replace(/\d+$/, '') === host.replace(/\d+$/, '')); if (!near.length) return false;
  const [at] = await M.find({ near }); if (!at || at === host || macAddress() !== host) return false;
  return moveTo(at);
}
/** Remember where the Mac lives now. Only the address changes, never which Mac it is, so a stranger answering there still gets nothing. */
function moveTo(at, f = linkFile()) { const d = M.load(f); if (!d.mac) return false; d.host = at; fs.writeFileSync(f + '.new', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(f + '.new', f); return true; }
/** A PlayStation controller's own battery, plugged in or over Bluetooth. */
function pad(root = '/sys/class/power_supply') { let l = []; try { l = fs.readdirSync(root).filter((n) => /^ps-controller-battery-/.test(n)); } catch {} for (const n of l) { const p = Number(read(path.join(root, n, 'capacity')).trim()), s = read(path.join(root, n, 'status')).trim(); if (Number.isFinite(p) && p >= 0 && p <= 100 && s) return { percent: p, charging: s === 'Charging' || s === 'Full' }; } return null; }
/** Is battery saver on? Either the desktop's own switch or the laptop's quiet setting, but only when it's really running on the battery:
 *  quiet fans with the charger in is just him wanting quiet fans, and nothing needs to stop moving for that. */
async function saver(now = require('./game').current(), b = battery()) { return (!b || b.status === 'Discharging') && ( /quiet|low-power|cool/.test(now) || (await run('powerprofilesctl', ['get'])).out === 'power-saver'); }
async function status() {
  const host = macAddress(), [net, mac, inn, save] = await Promise.all([wifi(), reach(host), signedIn(), saver()]); if (host && !mac) moved(host).catch(() => {}); else if (mac) atHome().catch(() => {});
  return { pad: pad(), battery: battery(), saver: save, net, keyboard: keyboard(), mac, macLinked: !!host, hasLink: !!linkApp(), hasClaude: inn, hasSweep: !!links().sweep, first: first(), name: firstName(), update: update() };
}
const TELLY = { iplayer: 'https://www.bbc.co.uk/iplayer', c4: 'https://www.channel4.com', prime: 'https://www.primevideo.com', youtube: 'https://www.youtube.com' }, watch = (id) => (Object.hasOwn(TELLY, id) ? start('firefox', ['--new-window', TELLY[id]]) : Promise.resolve(false));
module.exports = { first, start, watch, pad, saver, reportFile, outside, status, ACTIONS, battery, keyboard, macAddress, moveTo, moved, atHome, reach, claudePath, links, firstName, update, signedIn };
