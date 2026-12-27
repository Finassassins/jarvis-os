// The big files for the voice and for Vision: fetched once, when he asks, and kept on the laptop. Each one is pinned to an exact
// version and checked against its fingerprint, so a changed or half-finished file is never used. Nothing is sent, only fetched.
const fs = require('fs'), path = require('path'), os = require('os'), C = require('crypto');
const HF = 'https://huggingface.co', K = `${HF}/csukuangfj/kokoro-multi-lang-v1_0/resolve/8da34122463e59320677a45b8b86ff182ba07c82`, P = `${HF}/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/c71fb9dd741f3f98f5149db796c59affd29341f3`;
const PARTS = {
  voice: [   // Kokoro speaks (Apache 2.0, the same voices as on the Mac); Parakeet listens (Nvidia, CC BY 4.0)
    ['kokoro/model.onnx', `${K}/model.onnx`, 325560556, 'b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11'],
    ['kokoro/voices.bin', `${K}/voices.bin`, 28200960, '1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29'],
    ['kokoro/tokens.txt', `${K}/tokens.txt`, 687, '6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425'],
    ['ears/encoder.int8.onnx', `${P}/encoder.int8.onnx`, 652282309, '928beda4b0aeebed5f577a60d7047a798228073fc3d32782ed3e7526f5760353'],
    ['ears/decoder.int8.onnx', `${P}/decoder.int8.onnx`, 7257753, '4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41'],
    ['ears/joiner.int8.onnx', `${P}/joiner.int8.onnx`, 1739080, '77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428'],
    ['ears/tokens.txt', `${P}/tokens.txt`, 9384, 'ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d'],
  ],
  vision: [['vision/model.gguf', `${HF}/ggml-org/Qwen3.5-4B-GGUF/resolve/8d43d974efc48399cb58957ad49c8b26bf5a109c/Qwen3.5-4B-Q4_K_M.gguf`, 3032091584, '217002fa8008ef4fc6d548353a3aebef055a96e6ff8e0e2c0953ef8254a89c14']],   // Qwen 3.5 4B (Apache 2.0)
};
const store = () => process.env.JARVIS_MODELS || path.join(os.homedir(), '.local/share/jarvis-os/models');
const size = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
/** All there? Files only get their proper name once their fingerprint has been checked. */
const have = (part, dir = store(), parts = PARTS) => parts[part].every(([n, , s]) => size(path.join(dir, n)) === s);
const total = (part, parts = PARTS) => parts[part].reduce((a, x) => a + x[2], 0);
const hashOf = (f) => new Promise((ok, no) => { const h = C.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no); });
const going = {};
/** Fetches what's missing, carrying on from where it stopped last time. on(done, of) reports progress in bytes. */
function get(part, on = () => {}, { dir = store(), parts = PARTS, go = fetch } = {}) {
  if (going[part]) return going[part]; const all = total(part, parts); let before = 0;
  return (going[part] = (async () => {
    const st = fs.statfsSync(fs.mkdirSync(dir, { recursive: true }) || dir); if (st.bavail * st.bsize < all + 2e9) throw new Error('There isn’t enough room on the drive.');
    for (const [name, url, bytes, sha] of parts[part]) {
      const f = path.join(dir, name), tmp = f + '.part'; if (size(f) === bytes) { before += bytes; on(before, all); continue; }
      fs.mkdirSync(path.dirname(f), { recursive: true });
      for (let turn = 0; ; turn++) {
        try {
          let at = Math.max(0, size(tmp)); if (at > bytes) { fs.rmSync(tmp); at = 0; }
          if (at < bytes) {
            const r = await go(url, at ? { headers: { Range: `bytes=${at}-` } } : {}); if (!r.ok) throw new Error(`answer ${r.status}`); if (at && r.status !== 206) { fs.rmSync(tmp); at = 0; }
            const w = fs.createWriteStream(tmp, { flags: at ? 'a' : 'w', mode: 0o600 }); let bad = null; w.on('error', (e) => { bad = e; });
            try { for await (const d of r.body) { at += d.length; if (bad) throw bad; if (at > bytes) throw new Error('too long'); if (!w.write(d)) await new Promise((k) => { w.once('drain', k); w.once('error', k); }); on(before + at, all); } } finally { await new Promise((k) => w.end(k)); }
          }
          if (size(tmp) !== bytes) throw new Error('cut off');
          if (await hashOf(tmp) !== sha) { fs.rmSync(tmp); throw new Error('That file arrived damaged, so I threw it away.'); }
          fs.renameSync(tmp, f); before += bytes; break;
        } catch (e) { if (turn >= 3) throw new Error(/damaged/.test(e.message) ? e.message : 'The download stopped. Check the internet and press it again: it carries on from where it was.'); await new Promise((k) => setTimeout(k, 1500 * (turn + 1))); }
      }
    }
  })().finally(() => { delete going[part]; }));
}
module.exports = { PARTS, store, have, get, total };
