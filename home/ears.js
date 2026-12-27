// The listening half of the voice, in a process of its own. Sound comes in from the home screen's microphone, is worked out here on
// the laptop, and is gone: nothing is saved and nothing leaves. Until one of the names is heard, the last two and a half seconds are all it holds.
const { called, whose, hanging } = require('./words'), RATE = 16000;
const len = (l) => l.reduce((a, b) => a + b.length, 0), join = (l) => { const o = new Float32Array(len(l)); let i = 0; for (const b of l) { o.set(b, i); i += b.length; } return o; };
class Listener {
  /** vad(samples) -> is somebody talking, asr(samples) -> words. on(message). */
  constructor({ vad, asr, on, fresh = () => {} }) { Object.assign(this, { vad, asr, on, fresh }); this.ring = []; this.rest(); }
  rest() { this.mode = 'asleep'; this.got = []; this.who = ''; this.n = 0; this.last = 0; this.spoke = false; this.told = false; this.held = null; this.clear(); this.fresh(); }
  /** Asleep, between things being said. */
  clear() { this.said = 0; this.gap = 0; this.looks = 0; this.on_ = false; }
  /** Carry on without the name, for a few seconds: after he was asked a question. */
  follow(who) { this.ring = []; this.rest(); this.mode = 'hearing'; this.who = who; this.byName = false; this.wait = 7; }
  /** One tenth of a second or so of sound. */
  feed(x) { if (this.mode === 'asleep') this.doze(x); else this.listen(x); }
  /** Asleep: when somebody starts talking, the first moment is worked out to see if it begins with a name. If not, it's forgotten. */
  doze(x) {
    this.ring.push(x); const keep = RATE * (this.on_ ? 2.6 : 0.5); while (len(this.ring) - this.ring[0].length >= keep) this.ring.shift();
    const talking = this.vad(x), t = x.length / RATE; if (!this.on_) { if (!talking) return; this.on_ = true; }
    this.said += t; this.gap = talking ? 0 : this.gap + t;
    const ended = this.gap >= 0.35, due = [0.9, 1.5, 2.1][this.looks]; if (!(ended || (due && this.said >= due) || (this.over && this.said >= 2.1 + (this.looks - 2) * 1.2))) return;
    this.looks++; let who = ''; if (this.looks <= 3 || this.over || (ended && this.said < 2.6)) who = whose(this.asr(join(this.ring)));
    if (!who) { if (this.gap >= 0.35) { this.ring = this.ring.slice(-4); this.clear(); } return; }
    const got = this.ring, n = this.said, gap = this.gap; this.ring = []; this.rest(); Object.assign(this, { mode: 'hearing', byName: true, who, got, wait: 8, n, last: n - gap, checked: false }); this.on({ t: 'wake', who });
  }
  listen(x) {
    this.got.push(x); this.n += x.length / RATE; if (this.vad(x)) this.last = this.n;
    const quiet = this.n - this.last; if (this.n > 45) return this.done();
    if (!this.spoke) {   // only the name so far, or nothing yet
      if (!this.last && this.n > this.wait) return this.done(); if (!this.last || quiet < 0.7) return;
      if (this.heldAt !== this.last || this.held === null) { this.held = this.words(); this.heldAt = this.last; if ((this.byName ? called(this.held, this.who).text : this.held)) this.spoke = true; }
      if (!this.spoke) { if (!this.told && this.byName) { this.told = true; this.on({ t: 'ready', who: this.who }); } if (quiet > this.wait) this.done(this.held); return; }
    }
    if (quiet < 0.8) return; if (this.held === null || this.heldAt !== this.last) { this.held = this.words(); this.heldAt = this.last; }   // worked out once per pause
    if (hanging(this.held) && quiet < 2.6) return; this.done(this.held);
  }
  words() { return String(this.asr(join(this.got)) || '').trim(); }
  done(text = this.words()) {
    const who = this.who, byName = this.byName, told = this.told, c = byName ? called(text, who) : { named: true, text }; this.ring = []; this.rest();
    // The name has to be there in the finished words as well. If not, it's dropped, and never sent anywhere.
    if (!c.named || !c.text) return this.on({ t: 'nothing', told }); this.on({ t: 'heard', who, text: c.text });
  }
}
module.exports = { Listener };
if (require.main === module) {
  const path = require('path'), os = require('os'), LIB = process.env.JARVIS_VOICE_LIB, M = process.env.JARVIS_MODELS_AT, s = require(path.join(LIB, 'node_modules/sherpa-onnx-node')), feat = { sampleRate: RATE, featureDim: 80 };
  const talk = new s.Vad({ sileroVad: { model: path.join(LIB, 'vad.onnx'), threshold: 0.5, minSpeechDuration: 0.1, minSilenceDuration: 0.1, windowSize: 512 }, sampleRate: RATE, numThreads: 1, provider: 'cpu' }, 60), e = (n) => path.join(M, 'ears', n);
  const rec = new s.OfflineRecognizer({ featConfig: feat, modelConfig: { transducer: { encoder: e('encoder.int8.onnx'), decoder: e('decoder.int8.onnx'), joiner: e('joiner.int8.onnx') }, tokens: e('tokens.txt'), numThreads: Math.max(2, Math.min(6, os.cpus().length >> 1)), provider: 'cpu', modelType: 'nemo_transducer' } });
  let left = new Float32Array(0);
  const L = new Listener({ on: (m) => process.send(m), fresh: () => { talk.reset(); while (!talk.isEmpty()) talk.pop(); left = new Float32Array(0); },
    vad: (x) => { const all = new Float32Array(left.length + x.length); all.set(left); all.set(x, left.length); let i = 0; for (; i + 512 <= all.length; i += 512) talk.acceptWaveform(all.slice(i, i + 512)); left = all.slice(i); const on = talk.isDetected(); while (!talk.isEmpty()) talk.pop(); return on; },
    asr: (x) => { const st = rec.createStream(); st.acceptWaveform({ sampleRate: RATE, samples: x }); rec.decode(st); return rec.getResult(st).text; } });
  process.on('message', (m) => { if (m.t === 'sound') L.feed(new Float32Array(m.x)); else if (m.t === 'rest') { L.ring = []; L.rest(); } else if (m.t === 'follow') L.follow(m.who); else if (m.t === 'over') L.over = m.on; }); process.on('disconnect', () => process.exit(0)); process.send({ t: 'up' });
}
