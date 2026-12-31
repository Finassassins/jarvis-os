// His own games: any game that is one web page, in Games or From Mac in his home folder. Each plays full screen in a window of its own that can't
// reach the internet, his files or the other games. Saves are kept beside the assistants' things, so the backup has them.
const fs = require('fs'), path = require('path'), os = require('os'), C = require('crypto');
const MAX = 80e6, PAGE = /\.html?$/i, PLAYS = /<canvas|createElement\(\s*['"]canvas|requestAnimationFrame/i, plain = (t) => t.replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, ' ').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const CSP = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src 'self' data: blob:; form-action 'none'; frame-src 'self' data: blob:; object-src 'none'; base-uri 'self'";
class OwnGames {
  constructor({ home = os.homedir() } = {}) { this.dirs = ['Games', 'From Mac'].map((d) => path.join(home, d)); this.dir = path.join(home, '.local/share/jarvis-os/own-games'); this.known = new Map(); this.seen = new Map(); this.noteFile = path.join(this.dir, 'played.json'); }
  get notes() { try { const d = JSON.parse(fs.readFileSync(this.noteFile, 'utf8')); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; } }
  list() {
    const by = new Map(), was = this.notes; for (const d of this.dirs) { let l = []; try { l = fs.readdirSync(d); } catch {} for (const n of l.filter((x) => PAGE.test(x) && !x.startsWith('.')).slice(0, 200)) { const f = path.join(d, n); let s; try { s = fs.lstatSync(f); } catch { continue; } if (!s.isFile() || !s.size || s.size > MAX) continue;
      const k = `${f} ${s.size} ${s.mtimeMs}`; if (!this.seen.has(k)) { let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch {} const m = /<title[^>]*>([\s\S]{1,300}?)<\/title>/i.exec(t.slice(0, 2e6)); this.seen.set(k, PLAYS.test(t) ? plain(m ? m[1] : '') || plain(n.replace(PAGE, '')) : ''); } const name = this.seen.get(k); if (!name) continue;
      const id = C.createHash('sha256').update(n.toLowerCase()).digest('hex').slice(0, 24), o = by.get(id); if (!o || s.mtimeMs > o.at) by.set(id, { id, name, file: f, at: s.mtimeMs, last: Number(was[id]) || 0 }); } }
    this.known = by; return [...by.values()].sort((a, b) => b.last - a.last || a.name.localeCompare(b.name)).map((g) => ({ id: g.id, name: g.name, last: g.last, cover: this.cover(g.id) ? Math.round(fs.statSync(this.cover(g.id)).mtimeMs) : 0 }));
  }
  cover(id) { const f = path.join(this.dir, 'covers', `${id}.png`); return this.known.has(id) && fs.existsSync(f) ? f : ''; }
  picture(url) { const m = /^jarvis-picture:\/\/o\/([0-9a-f]{24})(?:\?\d+)?$/.exec(String(url)); return m ? this.cover(m[1]) : ''; }
  /** What the game's own window gets: its one page, and nothing else on the laptop. */
  answer(url) { const m = /^jarvis-game:\/\/([0-9a-f]{24})\/(?:[?#].*)?$/.exec(String(url)), g = m && this.known.get(m[1]); let d; try { d = g && fs.readFileSync(g.file); } catch {} return d ? new Response(d, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'cache-control': 'no-store' } }) : new Response('', { status: 404 }); }
  played(id) { fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(this.noteFile, JSON.stringify({ ...this.notes, [id]: Date.now() }), { mode: 0o600 }); }
  keep(id, png) { if (!this.known.has(id) || !png || !png.length) return; fs.mkdirSync(path.join(this.dir, 'covers'), { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(this.dir, 'covers', `${id}.png`), png, { mode: 0o600 }); }
}
module.exports = { OwnGames };
