// The speaking half of the voice, in a process of its own: words in, sound out, all on the laptop.
const { spawnSync } = require('child_process');
const KEEP = /([;:,.!?—…()"“”]+)/;
/** How the words sound, British style, from the system's own espeak. Marks stay in, as they shape the voice. */
function sounds(text, run = (x) => spawnSync('espeak-ng', ['-v', 'en-gb', '--ipa', '-q', '--stdin'], { input: x + '\n', encoding: 'utf8' }).stdout) {
  return text.split(KEEP).map((x, i) => (i % 2 ? x : x.trim() ? (/^\s/.test(x) ? ' ' : '') + String(run(x) || '').trim().replace(/\s*\n\s*/g, ' ').replace(/\([a-z-]+\)/g, '') : '')).join('').trim();
}
const VOICES = { jarvis: [26, 1.05], friday: [21, 1.05], karen: [3, 1.05], edith: [22, 1.05], vision: [16, 1.0] };   // the same voices as on the Mac: George, Emma, Heart, Isabella, Michael
module.exports = { sounds, VOICES };
if (require.main === module) {
  const path = require('path'), fs = require('fs'), os = require('os'), s = require(path.join(process.env.JARVIS_VOICE_LIB, 'node_modules/sherpa-onnx-node')), k = (n) => path.join(process.env.JARVIS_MODELS_AT, 'kokoro', n);
  const known = new Set(fs.readFileSync(k('tokens.txt'), 'utf8').split('\n').map((l) => [...l][0]).filter(Boolean));
  const tts = new s.OfflineTts({ model: { kokoro: { model: k('model.onnx'), voices: k('voices.bin'), tokens: k('tokens.txt'), lexicon: '' }, numThreads: Math.max(2, Math.min(6, os.cpus().length >> 1)), provider: 'cpu' }, maxNumSentences: 1 });
  let turn = 0; const jobs = []; let busy = false;
  const next = () => { const j = jobs.shift(); if (!j) { busy = false; return; } busy = true; if (j.turn === turn) { try {
    const [sid, speed] = VOICES[j.who] || VOICES.jarvis, p = [...sounds(j.text)].filter((c) => known.has(c)).slice(0, 480); let x = new Float32Array(0), rate = 24000;
    if (p.length) { const a = tts.generate({ text: '', enableExternalBuffer: false, generationConfig: { sid, speed, phonemeCodepoints: [p.map((c) => c.codePointAt(0))] } }); x = a.samples; rate = a.sampleRate; }
    process.send({ t: 'sound', turn: j.turn, n: j.n, x: new Float32Array(x), rate }); } catch (e) { process.send({ t: 'sound', turn: j.turn, n: j.n, x: new Float32Array(0), rate: 24000, bad: String(e.message).slice(0, 200) }); } } setImmediate(next); };
  process.on('message', (m) => { if (m.t === 'say') { jobs.push(m); if (!busy) next(); } else if (m.t === 'turn') { turn = m.turn; jobs.length = 0; } }); process.on('disconnect', () => process.exit(0)); process.send({ t: 'up' });
}
