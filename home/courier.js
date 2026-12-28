// Keeps the file line to the Mac open while it's there, and brings over anything new he puts in "To Laptop" on the Mac's Desktop.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process'), { Line } = require('./line'), { places, load } = require('./maclink');
const AUTO = 2e9;   // bigger than this waits for him to press Fetch
/** Asks link/key.js for the key. */
const readKey = () => new Promise((ok) => {
  const p = spawn(process.execPath, [path.join(process.env.JARVIS_LINK_DIR || path.join(__dirname, '..', 'link'), 'key.js')], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }); let me = null;
  const t = setTimeout(() => p.kill(), 20000); p.on('error', () => ok(null)); p.on('message', (m) => { me = m && m.me; }); p.on('exit', () => { clearTimeout(t); ok(me); });
});
class Courier {
  constructor({ on = () => {}, arrived = () => {}, ready = () => {}, home = os.homedir(), key = readKey, port, every = 30000 }) { Object.assign(this, { on, arrived, ready, home, key, port, every }); this.line = null; this.me = null; this.items = []; this.backups = null; this.moving = null; this.wait = 0; this.seenFile = path.join(home, '.local/share/jarvis-os/from-mac.json'); this.dir = path.join(home, 'From Mac'); }
  start() { this.tick(); this.clock = setInterval(() => this.tick(), this.every); if (this.clock.unref) this.clock.unref(); return this; }
  end() { clearInterval(this.clock); this.ended = true; if (this.line) this.line.stop(''); }
  get up() { return !!(this.line && this.line.up); }
  view() { return { up: this.up, items: this.items.map((f) => ({ ...f, here: this.seen() && this.got.has(this.mark(f)) })), moving: this.moving }; }
  tell() { this.on(this.view()); }
  mark(f) { return `${f.name}|${f.size}|${f.at}`; }
  seen() { if (!this.had) { const d = load(this.seenFile); this.had = new Set(Array.isArray(d.seen) ? d.seen : []); this.got = new Set(Array.isArray(d.got) ? d.got : []); this.first = !Array.isArray(d.seen); } return this.had; }
  saw(...l) { const s = this.seen(); for (const x of l) s.add(x); this.first = false; fs.mkdirSync(path.dirname(this.seenFile), { recursive: true }); fs.writeFileSync(this.seenFile, JSON.stringify({ seen: [...s].slice(-1000), got: [...this.got].slice(-1000) }), { mode: 0o600 }); }
  async tick() {
    if (this.busy || this.ended) return; this.busy = true;
    try { if (this.up) await this.look(); else if (Date.now() >= this.wait) await this.dial(); } catch {} finally { this.busy = false; }
  }
  async dial() {
    const d = load(places(this.home).link); if (!d.mac || !d.host || (this.line && !this.line.over)) return;
    if (!this.me || this.me.pub !== d.pub || this.me.mac !== d.mac) { this.me = await this.key(); if (!this.me) { this.wait = Date.now() + 5 * 60000; return; } } this.me.host = d.host; if (this.ended) return;
    const l = this.line = new Line({ host: d.host, port: this.port, home: this.home, me: this.me, name: 'Jarvis OS laptop', on: (s) => {
      if (this.line !== l) return; if (s === 'ready') { this.wait = 0; this.tell(); this.ready(); this.look().catch(() => {}); } else if (s === 'stopped') { this.wait = Date.now() + (this.ended ? 0 : 30000); this.backups = null; this.tell(); }
    } }).start();
  }
  /** What's in "To Laptop"? Anything new is fetched once it has stopped growing. The first time ever, what's already there is left for him to choose. */
  async look() {
    const was = new Set(this.items.map((f) => this.mark(f))), r = await this.line.list(); this.items = r.items; this.backups = r.backups; this.seen(); if (this.first) this.saw(...r.items.map((f) => this.mark(f)));
    this.tell(); for (const f of r.items) if (!this.moving && f.size <= AUTO && was.has(this.mark(f)) && !this.seen().has(this.mark(f))) await this.fetch(f.name).catch(() => this.saw(this.mark(f)));
  }
  async move(name, way, go) { let at = 0; this.moving = { name, way, part: 0 }; this.tell(); try { return await go((d, all) => { if (Date.now() - at > 400) { at = Date.now(); this.moving = { name, way, part: all ? d / all : 1 }; this.tell(); } }); } finally { this.moving = null; this.tell(); } }
  async fetch(name) { const f = this.items.find((x) => x.name === name); if (!f || !this.up) throw new Error('The Mac isn’t connected.'); const got = await this.move(name, 'down', (tell) => this.line.take(name, this.dir, { tell })); this.seen(); this.got.add(this.mark(f)); this.saw(this.mark(f)); this.tell(); this.arrived(got); return got; }
  async send(files) { const done = []; for (const f of files) { if (!this.up) throw new Error('The Mac isn’t connected.'); done.push((await this.move(path.basename(f), 'up', (tell) => this.line.put(f, { tell }))).name); } return done; }
}
module.exports = { Courier };
