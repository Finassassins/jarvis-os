// The microphone and the speaker. The microphone is only opened while the voice is on, with his own voice taken out of it (echo
// cancelling), so "Jarvis, stop" works while he's talking.
window.jarvisVoice = (() => {
  const LISTEN = new Set(['asleep', 'hearing', 'ready', 'thinking', 'speaking']), V = { loud: () => {} }; let mic = null, want = false, out = null, at = 0, tail = null, playing = new Set(), meter = null;
  const speaker = () => { if (!out) { out = new AudioContext({ latencyHint: 'interactive' }); tail = out.createAnalyser(); tail.fftSize = 512; tail.connect(out.destination); } if (out.state === 'suspended') out.resume(); return out; };
  async function open() {
    if (mic) return; const me = mic = {};
    try {
      me.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); if (mic !== me) return shut(me);
      me.ctx = new AudioContext({ sampleRate: 16000 }); await me.ctx.audioWorklet.addModule('mic.js'); if (mic !== me) return shut(me);
      const n = new AudioWorkletNode(me.ctx, 'mic', { numberOfOutputs: 0 }); n.port.onmessage = (e) => { if (mic === me) window.os.sound(e.data); }; me.ctx.createMediaStreamSource(me.stream).connect(n);
      me.stream.getAudioTracks()[0].onended = () => { if (mic === me) { shut(me); mic = null; retry(); } };
    } catch (e) { console.error('microphone', e && e.message); shut(me); if (mic === me) mic = null; retry(); }
  }
  const shut = (m) => { if (m.stream) for (const t of m.stream.getTracks()) { t.onended = null; t.stop(); } if (m.ctx) m.ctx.close(); };
  const retry = () => setTimeout(() => { if (want) open(); }, 3000);   // a headset was unplugged, or there's no microphone yet
  const beep = (hz, when, long, loud = 0.12) => { const c = speaker(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(c.destination); o.start(t); o.stop(t + long); };
  V.state = (s) => { const on = LISTEN.has(s); if (on !== want) { want = on; if (on) open(); else if (mic) { const m = mic; mic = null; shut(m); } } if (s === 'ready') { beep(660, 0, 0.12); beep(990, 0.09, 0.16); } };
  V.play = (x, rate, done) => {
    if (!x || !x.length) return done(); const c = speaker(), b = c.createBuffer(1, x.length, rate); b.copyToChannel(x, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(tail); at = Math.max(c.currentTime + 0.03, at); s.start(at); at += b.duration; playing.add(s);
    s.onended = () => { if (!playing.delete(s)) return; if (!playing.size) { clearInterval(meter); meter = null; V.loud(0); } done(); };
    if (!meter) { const d = new Float32Array(512); meter = setInterval(() => { tail.getFloatTimeDomainData(d); V.loud(Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 512) + 0.001); }, 70); }
  };
  V.hush = () => { const l = [...playing]; playing.clear(); for (const s of l) { try { s.stop(); } catch {} } at = 0; clearInterval(meter); meter = null; V.loud(0); };
  /** The check-up: listens for three seconds, plays it back, and says how loud it was. */
  V.tryMic = async (ms = 3000) => {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }), c = new AudioContext({ sampleRate: 16000 }), got = [];
    try { await c.audioWorklet.addModule('mic.js'); const n = new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0 }); n.port.onmessage = (e) => got.push(e.data); c.createMediaStreamSource(s).connect(n); await new Promise((r) => setTimeout(r, ms)); } finally { for (const t of s.getTracks()) t.stop(); c.close(); }
    const all = new Float32Array(got.length * 1600); got.forEach((x, i) => all.set(x, i * 1600)); return { sound: all, loud: got.length ? Math.max(...got.map((x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length))) : 0 };
  };
  /** Four notes, left then right then both. */
  V.tune = () => { const c = speaker(); [[523, -1], [659, 1], [784, 0], [1047, 0]].forEach(([hz, side], i) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + i * 0.45; o.frequency.value = hz; p.pan.value = side; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(g).connect(p).connect(c.destination); o.start(t); o.stop(t + 0.43); }); };
  V.ring = () => { for (let i = 0; i < 3; i++) { beep(880, i * 0.6, 0.25, 0.2); beep(1175, i * 0.6 + 0.2, 0.3, 0.2); } };
  return V;
})();
