// Two Chairs: who's on the sofa. It remembers what each of them played and watched last, and how far through a film they got.
// Kept on this drive beside the assistants' things. The other person's name is typed in by him, once.
const fs = require('fs'), path = require('path'), os = require('os'); const ID = /^(?:[0-9a-f]{24}|\d{1,10})$/, MOST = 200;
const clean = (t) => String(t || '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20), num = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(v, 1e15) : 0);
class Chairs {
  constructor({ home = os.homedir() } = {}) { this.file = path.join(home, '.local/share/jarvis-os/chairs.json'); }
  view() {
    let d = {}; try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch {} const seat = (s) => { const o = { films: {}, games: {} }; for (const [id, f] of Object.entries((s && s.films) || {})) if (ID.test(id) && f && typeof f === 'object') o.films[id] = { at: num(f.at), len: num(f.len), when: num(f.when) }; for (const [id, w] of Object.entries((s && s.games) || {})) if (ID.test(id)) o.games[id] = num(w); return o; };
    return { name: clean(d.name), seats: [seat(d.seats && d.seats[0]), seat(d.seats && d.seats[1])] };
  }
  save(d) { for (const s of d.seats) for (const [k, when] of [['films', (x) => x.when], ['games', (x) => x]]) s[k] = Object.fromEntries(Object.entries(s[k]).sort((a, b) => when(b[1]) - when(a[1])).slice(0, MOST)); fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 }); const t = `${this.file}.new`; fs.writeFileSync(t, JSON.stringify(d), { mode: 0o600 }); fs.renameSync(t, this.file); return d; }
  call(name) { return this.save({ ...this.view(), name: clean(name) }); }
  /** who: 0 for him, 1 for the other chair, 2 for both. A film that's all but finished is forgotten, so it starts from the top next time. */
  note(who, kind, id, at, len, now = Date.now()) { id = String(id); if (![0, 1, 2].includes(who) || !['film', 'game'].includes(kind) || !ID.test(id)) return false; const d = this.view(); for (const i of who === 2 ? [0, 1] : [who]) { const s = d.seats[i]; if (kind === 'game') s.games[id] = now; else if (num(len) && num(at) > num(len) * 0.95) delete s.films[id]; else s.films[id] = { at: num(at), len: num(len), when: now }; } this.save(d); return true; }
}
module.exports = { Chairs };
