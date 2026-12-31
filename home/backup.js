// Backing up his own files to the Mac, locked before they leave this laptop. The lock is AES-256-GCM, with a key worked out from a
// password only he knows. Without that password the file is useless to anyone, the Mac included, and nobody can get it back for him.
const fs = require('fs'), path = require('path'), os = require('os'), C = require('crypto'), { spawn } = require('child_process'), { Transform } = require('stream'), { pipeline } = require('stream/promises');
const MARK = Buffer.from('JARVIS-BACKUP-1\n'), CHUNK = 1 << 20, COST = { N: 1 << 17, r: 8, p: 1, maxmem: 256 << 20 }, MOST = 10e9;
/** Left out: things that fetch themselves again, games, and the keys and sign-ins that should never leave this laptop. */
const SKIP = ['.cache', '.local/share/Trash', '.local/share/jarvis-os/models', '.local/share/jarvis-os/library', '.local/share/jarvis-laptop', '.local/share/claude', '.local/bin/claude', '.claude/.credentials.json', '.claude.json', '.config/JARVIS', '.config/jarvis-home', '.config/jarvis-os/backup.json', '.local/share/keyrings', '.local/share/Steam', '.steam', '.local/share/containers', '.local/share/flatpak', '.var/app/*/cache', '.nv', 'Older copies from a backup'];
const keyFrom = (password, salt) => new Promise((ok, no) => C.scrypt(String(password).normalize('NFC'), salt, 32, COST, (e, k) => (e ? no(e) : ok(k))));
const hm = (key, what) => C.createHmac('sha256', key).update(what).digest(), fileKey = (key, nonce) => Buffer.from(C.hkdfSync('sha256', key, nonce, 'jarvis-backup-file', 32)), count = (n, last) => { const b = Buffer.alloc(12); b.writeBigUInt64BE(BigInt(n), 3); b[11] = last ? 1 : 0; return b; };
/** Pieces of the file, each locked with its number and whether it's the last, so none can be swapped, dropped or cut off. */
function lock(key, head) {
  let buf = Buffer.alloc(0), n = 0; const seal = (d, last) => { const c = C.createCipheriv('aes-256-gcm', key, count(n++, last)); c.setAAD(head); return Buffer.concat([c.update(d), c.final(), c.getAuthTag()]); };
  return new Transform({ transform(d, e, ok) { buf = Buffer.concat([buf, d]); while (buf.length > CHUNK) { this.push(seal(buf.subarray(0, CHUNK), false)); buf = buf.subarray(CHUNK); } ok(); }, flush(ok) { this.push(seal(buf, true)); ok(); } });
}
function unlock(key, head) {
  let buf = Buffer.alloc(0), n = 0; const open = (d, last) => { const c = C.createDecipheriv('aes-256-gcm', key, count(n++, last)); c.setAAD(head); c.setAuthTag(d.subarray(-16)); return Buffer.concat([c.update(d.subarray(0, -16)), c.final()]); }, W = CHUNK + 16;
  return new Transform({ transform(d, e, ok) { try { buf = Buffer.concat([buf, d]); while (buf.length > W) { this.push(open(buf.subarray(0, W), false)); buf = buf.subarray(W); } ok(); } catch { ok(new Error('This backup is damaged.')); } }, flush(ok) { try { if (buf.length < 16) throw 0; this.push(open(buf, true)); ok(); } catch { ok(new Error('This backup is damaged.')); } } });
}
/** The top of a backup file: when it was made, and what's needed to work out the key again from the password. */
function headOf(file) {
  const fd = fs.openSync(file, 'r'); try { const b = Buffer.alloc(MARK.length + 4); if (fs.readSync(fd, b, 0, b.length, 0) !== b.length || !b.subarray(0, MARK.length).equals(MARK)) throw 0; const n = b.readUInt32BE(MARK.length); if (n > 4096) throw 0; const h = Buffer.alloc(n); if (fs.readSync(fd, h, 0, n, b.length) !== n) throw 0; const d = JSON.parse(h); return { ...d, salt: Buffer.from(d.salt, 'base64'), nonce: Buffer.from(d.nonce, 'base64'), raw: h, at: b.length + n }; } catch { throw new Error('That isn’t a Jarvis OS backup.'); } finally { fs.closeSync(fd); }
}
const exit = (p, good = [0]) => new Promise((ok, no) => { let err = ''; if (p.stderr) p.stderr.on('data', (d) => { err = (err + d).slice(-500); }); p.on('error', no); p.on('close', (c) => (good.includes(c) ? ok() : no(new Error(err || `stopped (${c})`)))); });
const E = { ...process.env, LC_ALL: 'C.UTF-8' };
async function make({ home, key, salt, out, now = new Date(), most = MOST }) {
  const nonce = C.randomBytes(16), head = Buffer.from(JSON.stringify({ made: now.toISOString(), salt: salt.toString('base64'), nonce: nonce.toString('base64'), check: hm(key, 'right password').toString('base64') })), n = Buffer.alloc(4); n.writeUInt32BE(head.length);
  fs.mkdirSync(path.dirname(out), { recursive: true, mode: 0o700 }); fs.rmSync(out, { force: true }); fs.writeFileSync(out, Buffer.concat([MARK, n, head]), { mode: 0o600, flag: 'wx' }); let size = 0;
  try {
    const p = spawn('tar', ['-C', home, '-cz', '--one-file-system', '--ignore-failed-read', '--anchored', '--wildcards', '--no-wildcards-match-slash', '--warning=no-file-changed', '--warning=no-file-removed', '--warning=no-file-ignored', ...SKIP.map((x) => `--exclude=./${x}`), '.'], { env: E, stdio: ['ignore', 'pipe', 'pipe'] });
    const cap = new Transform({ transform(d, e, ok) { size += d.length; ok(size > most ? new Error('too big') : null, d); } });
    await Promise.all([exit(p, [0, 1]), pipeline(p.stdout, cap, lock(fileKey(key, nonce), head), fs.createWriteStream(out, { flags: 'a' })).catch((e) => { p.kill(); throw e; })]);   // 1: a file changed while it was being read, such as a log
    return await check({ file: out, key });
  } catch (e) { fs.rmSync(out, { force: true }); throw size > most ? new Error(`Your files come to more than ${Math.round(most / 1e9)} GB, which is more than I back up at once. Move big videos somewhere else, or ask Claude.`) : e; }
}
/** Opens the whole backup again and counts what's inside, so a backup is only called good once it has been read back. */
async function check({ file, key }) {
  const h = headOf(file), p = spawn('tar', ['-tz'], { env: E, stdio: ['pipe', 'pipe', 'pipe'] }); let files = 0; p.stdout.on('data', (d) => { for (const b of d) if (b === 10) files++; }); p.stdin.on('error', () => {});
  await Promise.all([exit(p), pipeline(fs.createReadStream(file, { start: h.at }), unlock(fileKey(key, h.nonce), h.raw), p.stdin)]); return { files, bytes: fs.statSync(file).size, made: h.made };
}
async function keyFor(file, password) { const h = headOf(file), key = await keyFrom(password, h.salt), want = Buffer.from(String(h.check || ''), 'base64'), got = hm(key, 'right password'); if (want.length !== got.length || !C.timingSafeEqual(want, got)) throw new Error('That isn’t the password for this backup.'); return { key, salt: h.salt }; }
const st = (f) => { try { return fs.lstatSync(f); } catch { return null; } }, same = (a, b) => { const x = st(a), y = st(b); if (x.isSymbolicLink() && y.isSymbolicLink()) return fs.readlinkSync(a) === fs.readlinkSync(b); return x.isFile() && y.isFile() && x.size === y.size && sha(a) === sha(b); };
const sha = (f) => { const h = C.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(CHUNK); try { for (let n; (n = fs.readSync(fd, b, 0, CHUNK, null)) > 0;) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); };
/** Puts files back. Nothing already here is changed: what's missing goes back in its place, and a file that's different here goes in its own folder beside. */
async function restore({ file, key, home }) {
  const h = headOf(file), tmp = fs.mkdtempSync(path.join(home, '.putting-back-')), older = path.join(home, 'Older copies from a backup', h.made.slice(0, 10)), r = { back: 0, older: 0, same: 0, kept: 0 };
  try {
    const p = spawn('tar', ['-xz', '-C', tmp, '--no-same-owner'], { env: E, stdio: ['pipe', 'ignore', 'pipe'] }); p.stdin.on('error', () => {});
    await Promise.all([exit(p), pipeline(fs.createReadStream(file, { start: h.at }), unlock(fileKey(key, h.nonce), h.raw), p.stdin)]);   // nothing is put in place unless all of it opened properly
    for (const b of ['.mozilla', '.config/mozilla']) { const a = path.join(tmp, b), z = path.join(home, b); if (st(a) && st(z)) { fs.renameSync(z, `${z}-before-${Date.now()}`); } }   // the browser's folder only works whole
    const walk = (rel) => { for (const n of fs.readdirSync(path.join(tmp, rel))) { const q = path.join(rel, n), a = path.join(tmp, q), z = path.join(home, q), x = st(a), y = st(z);
      if (!y) { r.back += x.isDirectory() ? kids(a) : 1; fs.renameSync(a, z); } else if (x.isDirectory() && y.isDirectory()) walk(q); else if (same(a, z)) r.same++; else if (q.startsWith('.')) r.kept++; else { const o = path.join(older, q); fs.mkdirSync(path.dirname(o), { recursive: true }); if (!st(o)) { fs.renameSync(a, o); r.older++; } } } };
    const kids = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? kids(path.join(d, e.name)) : 1), 0);
    walk('.'); return { ...r, made: h.made };
  } finally { spawnSyncChmod(tmp); fs.rmSync(tmp, { recursive: true, force: true }); }
}
const spawnSyncChmod = (d) => { try { require('child_process').execFileSync('chmod', ['-R', 'u+rwX', d], { stdio: 'ignore' }); } catch {} };   // folders that were read-only can be tidied away

