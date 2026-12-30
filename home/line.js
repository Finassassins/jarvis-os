// Files between this laptop and the Mac, over the same sealed line as the laptop app and under the Mac's own rules: what's sent lands in
// "From Laptop" on its Desktop, and only what he has put in "To Laptop" can be fetched. Nothing on the Mac can be opened, changed or deleted.
const fs = require('fs'), path = require('path'), C = require('crypto'), { Linker } = require('./maclink');
const PART = 512 * 1024, BIG = 12e6, STALL = 60000;
/** A safe file name: no folders, no leading dots, not too long. */
const safeName = (n) => { let x = String(n || '').replace(/[/\\:*?"<>|\u0000-\u001f]/g, '-').replace(/^[.\s]+/, '').trim(); if (x.length > 120) { const e = path.extname(x).slice(0, 12); x = x.slice(0, 120 - e.length) + e; } return x || 'File'; };
/** A name nothing else in the folder has, so nothing is ever written over. */
const freeName = (dir, name) => { let f = path.join(dir, name), k = 2; while (fs.existsSync(f)) f = path.join(dir, name.replace(/(\.[^.]+)?$/, ` ${k++}$1`)); return f; };
class Line extends Linker {
  constructor(o) { super(o); this.linkedOnly = true; this.jobs = new Map(); this.turn = Promise.resolve(); this.up = false; }
  /** Called once the Mac has proved itself and knows this laptop. */
  fetch() { this.up = true; this.max = BIG; clearTimeout(this.limit); this.sock.setTimeout(0); this.on('ready', {}); }
  stop(why) { if (this.over) return; this.up = false; const l = [...this.jobs.values()]; this.jobs.clear(); super.stop(why); for (const j of l) j.fail(new Error('The link to the Mac dropped.')); }
  /** One thing asked of the Mac. It fails by itself if the Mac goes quiet part way. */
  job(id, more) {
    return new Promise((ok, no) => {
      if (!this.up) return no(new Error('The Mac isn’t connected.')); const j = { ...more }, end = () => { clearInterval(watch); this.jobs.delete(id); if (j.fd != null) { try { fs.closeSync(j.fd); } catch {} j.fd = null; } if (j.tmp) fs.rmSync(j.tmp, { force: true }); };
      j.at = Date.now(); j.done = (v) => { end(); ok(v); }; j.fail = (e) => { end(); no(e); }; const watch = setInterval(() => { if (Date.now() - j.at > (j.long || STALL)) { this.send({ t: j.way === 'up' ? 'file-stop' : 'file-quit', id }); j.fail(new Error('The Mac stopped answering.')); } }, 5000); this.jobs.set(id, j);
    });
  }
  other(o) {
    if (o.t === 'files') { const j = this.jobs.get('list'), tidy = (l) => (Array.isArray(l) ? l.slice(0, 300).map((f) => ({ name: String(f.name || ''), size: Number(f.size) || 0, at: Number(f.at) || 0 })).filter((f) => f.name && f.name === safeName(f.name)) : []); if (j) j.done({ items: tidy(o.items), backups: Array.isArray(o.backups) ? tidy(o.backups) : null }); return; }
    if (o.t === 'msg' && o.m && (o.m.t === 'forecast' || o.m.t === 'storage')) { const j = this.jobs.get(o.m.t); if (j) j.done(o.m); return; }
    if (o.t === 'msg' && o.m && o.m.t === 'page') { const j = this.jobs.get('page:' + String(o.m.id)); if (j) j.done(j.act ? { ok: o.m.ok !== false, text: String(o.m.text || '') } : o.m.data || null); return; }
    const j = this.jobs.get(String(o.id)); if (!j) return; j.at = Date.now();
    try {
      if (o.t === 'file-no') return j.fail(new Error(String(o.why || 'That didn’t work.').slice(0, 200)));
      if (j.way === 'up') { if (o.t === 'file-go') this.pour(String(o.id), j).catch(j.fail); else if (o.t === 'file-saved') j.done({ name: String(o.name || ''), kept: o.kept === true }); return; }
      if (o.t === 'file-start' && j.fd == null) { j.size = Number(o.size) || 0; const st = fs.statfsSync(j.dir); if (st.bavail * st.bsize < j.size + 1e9) { this.send({ t: 'file-quit', id: String(o.id) }); return j.fail(new Error('There isn’t enough room on this drive for it.')); } j.tmp = path.join(j.dir, `.coming-${C.randomBytes(5).toString('hex')}`); j.fd = fs.openSync(j.tmp, 'wx', 0o600); j.hash = C.createHash('sha256'); j.got = j.next = 0; }
      else if (o.t === 'file-part' && j.fd != null) { const d = Buffer.from(String(o.d || ''), 'base64'); if (o.i !== j.next || j.got + d.length > j.size) { this.send({ t: 'file-quit', id: String(o.id) }); return j.fail(new Error('That file didn’t arrive in one piece. Try again.')); } fs.writeSync(j.fd, d); j.hash.update(d); j.got += d.length; j.next++; if (j.tell) j.tell(j.got, j.size); }
      else if (o.t === 'file-done' && j.fd != null) { if (j.got !== j.size || j.hash.digest('hex') !== String(o.sha)) return j.fail(new Error('That file didn’t arrive in one piece. Try again.')); fs.fsyncSync(j.fd); const f = freeName(j.dir, j.name); fs.renameSync(j.tmp, f); j.tmp = ''; j.done(f); }
    } catch { j.fail(new Error('This laptop couldn’t save that file.')); }
  }
  async pour(id, j) {
    const s = this.sock, fd = fs.openSync(j.file, 'r'), hash = C.createHash('sha256'), buf = Buffer.alloc(PART); let i = 0, at = 0;
    try {
      while (at < j.size) {
        if (this.over || !this.jobs.has(id)) return; const n = fs.readSync(fd, buf, 0, PART, at); if (n <= 0) break; const d = buf.subarray(0, n); hash.update(d); at += n; this.send({ t: 'file-data', id, i: i++, d: d.toString('base64') }); if (j.tell) j.tell(at, j.size);
        if (s.writableLength > 4e6) await new Promise((r) => { const t = setTimeout(r, 15000); s.once('drain', () => { clearTimeout(t); r(); }); }); else await new Promise(setImmediate); j.at = Date.now();
      }
      if (at !== j.size) { this.send({ t: 'file-stop', id }); throw new Error('The file changed while it was being sent.'); } this.send({ t: 'file-end', id, sha: hash.digest('hex') });
    } finally { fs.closeSync(fd); }
  }
  /** Sends one file. They go one after another, because the Mac takes one at a time. kind 'backup' asks a newer Mac to file it with the backups. */
  put(file, { kind, tell } = {}) {
    const go = async () => { const st = fs.statSync(file); if (!st.isFile()) throw new Error('Only files can be sent, not folders.'); const id = C.randomUUID(), p = this.job(id, { way: 'up', file, size: st.size, tell }); this.send({ t: 'file-put', id, name: safeName(path.basename(file)), size: st.size, ...(kind ? { kind } : {}) }); return p; };
    const p = this.turn.then(go); this.turn = p.catch(() => {}); return p;
  }
  list() { const j = this.jobs.get('list'); if (j) return j.same; const p = this.job('list', {}); const n = this.jobs.get('list'); if (n) { n.same = p; this.send({ t: 'file-list' }); } return p; }
  /** Fetches one file into a folder on this laptop, under a name nothing else has. */
  async take(name, dir, { kind, tell } = {}) { fs.mkdirSync(dir, { recursive: true }); const id = C.randomUUID(), p = this.job(id, { way: 'down', dir, name: safeName(name), tell }); if (this.up) this.send({ t: 'file-get', id, name, ...(kind ? { kind } : {}) }); return p; }
  /** Which drives are in the Mac. It adds up its folders while it's at it, so it can take a couple of minutes. */
  drives() { const p = this.job('storage', { long: 150000 }); if (this.up) this.send({ t: 'op', m: { op: 'storage', id: C.randomUUID() } }); return p; }
  /** One of the Mac's own read-only pages, such as his brain notes. The Mac decides which ones a laptop may have. */
  page(page) { const id = C.randomUUID(), p = this.job('page:' + id, { long: 25000 }); if (this.up) this.send({ t: 'op', m: { op: 'page', id, page } }); return p; }
  /** A button on one of those pages. The Mac has its own short list of the ones a laptop may press. */
  pageAct(page, act, arg, value) { const id = C.randomUUID(), p = this.job('page:' + id, { long: 25000, act: true }); if (this.up) this.send({ t: 'op', m: { op: 'page-act', id, page, act, arg, value } }); return p; }
  weather() { const p = this.job('forecast', {}); if (this.up) this.send({ t: 'op', m: { op: 'forecast', id: C.randomUUID() } }); return p; }
}
module.exports = { Line, safeName, freeName };
