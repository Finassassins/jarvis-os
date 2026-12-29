// The laptop check-up: does everything on this laptop really work with Jarvis OS? The parts here only look. The ones that need his eyes
// or ears are in home.js. Every answer is kept on the laptop, with nothing private in it (no network names, no serial numbers).
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process'), { encrypted } = require('../link/encrypted');
const run = (c, a, ms = 8000) => new Promise((ok) => execFile(c, a, { timeout: ms, env: { ...process.env, LC_ALL: 'C' } }, (e, o, x) => ok({ ok: !e, out: String(o || '').trim(), err: String(x || '').trim() })));
const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const FILE = () => path.join(os.homedir(), '.local/share/jarvis-os/check-up.json');
const good = (text) => ({ ok: true, text }), bad = (text, fix = '') => ({ ok: false, text, fix }), unsure = (text) => ({ ok: null, text });

/** The drives built into the laptop, leaving out the one Jarvis OS runs from. */
function inside(sys = '/sys/block', ours = []) { let l = []; try { l = fs.readdirSync(sys); } catch {} return l.filter((n) => (/^nvme\d+n\d+$/.test(n) || (/^sd[a-z]+$/.test(n) && !/\/usb\d/.test(real(path.join(sys, n))))) && !ours.includes(n)); }
const real = (p) => { try { return fs.realpathSync(p); } catch { return ''; } };
/** Is every part of it read-only? */
const shut = (n, sys = '/sys/block') => { const d = path.join(sys, n), parts = fs.readdirSync(d).filter((x) => x.startsWith(n)); return read(path.join(d, 'ro')) === '1' && parts.every((p) => read(path.join(d, p, 'ro')) === '1'); };
async function ours() { const s = await run('findmnt', ['-nvo', 'SOURCE', '-T', os.homedir()]); return s.ok ? (await run('lsblk', ['-snrpo', 'NAME,TYPE,TRAN', s.out])).out.split('\n').map((l) => l.split(' ')).filter((l) => l[1] === 'disk').map((l) => ({ name: path.basename(l[0]), usb: l[2] === 'usb' })) : []; }