/** When to back up, and what happened last time. */
class Backup {
  constructor({ courier, on = () => {}, home = os.homedir(), name = (d) => `Jarvis OS backup ${d.toISOString().slice(0, 10)}.jarvisbackup` }) { Object.assign(this, { courier, on, home, name }); this.file = path.join(home, '.config/jarvis-os/backup.json'); this.doing = ''; this.part = null; }
  get d() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return {}; } }
  save(x) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.new', JSON.stringify({ ...this.d, ...x }), { mode: 0o600 }); fs.renameSync(this.file + '.new', this.file); this.tell(); }
  view() { const d = this.d; return { on: !!d.key, last: d.last || null, why: d.why || '', doing: this.doing, part: this.part, mac: this.courier.up, listed: this.courier.backups && this.courier.backups.map((f) => f.name), there: [...(this.courier.backups || []).map((f) => ({ ...f, kind: 'backup' })), ...this.courier.items.filter((f) => /\.jarvisbackup$/.test(f.name))] }; }
  tell() { this.on(this.view()); }
  async busy(words, go) { if (this.doing) throw new Error('I’m already busy with a backup.'); this.doing = words; this.tell(); try { return await go((w, part = null) => { this.doing = w; this.part = part; this.tell(); }); } finally { this.doing = ''; this.part = null; this.tell(); } }
  async setUp(password) { if (typeof password !== 'string' || [...password].length < 8) throw new Error('Use at least 8 letters, numbers or symbols.'); const salt = C.randomBytes(16), key = await keyFrom(password, salt); this.save({ key: key.toString('base64'), salt: salt.toString('base64'), why: '', tried: 0 }); }
  async now() {
    return this.busy('Gathering your files…', async (say) => {
      const d = this.d, out = path.join(this.home, '.cache/jarvis-os/backup', this.name(new Date())); if (!d.key) throw new Error('Choose a backup password first.');
      try { if (!this.courier.up) throw new Error('I can’t reach the Mac. I’ll try again by myself.'); const m = await make({ home: this.home, key: Buffer.from(d.key, 'base64'), salt: Buffer.from(d.salt, 'base64'), out }); say('Sending it to the Mac…', 0); let at = 0;
        const s = await this.courier.line.put(out, { kind: 'backup', tell: (x, all) => { if (Date.now() - at > 500) { at = Date.now(); say('Sending it to the Mac…', x / all); } } }); this.save({ last: { at: new Date().toISOString(), files: m.files, bytes: m.bytes, name: s.name, kept: s.kept }, why: '' }); this.courier.look().catch(() => {}); return s;
      } catch (e) { this.save({ why: e.message, tried: Date.now() }); throw e; } finally { fs.rmSync(out, { force: true }); }
    });
  }
  /** Once a day when the Mac tidies old ones away by itself. Once a week if it can't yet, so they don't pile up on its Desktop. */
  due(now = Date.now()) { const d = this.d; if (!d.key || this.doing || !this.courier.up || now - (d.tried || 0) < 3600000) return false; return !d.last || now - Date.parse(d.last.at) > (d.last.kept ? 20 : 164) * 3600000; }
  async maybe() { if (this.due()) await this.now().catch(() => {}); }
  async bring(name, password) {
    return this.busy('Fetching the backup…', async (say) => {
      const f = this.view().there.find((x) => x.name === name); if (!f) throw new Error('That backup isn’t there any more.'); const dir = path.join(this.home, '.cache/jarvis-os/backup'), got = await this.courier.line.take(f.name, dir, { kind: f.kind, tell: (x, all) => say('Fetching the backup…', x / all) });
      try { say('Opening it…'); const k = await keyFor(got, password); say('Putting your files back…'); const r = await restore({ file: got, key: k.key, home: this.home }); if (!this.d.key) this.save({ key: k.key.toString('base64'), salt: k.salt.toString('base64') }); return r; } finally { fs.rmSync(got, { force: true }); }
    });
  }
}
module.exports = { Backup, make, check, restore, keyFrom, keyFor, headOf, SKIP };
