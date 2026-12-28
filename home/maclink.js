// Linking this laptop to the Mac, once. The two make fresh keys, agree a secret, and both show the same six figures; the yes is
// given on the phone. Then the Mac sends its own laptop app, signed with the key that has just been checked, so none of it has
// to be in this project. After that the laptop app does the talking by itself.
const net = require('net'), fs = require('fs'), path = require('path'), os = require('os'), C = require('crypto');
const PORT = 8495, CURVE = 'prime256v1', BIG = 12e6, SMALL = 64e3;
const raw = (s) => Buffer.from(String(s || ''), 'base64'), sha = (s) => C.createHash('sha256').update(s).digest('hex');
const isPub = (s) => { const r = raw(s); return r.length === 65 && r[0] === 4; };
const pubKey = (s) => { if (!isPub(s)) throw new Error('bad key'); const r = raw(s); return C.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: r.subarray(1, 33).toString('base64url'), y: r.subarray(33).toString('base64url') }, format: 'jwk' }); };
const verify = (pub, text, sig) => { try { return C.verify('sha256', Buffer.from(text), pubKey(pub), raw(sig)); } catch { return false; } };
const six = (n) => String(n % 1000000).padStart(6, '0').replace(/^(...)/, '$1 ');
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

/** Where things are kept: the link itself (this laptop's own key and which Mac), and the app the Mac sends. */
const places = (home = os.homedir()) => ({ link: path.join(home, '.config/JARVIS/link/link.json'), app: path.join(home, '.local/share/jarvis-laptop/app') });
const load = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
function save(file, d) { fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); fs.writeFileSync(file + '.new', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(file + '.new', file); }
function identity(file) {
  const d = load(file); if (d.priv && isPub(d.pub)) return d;
  const k = C.generateKeyPairSync('ec', { namedCurve: CURVE }), j = k.publicKey.export({ format: 'jwk' });
  const me = { pub: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64'), priv: k.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), mac: '', host: '' };
  save(file, me); return me;
}

/** This laptop's own addresses on the home network. Only ordinary private networks, never the internet. */
const mine = (list = os.networkInterfaces()) => Object.values(list).flat().filter((a) => a && a.family === 'IPv4' && !a.internal && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map((a) => a.address);
const answers = (host, port, ms) => new Promise((ok) => { const s = net.connect({ host, port }), end = (v) => { s.destroy(); ok(v); }; s.setTimeout(ms, () => end(false)); s.on('connect', () => end(true)); s.on('error', () => end(false)); });
/** Looks for the Mac on the home network: where it was last time, then every address next to this one. Only run when he presses Link. */
async function find({ last = '', port = PORT, near = mine(), ms = 1200 } = {}) {
  if (last && await answers(last, port, 2500)) return [last];
  const all = [...new Set(near.flatMap((a) => Array.from({ length: 254 }, (x, i) => a.replace(/\d+$/, String(i + 1)))))].filter((h) => !near.includes(h)), got = [];
  for (let i = 0; i < all.length; i += 64) got.push(...(await Promise.all(all.slice(i, i + 64).map(async (h) => (await answers(h, port, ms) ? h : '')))).filter(Boolean));
  return got;
}

/** One sealed conversation with the Mac. on(state, extra) says how it's going: hello, code, confirm, fetching, done, or stopped with a reason. */
class Linker {
  constructor({ host, port = PORT, home, name = 'Jarvis OS laptop', on = () => {}, me }) { Object.assign(this, { host, port, name, on, at: places(home), over: false }); this.me = me || identity(this.at.link); }
  start() {
    const e = C.createECDH(CURVE); e.generateKeys(); this.eph = e; this.ephPub = e.getPublicKey('base64'); this.step = 0; this.buf = Buffer.alloc(0); this.max = SMALL; this.out = 0; this.in = 0;
    const s = this.sock = net.connect({ host: this.host, port: this.port }); s.setNoDelay(true); s.setTimeout(15000, () => { if (this.step < 2) this.stop('The Mac did not answer.'); });
    s.on('connect', () => this.send({ t: 'hello', pub: this.me.pub, eph: this.ephPub, name: this.name }));
    s.on('error', () => {}); s.on('close', () => this.stop('The Mac went away. Try again.'));
    s.on('data', (d) => { try { this.buf = Buffer.concat([this.buf, d]); while (!this.over && this.buf.length >= 4) { const n = this.buf.readUInt32BE(0); if (n > this.max) throw new Error('too big'); if (this.buf.length < 4 + n) break; const f = this.buf.subarray(4, 4 + n); this.buf = this.buf.subarray(4 + n); this.heard(f); } } catch { this.stop('That conversation did not look right, so I stopped it.'); } });
    this.limit = setTimeout(() => this.stop('That took too long. Try again.'), 300000); return this;
  }
  stop(why) { if (this.over) return; this.over = true; clearTimeout(this.limit); clearInterval(this.beat); this.sock.destroy(); this.on('stopped', { why: why || '' }); }
  seal(o) { const n = Buffer.alloc(12); n[0] = 1; n.writeBigUInt64BE(BigInt(++this.out), 4); const c = C.createCipheriv('aes-256-gcm', this.key, n), t = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]); return Buffer.concat([n, t, c.getAuthTag()]); }
  open(b) { if (b.length < 29 || b[0] !== 2) throw new Error('not for me'); const n = Number(b.readBigUInt64BE(4)); if (!(n > this.in)) throw new Error('old'); const d = C.createDecipheriv('aes-256-gcm', this.key, b.subarray(0, 12)); d.setAuthTag(b.subarray(b.length - 16)); const o = JSON.parse(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8')); this.in = n; return o; }
  send(o) { const b = this.key ? this.seal(o) : Buffer.from(JSON.stringify(o)), h = Buffer.alloc(4); h.writeUInt32BE(b.length, 0); this.sock.write(Buffer.concat([h, b])); }
  heard(f) {
    if (this.step === 0) {
      const o = JSON.parse(f.toString('utf8')); if (o.t !== 'hello' || !isPub(o.pub) || !isPub(o.eph)) throw new Error('bad hello');
      if (this.me.mac && o.pub !== this.me.mac) return this.stop('Something answered, but it is not the Mac this laptop is linked to. Nothing was sent to it.');
      this.macPub = o.pub; this.rec = sha(['jarvis-laptop-1', this.me.pub, this.ephPub, o.pub, o.eph, o.nonce].join('|'));
      this.key = Buffer.from(C.hkdfSync('sha256', this.eph.computeSecret(raw(o.eph)), Buffer.from(this.rec, 'hex'), Buffer.from('jarvis-laptop-line'), 32)); this.step = 1;
      return this.send({ t: 'prove', sig: C.sign('sha256', Buffer.from(`jarvis-laptop-auth|laptop|${this.rec}`), C.createPrivateKey({ key: raw(this.me.priv), type: 'pkcs8', format: 'der' })).toString('base64') });
    }
    const o = this.open(f);
    if (this.step === 1) {
      if (o.t !== 'prove' || !verify(this.macPub, `jarvis-laptop-auth|mac|${this.rec}`, o.sig)) return this.stop('It could not prove it was the Mac. Nothing was sent to it.');
      this.step = 2; this.beat = setInterval(() => this.send({ t: 'ping' }), 20000);
      if (o.paired && this.me.mac === this.macPub) return this.fetch();
      if (this.linkedOnly) return this.stop('The Mac has forgotten this laptop. Press Link the Mac.');
      this.n = C.randomBytes(16).toString('hex'); this.on('hello', {}); return this.send({ t: 'pair', c: sha(`jarvis-laptop-promise|${this.rec}|${this.n}`) });
    }
    if (this.linkedOnly) return this.other(o);
    if (o.t === 'pair') {
      if (o.state === 'commit' && !this.code && /^[0-9a-f]{32}$/.test(o.n || '')) { this.code = six(parseInt(sha(`jarvis-laptop-pair-2|${this.rec}|${this.n}|${o.n}`).slice(0, 12), 16)); return this.send({ t: 'pair', n: this.n }); }
      if (o.state === 'asked' && this.code) { this.asked = true; return this.on('code', { code: this.code }); }
      if (o.state === 'paired' && this.asked) { this.yes = true; return this.on('confirm', { code: this.code }); }
      if (o.state === 'refused') return this.stop('That was refused on your phone.');
      if (o.state === 'busy') return this.stop('Another laptop is being linked just now. Try again in a minute.');
      if (o.state === 'wait') return this.stop('Too many tries. Wait ten minutes, then try again.');
      if (o.state === 'old') return this.stop('The Mac needs a newer version of Jarvis first.');
    }
    if (o.t === 'update' && this.linked) return this.keepApp(o);
    if (o.t === 'update-none' && this.linked) return this.stop('Linked, but the Mac has no laptop app ready to send.');
  }
  /** His answer here: were the figures on the phone the same? The Mac's word alone isn't enough. */
  confirm(same) {
    if (!this.yes || this.over) return; this.yes = false;
    if (same !== true) return this.stop('Not linked, because the figures were different. Something on the Wi-Fi may be pretending to be your Mac.');
    Object.assign(this.me, { mac: this.macPub, host: this.host }); save(this.at.link, this.me); this.fetch();
  }
  fetch() { this.linked = true; this.max = BIG; if (this.me.host !== this.host) { this.me.host = this.host; save(this.at.link, this.me); } this.on('fetching', {}); this.send({ t: 'update-check', have: '0.0.0' }); }
  /** The laptop app, taken only if the Mac's own key signed the list and every file matches it. */
  keepApp(o) {
    const list = String(o.manifest || ''); if (!verify(this.me.mac, 'jarvis-laptop-update|' + list, o.sig)) return this.stop('The app that arrived was not signed by your Mac, so I threw it away.');
    const m = JSON.parse(list), names = Object.keys(m.files || {}), d = this.at.app, tmp = d + '.new';
    if (!/^\d+\.\d+\.\d+$/.test(m.version) || !['main.js', 'app-main.js', 'package.json'].every((n) => names.includes(n))) return this.stop('The app that arrived was not complete.');
    const files = names.map((n) => { const b = raw((o.files || {})[n]); if (!/^[\w-][\w.-]*\.(js|html|css|json)$/.test(n) || sha(b) !== m.files[n]) throw new Error('changed'); return [n, b]; });
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true, mode: 0o700 }); for (const [n, b] of files) fs.writeFileSync(path.join(tmp, n), b, { mode: 0o600 });
    fs.rmSync(d, { recursive: true, force: true }); fs.renameSync(tmp, d); this.over = true; clearTimeout(this.limit); clearInterval(this.beat); this.sock.destroy(); this.on('done', { version: m.version });
  }
}
module.exports = { Linker, identity, find, mine, places, load, newer, PORT };
