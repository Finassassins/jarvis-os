// The pictures page: what's in Pictures, screenshots, and pictures that came from the Mac. It only looks. The page is given numbers, never a way to ask for any file it likes.
const fs = require('fs'), path = require('path'), os = require('os');
const KIND = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp' };   // not svg: that can hold page code
class Album {
  constructor({ home = os.homedir(), most = 600 } = {}) { this.home = home; this.most = most; this.files = new Map(); this.next = 1; this.ids = new Map(); }
  from() { let p = path.join(this.home, 'Pictures'); try { const m = fs.readFileSync(path.join(this.home, '.config/user-dirs.dirs'), 'utf8').match(/^XDG_PICTURES_DIR="\$HOME\/([^"]+)"/m); if (m && !m[1].includes('..')) p = path.join(this.home, m[1]); } catch {} return [[p, 'Pictures', 3], [path.join(this.home, 'From Mac'), 'From the Mac', 2]]; }
  list() {
    const all = []; const walk = (d, group, deep) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of l) { if (e.name.startsWith('.') || e.isSymbolicLink()) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (deep > 1) walk(f, /^screenshots$/i.test(e.name) ? 'Screenshots' : group, deep - 1); } else if (e.isFile() && KIND[path.extname(e.name).toLowerCase()]) { try { const s = fs.statSync(f); if (s.size) all.push({ f, group, name: e.name, at: s.mtimeMs, size: s.size }); } catch {} } } };
    for (const [d, g, n] of this.from()) walk(d, g, n); all.sort((a, b) => b.at - a.at); const keep = all.slice(0, this.most); this.files = new Map();
    return { more: all.length - keep.length, items: keep.map(({ f, ...x }) => { let id = this.ids.get(f); if (!id) this.ids.set(f, id = this.next++); this.files.set(id, f); return { id, ...x, at: Math.round(x.at) }; }) };
  }
  /** The file behind a number on the page, if it's still a plain picture. */
  file(id) { const f = this.files.get(Number(id)); try { return f && fs.lstatSync(f).isFile() ? f : ''; } catch { return ''; } }
  answer(url) { const m = String(url).match(/^jarvis-picture:\/\/p\/(\d{1,9})$/), f = m && this.file(m[1]); if (!f) return new Response('', { status: 404 }); return new Response(require('stream').Readable.toWeb(fs.createReadStream(f)), { headers: { 'content-type': KIND[path.extname(f).toLowerCase()], 'content-length': String(fs.statSync(f).size), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }); }
}
module.exports = { Album, KIND };
