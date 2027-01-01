// Films and videos on this drive, for the sofa screen: anything in Videos or From Mac that this player can play. Only a file on the list can be asked for.
const fs = require('fs'), path = require('path'), os = require('os'), C = require('crypto'); const KIND = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska' };
class Films {
  constructor({ home = os.homedir() } = {}) { this.dirs = ['Videos', 'From Mac'].map((d) => path.join(home, d)); this.known = new Map(); }
  list() {
    const out = [], walk = (d, deep) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch {} for (const e of l) { if (e.name.startsWith('.') || out.length > 400) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (deep) walk(f, deep - 1); continue; } if (!e.isFile() || !Object.hasOwn(KIND, path.extname(e.name).toLowerCase())) continue; try { const s = fs.statSync(f); if (s.size > 1000) out.push({ id: C.createHash('sha256').update(f).digest('hex').slice(0, 24), name: path.basename(e.name, path.extname(e.name)).replace(/[._]+/g, ' ').trim().slice(0, 90), file: f, at: s.mtimeMs }); } catch {} } };
    for (const d of this.dirs) walk(d, 2); out.sort((a, b) => b.at - a.at); this.known = new Map(out.map((x) => [x.id, x.file])); return out.slice(0, 60).map(({ id, name, at }) => ({ id, name, at }));
  }
  /** A film made here. Always a new file, in Videos, Our films, and only ever a film. */
  keep(name, bytes) {
    const b = Buffer.from(bytes || []), mp4 = b.length > 2000 && b.subarray(4, 8).toString('latin1') === 'ftyp', webm = b.length > 2000 && b.readUInt32BE(0) === 0x1A45DFA3; if (!(mp4 || webm) || b.length > 600e6) throw new Error('That film couldn’t be saved.'); const d = path.join(this.dirs[0], 'Our films'), n = (String(name).replace(/[^\p{L}\p{N} ’',!?()-]/gu, '').replace(/\s+/g, ' ').trim() || 'Our film').slice(0, 60).trim(); fs.mkdirSync(d, { recursive: true });
    for (let i = 1; i < 1000; i++) { const f = path.join(d, `${n}${i > 1 ? ` ${i}` : ''}.${mp4 ? 'mp4' : 'webm'}`); try { fs.writeFileSync(f, b, { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') continue; try { if (fs.existsSync(f) && e.code === 'ENOSPC') fs.unlinkSync(f); } catch {} throw new Error(e.code === 'ENOSPC' ? 'There’s no room left on the drive.' : 'That film couldn’t be saved.'); } this.list(); return { id: [...this.known].find(([, x]) => x === f)?.[0] || '', name: path.basename(f) }; } throw new Error('There are too many films with that name.');
  }
  /** A piece of the film at a time, so it can be skipped through. */
  answer(url, range) {
    const m = /^jarvis-picture:\/\/f\/([0-9a-f]{24})$/.exec(String(url).split('#')[0]), f = m && this.known.get(m[1]); let size = 0; try { const s = f && fs.lstatSync(f); size = s && s.isFile() ? s.size : 0; } catch {} if (!size) return new Response('', { status: 404 });
    const r = /^bytes=(\d*)-(\d*)$/.exec(range || ''), from = r && r[1] ? Number(r[1]) : r && r[2] ? Math.max(0, size - Number(r[2])) : 0, to = r && r[1] && r[2] ? Math.min(size - 1, Number(r[2])) : size - 1; if (from > to) return new Response('', { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(require('stream').Readable.toWeb(fs.createReadStream(f, { start: from, end: to })), { status: r ? 206 : 200, headers: { 'content-type': KIND[path.extname(f).toLowerCase()], 'content-length': String(to - from + 1), 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', ...(r ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) } });
  }
}
module.exports = { Films };
