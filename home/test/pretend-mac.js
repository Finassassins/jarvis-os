// A small pretend Mac that follows the same steps as the real one.
const A = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), C = require('crypto');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ml-')), sha = (s) => C.createHash('sha256').update(s).digest('hex'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const newId = () => { const k = C.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }), j = k.publicKey.export({ format: 'jwk' }); return { key: k.privateKey, pub: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64') }; };
const APP = { 'main.js': '1', 'app-main.js': '2', 'package.json': '{"version":"1.2.3"}' };
function pretendMac({ id = newId(), says = 'paired', app = APP, spoil = (u) => u, known = new Set(), files = null } = {}) {
  const m = { id, codes: [], heard: 0 }; m.server = net.createServer((s) => {
    let buf = Buffer.alloc(0), step = 0, key, rec, lap, out = 0, c0, n0; const send = (o) => { let b = Buffer.from(JSON.stringify(o)); if (key) { const n = Buffer.alloc(12); n[0] = 2; n.writeBigUInt64BE(BigInt(++out), 4); const c = C.createCipheriv('aes-256-gcm', key, n); b = Buffer.concat([n, c.update(b), c.final(), c.getAuthTag()]); } const h = Buffer.alloc(4); h.writeUInt32BE(b.length); s.write(Buffer.concat([h, b])); }; s.on('error', () => {});
    const hear = (f) => {
      if (!step) { const o = JSON.parse(f), e = C.createECDH('prime256v1'), nonce = 'n'; e.generateKeys(); lap = o.pub; rec = sha(['jarvis-laptop-1', o.pub, o.eph, id.pub, e.getPublicKey('base64'), nonce].join('|')); send({ t: 'hello', pub: id.pub, eph: e.getPublicKey('base64'), nonce }); key = Buffer.from(C.hkdfSync('sha256', e.computeSecret(Buffer.from(o.eph, 'base64')), Buffer.from(rec, 'hex'), 'jarvis-laptop-line', 32)); step = 1; return; }
      const d = C.createDecipheriv('aes-256-gcm', key, f.subarray(0, 12)); d.setAuthTag(f.subarray(-16)); const o = JSON.parse(d.update(f.subarray(12, -16), null, 'utf8') + d.final('utf8')); m.heard++;
      if (o.t === 'prove') return send({ t: 'prove', sig: C.sign('sha256', Buffer.from(`jarvis-laptop-auth|mac|${rec}`), id.key).toString('base64'), paired: known.has(lap) });
      if (o.t === 'pair' && o.c) { c0 = o.c; n0 = C.randomBytes(16).toString('hex'); return send({ t: 'pair', state: 'commit', n: n0 }); }
      if (o.t === 'pair') { A.equal(sha(`jarvis-laptop-promise|${rec}|${o.n}`), c0); m.codes.push(String(parseInt(sha(`jarvis-laptop-pair-2|${rec}|${o.n}|${n0}`).slice(0, 12), 16) % 1e6).padStart(6, '0')); send({ t: 'pair', state: 'asked' }); if (says === 'paired') known.add(lap); return send({ t: 'pair', state: says }); }
      if (files) return files(o, send);
      if (o.t === 'update-check') { const manifest = JSON.stringify({ version: '1.2.3', files: Object.fromEntries(Object.entries(app).map(([n, t]) => [n, sha(t)])) }); send(spoil({ t: 'update', manifest, sig: C.sign('sha256', Buffer.from('jarvis-laptop-update|' + manifest), id.key).toString('base64'), files: Object.fromEntries(Object.entries(app).map(([n, t]) => [n, Buffer.from(t).toString('base64')])) })); }
    };
    s.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 4) { const n = buf.readUInt32BE(0); if (buf.length < 4 + n) return; const f = buf.subarray(4, 4 + n); buf = buf.subarray(4 + n); hear(f); } });
  }); return new Promise((ok) => m.server.listen(0, '127.0.0.1', () => { m.port = m.server.address().port; ok(m); }));
}
module.exports = { pretendMac, newId, tmp, sha, wait, APP };
