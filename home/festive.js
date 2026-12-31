// Fireworks over the home screen: a few from 6pm on New Year's Eve, a proper show at midnight, and a last few until 2am. No sound.
// Between bursts nothing is drawn at all, and it stops in Game mode, on battery saver, and when he's asked for less movement.
window.jarvisFestive = ({ calm, time = () => new Date() }) => {
  const c = document.getElementById('party'), g = c.getContext('2d'), W = c.width = 960, H = c.height = 400, HUES = [186, 45, 12, 325, 265, 140]; let bits = [], wait = 0, clock = 0, last = 0;
  /** 0: nothing on. 1: the odd one. 2: the midnight show. */
  const how = (d = time()) => { const m = d.getMonth(), n = d.getDate(), h = d.getHours(); return m === 11 && n === 31 && h >= 18 ? 1 : m === 0 && n === 1 && h === 0 && d.getMinutes() < 12 ? 2 : m === 0 && n === 1 && h < 2 ? 1 : 0; };
  const rocket = () => { const x = 60 + Math.random() * (W - 120), up = 60 + Math.random() * 130; bits.push({ r: true, x, y: H, vy: -(H - up) / 1.1, vx: (Math.random() - 0.5) * 24, up, hue: HUES[Math.floor(Math.random() * HUES.length)], life: 2, age: 0 }); };
  const burst = (b) => { const ring = Math.random() < 0.3, n = ring ? 44 : 84; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.1, v = ring ? 118 : 30 + Math.random() * 125; bits.push({ x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hue: b.hue + (Math.random() - 0.5) * 24, life: 1.3 + Math.random() * 0.7, age: 0 }); } };
  const frame = () => {
    const t = performance.now(), s = Math.min(0.06, (t - last) / 1000); last = t; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; const next = [];
    for (const b of bits) { b.age += s; b.x += b.vx * s; b.y += b.vy * s; if (b.r) { if (b.y <= b.up || b.age > b.life) { burst(b); continue; } g.strokeStyle = `hsl(${b.hue} 90% 82% / .8)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05); g.stroke(); } else { b.vx *= 1 - 0.9 * s; b.vy = b.vy * (1 - 0.9 * s) + 34 * s; const f = 1 - b.age / b.life; if (f <= 0) continue; const glow = Math.min(1, f * 1.9); g.strokeStyle = `hsl(${b.hue} 95% ${62 + f * 26}% / ${glow})`; g.lineWidth = 1.1 + f * 2.2; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.11, b.y - b.vy * 0.11); g.stroke(); } next.push(b); }
    bits = next.concat(bits.filter((b) => !b.r && b.age === 0)); if (!bits.length) { clearInterval(clock); clock = 0; g.clearRect(0, 0, W, H); }
  };
  const tick = () => { const k = how(); if (!k || calm() || document.hidden) { if (bits.length) { bits = []; } wait = 0; return; } if (wait-- > 0) return; wait = k === 2 ? 0 : 6 + Math.floor(Math.random() * 7); rocket(); if (k === 2) { rocket(); if (Math.random() < 0.5) rocket(); } if (!clock) { last = performance.now(); clock = setInterval(frame, 40); } };
  setInterval(tick, 1000); return { how, tick, get busy() { return !!clock; }, get count() { return bits.length; } };
};