const CHECKS = {
  async windows() {
    const l = inside('/sys/block', (await ours()).map((d) => d.name)); if (!l.length) return unsure('I can’t see a drive inside the laptop.');
    const open = l.filter((n) => !shut(n)), m = read('/proc/mounts').split('\n').some((x) => l.some((n) => x.startsWith('/dev/' + n)));
    return open.length || m ? bad('The Windows drive is NOT locked.', 'Turn the laptop off now and tell Claude.') : good('Locked. Jarvis OS can’t write to it.');
  },
  async drive() { const d = await ours(); if (!encrypted()) return bad('This drive is not encrypted.', 'Stop here and tell Claude.'); return d.length && d.every((x) => x.usb) ? good('Encrypted, and running from USB.') : unsure('Encrypted, but it doesn’t look like a USB drive.'); },
  /** Asks the laptop itself (one byte in its own settings), and never says "off" just because a question wasn't answered. */
  async secure(root = '/sys/firmware/efi/efivars') {
    let b = null; try { const d = fs.readFileSync(path.join(root, 'SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c')); if (d.length === 5) b = d[4]; } catch {}
    if (b === null) return { ok: null, text: 'I couldn’t read whether Secure Boot is on.', fix: 'Tell Claude.' }; if (b !== 1) return bad('Secure Boot is switched off in the laptop’s own settings.', 'Jarvis OS still works. Don’t change it yourself yet. Tell Claude.');
    if (/validation is disabled/i.test((await run('mokutil', ['--sb-state'])).out)) return bad('Secure Boot is on, but its checks are switched off for this drive.', 'Tell Claude.');
    return (await run('findmnt', ['-no', 'OPTIONS', '/sys/firmware/efi/efivars'])).out.split(',').includes('ro') ? good('Secure Boot is on, and the laptop’s own settings are locked.') : bad('Secure Boot is on, but the laptop’s own settings aren’t locked.', 'Tell Claude.');
  },
  async speed() {
    const f = path.join(path.dirname(FILE()), 'speed-test'), rate = (x) => { const m = /([\d.]+) (k|M|G)B\/s/.exec(x.err); return m ? Math.round(m[1] * { k: 0.001, M: 1, G: 1000 }[m[2]]) : 0; }; fs.mkdirSync(path.dirname(f), { recursive: true });
    try { const w = await run('dd', ['if=/dev/urandom', `of=${f}`, 'bs=4M', 'count=96', 'conv=fsync'], 90000); if (!w.ok) return unsure('I couldn’t test the speed.'); const r = await run('dd', [`if=${f}`, 'of=/dev/null', 'bs=4M', 'iflag=direct'], 90000), n = rate(r); if (!n) return unsure('I couldn’t test the speed.');
      return n >= 300 ? good(`Fast: ${n} MB a second.`) : bad(`Slow: ${n} MB a second.`, n < 60 ? 'It’s in a slow port or on a slow cable. Turn the laptop off, then try another port and the cable that came with the drive.' : 'It works, but another port or cable may be quicker.'); } finally { fs.rmSync(f, { force: true }); }
  },
  async graphics() { const n = await run('nvidia-smi', ['--query-gpu=name,driver_version', '--format=csv,noheader']); return n.ok && n.out ? good(`${n.out.split('\n')[0].replace(', ', ', driver ')}.`) : bad('The Nvidia graphics card isn’t working yet.', 'Games would be slow. Tell Claude.'); },
  async wifi() { const d = await run('nmcli', ['-t', '-f', 'TYPE,STATE', 'device']), have = /^wifi:/m.test(d.out), on = /^wifi:connected$/m.test(d.out); if (!have) return bad('I can’t find the Wi-Fi.', 'Tell Claude.'); if (!on) return bad('Wi-Fi works but isn’t connected.', 'Open Settings, Wi-Fi, and join your network.'); const s = Number(((await run('nmcli', ['-t', '-f', 'ACTIVE,SIGNAL', 'device', 'wifi'])).out.split('\n').find((l) => l.startsWith('yes:')) || '').split(':')[1]); return good(s ? `Connected. Signal ${s}%.` : 'Connected.'); },
  /** Tries for real, at two unrelated places. Nothing about him is sent, only the request itself. */
  async internet() { const go = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store' }); if (!r.ok) throw new Error('no'); }; try { await Promise.any(['https://fedoraproject.org/static/hotspot.txt', 'https://www.google.com/generate_204'].map(go)); return good('Working.'); } catch { return bad('No internet.', 'Check the Wi-Fi above.'); } },
  async bluetooth() { const b = await run('bluetoothctl', ['show']); return /Powered: yes/.test(b.out) ? good('On, ready for your PS5 controller.') : /Powered: no/.test(b.out) ? bad('Off.', 'Open Settings, Bluetooth, and switch it on.') : bad('I can’t find the Bluetooth.', 'Tell Claude.'); },
  async charge() { const b = require('./system').battery(); return !b ? unsure('I can’t see a battery.') : b.limit === 80 ? good(`Stops at 80%. It’s at ${b.percent}% now.`) : bad(`The limit is ${b.limit}%, not 80%.`, 'Tell Claude.'); },
  async faults() { const f = (await run('systemctl', ['--failed', '--no-legend', '--plain'])).out.split('\n').filter(Boolean).map((l) => l.split(/\s+/)[0]); return f.length ? bad(`${f.length} part${f.length > 1 ? 's' : ''} didn’t start: ${f.slice(0, 4).join(', ')}.`, 'Jarvis OS still works. Tell Claude.') : good('Everything started properly.'); },
};
const AUTO = Object.keys(CHECKS), HAND = ['screen', 'light', 'sound', 'mic', 'controller', 'sleep'];
async function one(id, ...a) { if (!Object.hasOwn(CHECKS, id)) return null; try { return await CHECKS[id](...a); } catch { return unsure('I couldn’t check this.'); } }
/** The cyan light, set again, so he can look at the keyboard and say. */
const light = async () => (await run('asusctl', ['aura', 'effect', 'static', '-c', '00e5ff'])).ok || (await run('asusctl', ['aura', 'static', '-c', '00e5ff'])).ok;
/** Keeps his results: only the names above, only yes, no or not sure, and short words. */
function keep(all, version = read('/usr/lib/jarvis-os/version').replace(/\D/g, ''), file = FILE()) {
  const items = {}; for (const id of [...AUTO, ...HAND]) { const x = all && all[id]; if (x && [true, false, null].includes(x.ok)) items[id] = { ok: x.ok, text: String(x.text || '').slice(0, 200), ...(x.fix ? { fix: String(x.fix).slice(0, 200) } : {}) }; }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), version, items }, null, 1), { mode: 0o600 }); return last(file);
}
function last(file = FILE()) { try { const d = JSON.parse(fs.readFileSync(file, 'utf8')), v = Object.values(d.items); return { at: d.at, items: d.items, done: [...AUTO, ...HAND].every((id) => d.items[id]), bad: v.filter((x) => x.ok === false).length }; } catch { return null; } }
module.exports = { AUTO, HAND, one, light, keep, last, inside, shut };
