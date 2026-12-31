// What's playing, from anything on the laptop that plays (the browser, music apps, video), with pause, next and back.
// playerctl tells it when something changes, so nothing is asked over and over. Only names and buttons: it never opens or searches for music.
const { spawn, execFile } = require('child_process');
const SEP = '\u001f', FORMAT = ['{{playerInstance}}', '{{status}}', '{{title}}', '{{artist}}'].join(SEP), DO = { toggle: 'play-pause', play: 'play', pause: 'pause', next: 'next', back: 'previous' };
const clean = (t, n) => String(t || '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n), run = (c, a) => new Promise((ok) => execFile(c, a, { timeout: 4000 }, (e, o) => ok(e ? null : String(o).trim())));
/** Something short said to anyone, or null if it isn't about what's playing. */
function understand(said) {
  const t = String(said || '').toLowerCase().replace(/[’']/g, '').replace(/[.!?]+$/, '').replace(/^(?:(?:hey |ok )?(?:jarvis|vision|friday|karen|edith)[, ]+)?(?:(?:please|can you|could you)[, ]+)*/, '').replace(/[, ]+please$/, '').trim(), IT = '(?: (?:the |my |this )?(?:music|song|track|video|tune|it))?';
  for (const [k, r] of [['pause', `(?:pause|stop playing)${IT}|stop (?:the |my )?(?:music|song|video)`], ['play', `(?:play|resume|unpause|carry on playing)${IT}`], ['next', `(?:next|skip)(?: (?:the |this )?(?:song|track|video|one))?|skip (?:this|it)`], ['back', '(?:previous|last) (?:song|track|video)|go back a (?:song|track)|play that again'], ['what', '(?:whats|what is) (?:playing|this song|this track|this|on)(?: called)?(?: now| right now)?|what song is (?:this|playing)|whos (?:this|singing)(?: by)?']]) if (new RegExp(`^(?:${r})$`).test(t)) return { do: k };
  const v = /^(?:(?:set|turn|put) (?:the )?)?volume(?: (?:to|at|up to|down to))? (\d{1,3})(?: ?%| percent)?$/.exec(t); if (v) return Number(v[1]) <= 100 ? { volume: Number(v[1]) } : { say: 'The volume goes from 0 to 100.' };
  if (/^(?:turn (?:it|the volume|the sound|the music) up(?: a (?:bit|little))?|turn up (?:the )?(?:volume|sound|music)|volume up|(?:a bit )?louder)$/.test(t)) return { step: 10 }; if (/^(?:turn (?:it|the volume|the sound|the music) down(?: a (?:bit|little))?|turn down (?:the )?(?:volume|sound|music)|volume down|(?:a bit )?quieter)$/.test(t)) return { step: -10 }; if (/^(?:un ?mute|sound (?:back )?on)$/.test(t)) return { mute: false }; if (/^(?:mute|mute (?:it|the laptop|the sound)|sound off)$/.test(t)) return { mute: true }; return null;
}
class Music {
  constructor({ on = () => {}, go = run, follow = () => spawn('setpriv', ['--pdeathsig', 'TERM', '--', 'playerctl', '--all-players', 'metadata', '--format', FORMAT, '--follow'], { stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) { Object.assign(this, { on, go, follow }); this.all = new Map(); this.now = null; this.tries = 0; }
  begin() {
    let p; try { p = this.p = this.follow(); } catch { return; } let buf = ''; p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => { buf += d; if (buf.length > 1e5) buf = ''; let i; while ((i = buf.indexOf('\n')) >= 0) { this.line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    const gone = () => { if (this.p !== p) return; this.p = null; this.all.clear(); this.pick(); if (this.tries++ < 5) { this.t = setTimeout(() => this.begin(), 20000 * this.tries); if (this.t.unref) this.t.unref(); } }; p.on('error', gone); p.on('exit', gone);
  }
  end() { clearTimeout(this.t); const p = this.p; this.p = null; if (p) p.kill(); }
  line(l) {
    if (!l.trim()) return this.check();   // an empty line means a player closed
    const [id, status, title, artist] = l.split(SEP); if (!/^[\w.-]{1,120}$/.test(id || '')) return; if (status === 'Stopped' || !clean(title, 1)) this.all.delete(id); else { const had = this.all.get(id), playing = status === 'Playing'; this.all.set(id, { id, playing, title: clean(title, 120), artist: clean(artist, 80), at: playing && !(had && had.playing) ? Date.now() : had ? had.at : 0 }); } this.pick();
  }
  async check() { const l = ((await this.go('playerctl', ['--list-all'])) || '').split('\n'); for (const id of [...this.all.keys()]) if (!l.includes(id)) this.all.delete(id); this.pick(); }
  /** The one that's playing, or the last one that was. */
  pick() { const n = [...this.all.values()].sort((a, b) => b.playing - a.playing || b.at - a.at)[0] || null, v = n && { title: n.title, artist: n.artist, playing: n.playing }; this.now = n; if (JSON.stringify(v) !== JSON.stringify(this.said)) { this.said = v; this.on(v); } }
  view() { return this.said || null; }
  async press(what) { if (!this.now || !Object.hasOwn(DO, what)) return false; return (await this.go('playerctl', ['--player', this.now.id, DO[what]])) !== null; }
  async hear(said) {
    const x = understand(said); if (!x) return null; const n = this.now;
    if (x.mute !== undefined) return (await this.go('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', x.mute ? '1' : '0'])) === null ? 'The sound didn’t change.' : x.mute ? 'Muted. Say “unmute” or type it to bring the sound back.' : 'Sound’s back on.';
    if (x.say) return x.say; if (x.volume !== undefined || x.step) { const a = x.step ? `${Math.abs(x.step)}%${x.step > 0 ? '+' : '-'}` : `${x.volume}%`; if ((await this.go('wpctl', ['set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', a])) === null) return 'The volume didn’t change.'; const v = /([\d.]+)/.exec((await this.go('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@'])) || ''); return v ? `Volume’s at ${Math.round(v[1] * 100)}%.` : 'Done.'; }
    if (!n) return x.do === 'what' ? 'Nothing’s playing that I can see.' : null;   // "next" or "play" with nothing on may mean something else, so the assistant gets it
    if (x.do === 'what') return `${n.playing ? 'That’s' : 'Paused on'} ${n.title}${n.artist ? `, by ${n.artist}` : ''}.`; return (await this.press(x.do)) ? { pause: 'Paused.', play: 'Playing.', next: 'Next one.', back: 'Going back one.' }[x.do] : 'It didn’t take that. Some players only have pause.';
  }
}
module.exports = { Music, understand, SEP };
