// Game mode: full power and fans, no pop-ups, and the assistants' memory given back. Everything goes back as it was afterwards, and also at
// the next log-in if the laptop was turned off part way through a game.
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');
const run = (c, a) => new Promise((ok) => execFile(c, a, { timeout: 8000 }, (e, o) => ok({ ok: !e, out: String(o || '').trim() }))), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NOW = process.env.JARVIS_POWER || '/sys/firmware/acpi/platform_profile', current = () => { try { return fs.readFileSync(NOW, 'utf8').trim(); } catch { return ''; } };
/** quiet, balanced or performance. True only if the laptop itself says it changed. */
async function profile(want, go = run) {
  const is = () => { const c = current(); return want === 'quiet' ? /quiet|low-power|cool/.test(c) : c === want; }, A = { quiet: ['Quiet', 'LowPower'], balanced: ['Balanced'], performance: ['Performance'] }[want]; if (!A) return false;
  for (const [c, a] of [...A.map((x) => ['asusctl', ['profile', 'set', x]]), ['powerprofilesctl', ['set', want === 'quiet' ? 'power-saver' : want]]]) { await go(c, a); for (let i = 0; i < 4; i++) { if (is()) return true; await wait(400); } } return false;
}
const BOOT = () => { try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { return ''; } };
const BANNERS = ['org.gnome.desktop.notifications', 'show-banners'];
class Game {
  constructor({ rest = () => {}, voice = () => false, setVoice = () => {}, file = path.join(os.homedir(), '.local/share/jarvis-os/game-mode.json'), go = run, power = profile }) { Object.assign(this, { rest, voice, setVoice, file, go, power }); }
  get was() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }
  get on() { return !!this.was; }
  /** Left on from before the laptop was turned off? Put everything back. */
  async tidy() { const w = this.was; if (w && w.boot !== BOOT()) await this.stop(); }
  async start() {
    if (this.on) return { on: true }; const was = { power: current(), banners: (await this.go('gsettings', ['get', ...BANNERS])).out !== 'false', voice: this.voice(), boot: BOOT() }; fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(was), { mode: 0o600 });
    this.rest(); if (was.voice) this.setVoice(false); await this.go('gsettings', ['set', ...BANNERS, 'false']); const fast = await this.power('performance', this.go); return { on: true, fast };
  }
  async stop() {
    const w = this.was; if (!w) return { on: false }; if (w.banners) await this.go('gsettings', ['set', ...BANNERS, 'true']); await this.power(/quiet|low|cool/.test(w.power) ? 'quiet' : 'balanced', this.go); if (w.voice) this.setVoice(true); fs.rmSync(this.file, { force: true }); return { on: false };
  }
}
/** Is a Steam game open? Steam starts every one through the same little helper, with its number on the end. */
const playing = (proc = '/proc') => { try { return fs.readdirSync(proc).some((n) => { if (!/^\d+$/.test(n)) return false; try { return /(?:^|\0)SteamLaunch\0AppId=\d+/.test(fs.readFileSync(path.join(proc, n, 'cmdline'), 'utf8')); } catch { return false; } }); } catch { return false; } };
/** Quiet is the normal setting (his wish, 2 Jan 2027). A game gets ordinary power by itself while it's open, and then it's quiet again.
 *  Game mode goes further, and is left alone here. So is anything he picks himself in the desktop's own power menu. */
class Fans {
  constructor({ game, power = profile, now = current, busy = playing } = {}) { Object.assign(this, { game, power, now, busy, lifted: false, doing: false }); }
  get quiet() { return /quiet|low-power|cool/.test(this.now()); }
  async begin() { if (!this.game.on && !this.busy() && this.now() && !this.quiet) await this.power('quiet'); this.clock = setInterval(() => this.look().catch(() => {}), 10000); }
  async look() {
    if (this.doing || this.game.on) return; this.doing = true;
    try { const on = this.busy(); if (on && !this.lifted && this.quiet) { await this.power('balanced'); this.lifted = true; } else if (!on && this.lifted) { this.lifted = false; if (this.now() === 'balanced') await this.power('quiet'); } } finally { this.doing = false; }
  }
  end() { clearInterval(this.clock); }
}
module.exports = { Fans, playing, Game, profile, current };
