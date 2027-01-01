// The pictures page: what's in Pictures, screenshots, and pictures that came from the Mac. It only looks. The page is given numbers, never a way to ask for any file it likes.
const fs = require('fs'), path = require('path'), os = require('os');
const KIND = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp' };   // not svg: that can hold page code
class Album {
  constructor({ home = os.homedir(), most = 600 } = {}) { this.home = home; this.kept = path.join(home, '.local/share/jarvis-os/home-picture'); this.most = most; this.files = new Map(); this.next = 1; this.ids = new Map(); }
  from() { let p = path.join(this.home, 'Pictures'); try { const m = fs.readFileSync(path.join(this.home, '.config/user-dirs.dirs'), 'utf8').match(/^XDG_PICTURES_DIR="\$HOME\/([^"]+)"/m); if (m && !m[1].includes('..')) p = path.join(this.home, m[1]); } catch {} return [[p, 'Pictures', 3], [path.join(this.home, 'From Mac'), 'From the Mac', 2]]; }
  list() {
    const all = []; const walk = (d, group, deep) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of l) { if (e.name.startsWith('.') || e.isSymbolicLink()) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (deep > 1) walk(f, /^screenshots$/i.test(e.name) ? 'Screenshots' : e.name === 'Scribbles' ? 'Scribbles' : group, deep - 1); } else if (e.isFile() && KIND[path.extname(e.name).toLowerCase()]) { try { const s = fs.statSync(f); if (s.size) all.push({ f, group, name: e.name, at: s.mtimeMs, size: s.size }); } catch {} } } };
    for (const [d, g, n] of this.from()) walk(d, g, n); all.sort((a, b) => b.at - a.at); const keep = all.slice(0, this.most); this.files = new Map();
    return { more: all.length - keep.length, items: keep.map(({ f, ...x }) => { let id = this.ids.get(f); if (!id) this.ids.set(f, id = this.next++); this.files.set(id, f); return { id, ...x, at: Math.round(x.at) }; }) };
  }
  /** The picture behind his home screen: a copy, so tidying his Pictures folder doesn't take it away. */
  chosen() { try { return fs.statSync(this.kept).mtimeMs; } catch { return 0; } }
  choose(id) { const f = this.file(id); if (!f) throw new Error('That picture isn’t there any more.'); if (fs.statSync(f).size > 80e6) throw new Error('That picture is too big. Try one under 80 MB.'); fs.mkdirSync(path.dirname(this.kept), { recursive: true }); fs.copyFileSync(f, `${this.kept}.new`); fs.writeFileSync(`${this.kept}.kind`, KIND[path.extname(f).toLowerCase()]); fs.renameSync(`${this.kept}.new`, this.kept); fs.utimesSync(this.kept, new Date(), new Date()); return this.chosen(); }
  /** A scribble always becomes a new picture, in Pictures, Scribbles. Nothing already there is written over. */
  keep(name, bytes) {
    const b = Buffer.from(bytes || []); if (b.length < 60 || b.length > 120e6 || b.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') throw new Error('That picture couldn’t be saved.'); const d = path.join(this.from()[0][0], 'Scribbles'), n = (path.basename(String(name)).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/ scribble( \d+)?$/, '').replace(/[^\p{L}\p{N} ._()-]/gu, '').replace(/^[. ]+/, '').trim() || 'Drawing').slice(0, 80); fs.mkdirSync(d, { recursive: true });
    for (let i = 1; i < 1000; i++) { const f = path.join(d, `${n} scribble${i > 1 ? ` ${i}` : ''}.png`); try { fs.writeFileSync(f, b, { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') continue; throw new Error(e.code === 'ENOSPC' ? 'There’s no room left on the drive.' : 'That picture couldn’t be saved.'); } this.list(); return { id: this.ids.get(f), name: path.basename(f) }; } throw new Error('There are too many scribbles with that name.');
  }
  /** The file behind a number on the page, if it's still a plain picture. */
  file(id) { const f = this.files.get(Number(id)); try { return f && fs.lstatSync(f).isFile() ? f : ''; } catch { return ''; } }
  answer(url) {
    if (/^jarvis-picture:\/\/p\/home(\?\d+(\.\d+)?)?$/.test(String(url))) { if (!this.chosen()) return new Response('', { status: 404 }); let k = ''; try { k = fs.readFileSync(`${this.kept}.kind`, 'utf8'); } catch {} return this.give(this.kept, Object.values(KIND).includes(k) ? k : 'image/jpeg'); }
    const m = String(url).match(/^jarvis-picture:\/\/p\/(\d{1,9})$/), f = m && this.file(m[1]); if (!f) return new Response('', { status: 404 }); return this.give(f, KIND[path.extname(f).toLowerCase()]);
  }
  give(f, kind) { return new Response(require('stream').Readable.toWeb(fs.createReadStream(f)), { headers: { 'content-type': kind, 'content-length': String(fs.statSync(f).size), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }); }
}
module.exports = { Album, KIND };
