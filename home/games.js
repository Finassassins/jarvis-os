// His Steam games, with their covers, so one can be started straight from the home screen. It only reads what Steam keeps on this drive:
// what's installed, when each was last played and for how long. Nothing is asked of the internet, and Steam itself does the starting.
const fs = require('fs'), path = require('path'), os = require('os');
/** Steam's own settings format: "name" "value" and "name" { ... }. */
function vdf(text) {
  const out = {}, stack = [out]; let key = null, n = 0; for (const m of String(text).slice(0, 3e7).matchAll(/"((?:[^"\\]|\\.)*)"|([{}])|\/\/[^\n]*/g)) {
    if (m[2] === '{') { if (key === null || stack.length > 40) return out; const o = Object.create(null); stack.at(-1)[key] = o; stack.push(o); key = null; } else if (m[2] === '}') { if (stack.length > 1) stack.pop(); key = null; } else if (m[1] !== undefined) { const s = m[1].replace(/\\(.)/g, '$1'); if (key === null) key = s.toLowerCase(); else { if (key !== '__proto__') stack.at(-1)[key] = s; key = null; } if (++n > 2e6) return out; }
  } return out;
}
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }, ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
const TOOL = /^(?:proton\b|steam linux runtime|steamworks common|steamvr\b)/i, ART = { cover: ['library_600x900.jpg', 'library_600x900_2x.jpg', 'library_capsule.jpg'], wide: ['library_hero.jpg', 'header.jpg', 'library_header.jpg'] };
/** Where the Steam that's open right now keeps its things, read from the program itself. */
function running(proc = '/proc') { for (const n of ls(proc).filter((x) => /^\d+$/.test(x))) { const m = /^(\/[^\0]*?)\/(?:ubuntu12_(?:32|64)|steamrt(?:32|64))\/steam(?:\0|$)/.exec(read(path.join(proc, n, 'cmdline'))); if (m) return m[1]; } return ''; }
const APPS = ['steamapps', 'SteamApps'], apps = (d) => APPS.map((n) => path.join(d, n)).find((x) => fs.existsSync(x)) || '', any = (d) => ls(d).some((n) => /^appmanifest_\d+\.acf$/.test(n));
class Games {
  constructor({ home = os.homedir(), start = async () => false, live = running } = {}) { this.root = ['.local/share/Steam', '.steam/steam', '.steam/root', '.var/app/com.valvesoftware.Steam/.local/share/Steam', '.var/app/com.valvesoftware.Steam/data/Steam'].map((d) => path.join(home, d)); this.live = live; this.start = start; this.art = new Map(); this.ids = new Set(); }
  get dir() { const l = [this.live(), ...this.root].filter((d) => d && apps(d)); return l.find((d) => this.libs(d).some(any)) || l[0] || ''; }
  /** Every folder Steam puts games in, other drives included. */
  libs(dir) { const out = new Set([apps(dir)]); for (const f of [path.join(apps(dir), 'libraryfolders.vdf'), path.join(dir, 'config/libraryfolders.vdf')]) for (const x of Object.values(vdf(read(f)).libraryfolders || {})) if (x && typeof x.path === 'string' && path.isAbsolute(x.path) && apps(x.path)) out.add(apps(x.path)); return out.size ? [...out] : []; }
  list() {
    const dir = this.at = this.dir; if (!dir) return { steam: false, games: [] }; const dirs = this.libs(dir);
    const time = {}; for (const u of ls(path.join(dir, 'userdata')).filter((n) => /^\d+$/.test(n) && n !== '0')) { let c = vdf(read(path.join(dir, 'userdata', u, 'config/localconfig.vdf'))).userlocalconfigstore; for (const k of ['software', 'valve', 'steam', 'apps']) c = c && c[k]; for (const [id, a] of Object.entries(c || {})) if (/^\d+$/.test(id) && a) { const t = time[id] = time[id] || { mins: 0, last: 0 }; t.mins = Math.max(t.mins, Number(a.playtime) || 0); t.last = Math.max(t.last, Number(a.lastplayed) || 0); } }
    const games = new Map(), seen = new Set(); for (const d of dirs) { let real = d; try { real = fs.realpathSync(d); } catch {} if (seen.has(real)) continue; seen.add(real); for (const f of ls(d).filter((n) => /^appmanifest_\d+\.acf$/.test(n))) { const a = vdf(read(path.join(d, f))).appstate; if (!a || !/^\d{1,10}$/.test(a.appid || '') || !a.name || TOOL.test(a.name)) continue; const s = Number(a.stateflags) || 0, t = time[a.appid] || {}; games.set(a.appid, { id: a.appid, name: String(a.name).slice(0, 120), ready: !!(s & 4), busy: !(s & 4) || !!(s & 1026), last: Math.max(Number(a.lastplayed) || 0, t.last || 0) * 1000, mins: t.mins || 0, size: Number(a.sizeondisk) || 0 }); } }
    const l = [...games.values()].sort((a, b) => b.last - a.last || a.name.localeCompare(b.name)); this.ids = new Set(l.map((g) => g.id)); this.art.clear(); return { steam: true, games: l.map((g) => ({ ...g, cover: !!this.find(g.id, 'cover'), wide: !!this.find(g.id, 'wide') })) };
  }
  /** Steam has kept its pictures in three different places over the years. */
  find(id, kind) {
    if (!this.ids.has(id) || !Object.hasOwn(ART, kind)) return ''; const k = `${id}/${kind}`; if (this.art.has(k)) return this.art.get(k); const c = path.join(this.at || '', 'appcache/librarycache'), d = path.join(c, id), tries = [d, ...ls(d).filter((n) => /^[0-9a-f]{8,64}$/.test(n)).map((n) => path.join(d, n))]; let f = '';
    for (const n of ART[kind]) { f = [...tries.map((t) => path.join(t, n)), path.join(c, `${id}_${n}`)].find((x) => { try { return fs.lstatSync(x).isFile(); } catch { return false; } }) || ''; if (f) break; } this.art.set(k, f); return f;
  }
  picture(url) { const m = /^jarvis-picture:\/\/g\/(\d{1,10})\/(cover|wide)$/.exec(String(url)); return m ? this.find(m[1], m[2]) : ''; }
  play(id) { id = String(id); return this.ids.has(id) ? this.start('steam', [`steam://rungameid/${id}`]) : Promise.resolve(false); }
}
module.exports = { Games, vdf, running };
