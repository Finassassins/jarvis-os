// The keyboard lights: cyan as always, except while another assistant is answering, when they take that one's colour. They only ever get
// one of the colours below, a colour is only sent when it changes, and if the laptop won't take it, this stops trying and leaves them be.
const { execFile } = require('child_process');
const HOME = '00e5ff', COLOURS = { jarvis: HOME, ultron: 'ff1400', vision: 'ffa800', friday: 'ff5000', karen: 'ff2080', edith: '6a3cff' };   // stronger than on the screen, because key lights wash pale colours out
const run = (a) => new Promise((ok) => execFile('asusctl', a, { timeout: 5000 }, (e) => ok(!e)));
class Glow {
  constructor({ go = run, linger = 2500, quiet = () => false } = {}) { Object.assign(this, { go, linger, quiet }); this.is = HOME; this.want = HOME; this.bad = 0; }
  /** Who's talking now, or '' when nobody is. */
  talking(id) { clearTimeout(this.t); const c = Object.hasOwn(COLOURS, id) && !this.quiet() ? COLOURS[id] : ''; if (c) return this.show(c); this.t = setTimeout(() => this.show(HOME), this.linger); if (this.t.unref) this.t.unref(); }
  async show(c) {
    this.want = c; if (this.busy) return; this.busy = true;
    while (this.want !== this.is && this.bad < 2) { const w = this.want; if (await this.go(['aura', 'effect', 'static', '-c', w]) || await this.go(['aura', 'static', '-c', w])) { this.is = w; this.bad = 0; } else this.bad++; }
    this.busy = false;
  }
  /** Closing: back to cyan straight away, without waiting to be asked. */
  end() { clearTimeout(this.t); if (this.is !== HOME || this.busy) { this.want = HOME; try { require('child_process').spawn('asusctl', ['aura', 'effect', 'static', '-c', HOME], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); } catch {} } }
}
module.exports = { Glow, COLOURS, HOME };
