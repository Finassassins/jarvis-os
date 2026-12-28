// Runs the voice: the ears, the mouth, and whose turn it is. Off until he turns it on, off while the laptop is locked.
const { fork } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const { Sentences, control } = require('./words'), parts = require('./parts');
const LIB = process.env.JARVIS_VOICE_LIB || path.join(__dirname, '..', 'voice'), choice = () => path.join(os.homedir(), '.config/jarvis-os/voice.json');
class Talk {
  /** on(message) goes to the home screen. stop() stops the answer being written. */
  constructor({ on, stop, start = fork, have = () => parts.have('voice') }) { Object.assign(this, { on, stopAnswer: stop, fork: start, have }); this.state = 'off'; this.wanted = false; this.locked = false; this.turn = 0; this.mine = false; this.kids = {}; try { this.wanted = JSON.parse(fs.readFileSync(choice(), 'utf8')).on === true; } catch {} }
  set(state, x = {}) { if ((state === 'speaking') !== (this.state === 'speaking')) this.send('ears', { t: 'over', on: state === 'speaking' });   // over his own voice, keep looking for the name
    this.state = state; this.on({ t: 'state', state, ...x }); }
  /** Does the microphone have any business being on? */
  get mic() { return this.wanted && !this.locked && !['off', 'getting', 'starting'].includes(this.state); }
  view() { return { state: this.state, wanted: this.wanted, have: this.have(), bytes: parts.total('voice') }; }
  async turnOn(on) {
    this.wanted = on; fs.mkdirSync(path.dirname(choice()), { recursive: true }); fs.writeFileSync(choice(), JSON.stringify({ on })); if (!on) return this.end();
    if (!this.have()) { if (this.state === 'getting') return; this.set('getting', { part: 0 }); let at = 0; try { await parts.get('voice', (d, all) => { if (Date.now() - at > 500) { at = Date.now(); this.on({ t: 'state', state: 'getting', part: d / all }); } }); } catch (e) { this.wanted = false; this.set('off', { why: e.message }); return; } if (!this.wanted) return this.set('off'); }
    this.begin();
  }
  begin() {
    if (!this.wanted || this.locked || !this.have() || this.kids.ears) return; this.set('starting'); const up = new Set();
    for (const k of ['ears', 'mouth']) {
      const p = this.kids[k] = this.fork(path.join(__dirname, `${k}.js`), [], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'inherit', 'ipc'], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', JARVIS_VOICE_LIB: LIB, JARVIS_MODELS_AT: parts.store() } });
      p.on('error', () => {}); p.on('message', (m) => { if (this.kids[k] !== p) return; if (m.t === 'up') { up.add(k); if (up.size === 2) this.asleep(); } else this[k](m); });
      p.on('exit', () => { if (this.kids[k] !== p) return; this.end(); this.set('off', { why: 'The voice stopped by itself. Press Voice to try again.' }); });
    }
  }
  end() { const l = Object.values(this.kids); this.kids = {}; this.turn++; this.mine = false; for (const p of l) { try { p.kill(); } catch {} } this.set('off'); }
  send(k, m) { try { if (this.kids[k]) this.kids[k].send(m); } catch {} }
  asleep() { this.mine = false; this.send('ears', { t: 'rest' }); this.set('asleep'); }
  hear(x) { if (this.mic && x instanceof Float32Array && x.length > 0 && x.length <= 16000) this.send('ears', { t: 'sound', x }); }
  ears(m) {
    if (!this.mic) return;
    if (m.t === 'wake') { this.was = this.state; if (this.state === 'speaking') this.hush(); this.set('hearing', { who: m.who }); }
    else if (m.t === 'ready') this.set('ready', { who: m.who });
    else if (m.t === 'nothing') { if (this.was === 'thinking') { this.was = ''; this.set('thinking'); } else this.asleep(); }
    else if (m.t === 'heard') { const c = control(m.text); if (c) { this.stopAnswer(); this.hush(); if (c === 'off') return this.turnOn(false); return this.asleep(); } if (this.was === 'thinking') this.stopAnswer(); this.was = ''; this.newTurn(m.who); this.set('thinking', { who: m.who }); this.on({ t: 'heard', who: m.who, text: m.text }); }
  }
  newTurn(who) { this.hush(); this.mine = true; this.begun = false; this.who = who; this.asked = 0; this.over = false; this.out = 0; this.text = ''; this.cut = new Sentences((s) => { this.text = s; this.send('mouth', { t: 'say', who, text: s, turn: this.turn, n: ++this.asked }); }); }
  hush() { this.turn++; this.send('mouth', { t: 'turn', turn: this.turn }); this.on({ t: 'hush' }); }
  /** The new question has gone off. Until then, anything that arrives is the tail of an answer he has just cut short. */
  began() { this.begun = true; }
  /** What the assistant is writing, if he asked out loud. Typed questions are answered in writing only. */
  chat(m) { if (!this.mine || !this.begun) return; if (m.t === 'words') this.cut.push(m.text); else { if (m.t === 'error') this.cut.push(m.text); this.cut.end(); this.over = true; this.ended(); } }
  /** Something short from the home screen itself, such as "That needs the internet". */
  tell(text) { if (!this.mine) return; this.begun = true; this.chat({ t: 'words', text: String(text).slice(0, 300) }); this.chat({ t: 'done' }); }
  mouth(m) { if (m.t !== 'sound' || m.turn !== this.turn) return; if (this.state === 'thinking') this.set('speaking', { who: this.who }); this.on({ t: 'sound', x: m.x, rate: m.rate, turn: m.turn }); }
  /** The home screen has finished playing one piece. */
  played(turn) { if (turn !== this.turn) return; this.out++; this.ended(); }
  ended() { if (!this.mine || !this.over || this.out < this.asked) return; if (/\?["”’)]*$/.test(this.text)) { this.mine = false; this.was = ''; this.send('ears', { t: 'follow', who: this.who }); this.set('ready', { who: this.who, follow: true }); } else this.asleep(); }
  /** Locked: both halves stop, so nobody can talk to a locked laptop. */
  lock(on) { if (on === this.locked) return; this.locked = on; if (on) { if (Object.keys(this.kids).length) { this.stopAnswer(); this.end(); } } else this.begin(); }
  /** Two separate signs of it, as either alone can be missed: the desktop's own, and the system's list of who is logged in. */
  watchLock(run = spawn) {
    const kids = [['--session', '--dest', 'org.gnome.ScreenSaver', '--object-path', '/org/gnome/ScreenSaver'], ['--system', '--dest', 'org.freedesktop.login1']].map((a, n) => {
      const p = run('gdbus', ['monitor', ...a], { stdio: ['ignore', 'pipe', 'ignore'] }); let buf = ''; p.on('error', () => {});
      p.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k), m = /ActiveChanged \((true|false)/.exec(l) || /'LockedHint': <(true|false)>/.exec(l); buf = buf.slice(k + 1); if (m) { this.signs = { ...this.signs, [n]: m[1] === 'true' }; this.lock(Object.values(this.signs).some(Boolean)); } } }); return p; });
    process.on('exit', () => kids.forEach((p) => p.kill()));
  }
}
module.exports = { Talk };
