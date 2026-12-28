// The start-up, once each time he logs in: the core lights up, a sound, and his name. Any key or click skips it.
window.jarvisIntro = async (name, words) => {
  const box = document.getElementById('intro'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pic = document.getElementById('core').cloneNode(true); pic.removeAttribute('id'); document.getElementById('intro-core').replaceChildren(pic); document.getElementById('intro-hi').textContent = `${words}, ${name}.`; box.hidden = false;
  let c = null, skip; const skipped = new Promise((r) => { skip = r; }), stop = (e) => { e.preventDefault(); e.stopPropagation(); skip(); }; addEventListener('keydown', stop, true); addEventListener('pointerdown', stop, true);
  try {   // a low rise, a sparkle as the rings close, then two warm notes
    c = new AudioContext(); const t = c.currentTime + 0.1, out = c.createGain(), soft = c.createBiquadFilter(); out.gain.value = 0.22; soft.type = 'lowpass'; soft.frequency.setValueAtTime(180, t); soft.frequency.exponentialRampToValueAtTime(2400, t + 2.1); soft.connect(out).connect(c.destination);
    const tone = (type, a, b, at, long, loud, to) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(a, t + at); o.frequency.exponentialRampToValueAtTime(b, t + at + long * 0.8); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(loud, t + at + long * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + at + long); o.connect(g).connect(to); o.start(t + at); o.stop(t + at + long + 0.05); };
    tone('sawtooth', 55, 110, 0, 2.6, 0.5, soft); tone('sawtooth', 55.4, 165, 0.1, 2.5, 0.35, soft); for (let i = 0; i < 9; i++) tone('sine', 900 + i * 170, 920 + i * 170, 0.5 + i * 0.13, 0.12, 0.12, out); tone('sine', 523.25, 523.25, 2.1, 1.5, 0.5, out); tone('sine', 783.99, 783.99, 2.3, 1.7, 0.45, out);
  } catch {}
  if (!calm) { void box.offsetWidth; box.classList.add('go'); } else box.classList.add('calm');
  await Promise.race([wait(calm ? 1800 : 4300), skipped]); removeEventListener('keydown', stop, true); removeEventListener('pointerdown', stop, true); box.classList.add('bye'); await wait(calm ? 0 : 450); box.hidden = true; box.className = ''; if (c) setTimeout(() => c.close(), 500);
};
