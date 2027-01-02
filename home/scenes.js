// The three drawn places behind the other home screens. Everything is painted here by hand, so there are no picture files.
// Each has a still picture, painted once, and a few small things that move about 15 times a second. The northern lights move 30 times a second, on the graphics chip (aurora-gl.js). Nothing moves in Game mode,
// on battery saver, when he's asked for less motion, or when the home screen can't be seen.
window.jarvisScenes = (() => {
  const still = document.getElementById('scene-still'), live = document.getElementById('scene-live'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const roll = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // the same "random" every time, so a scene never jumps about
  const grad = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, k]) => g.addColorStop(a, k)); return g; }, glow = (c, x, y, r, ...stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([a, k]) => g.addColorStop(a, k)); return g; };
  const poly = (c, k, ...p) => { c.fillStyle = k; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); }, box = (c, k, x, y, w, h, r = 0) => { c.fillStyle = k; c.beginPath(); if (r) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
  const stars = (c, w, h, n, seed) => { const r = roll(seed); for (let i = 0; i < n; i++) { const y = r() * h, a = (1 - y / h) * 0.8 + 0.1; c.fillStyle = `rgba(220,236,246,${(a * (0.35 + r() * 0.65)).toFixed(2)})`; c.beginPath(); c.arc(r() * w, y, 0.5 + r() * 1.1, 0, 7); c.fill(); } };
  /** Tommy, lying down with his nose on his paws. x,y is the floor under his middle. */
  const sleeper = (c, x, y, s, breath, rim) => {
    c.save(); c.translate(x, y); c.scale(s, s); const b = 1 + breath * 0.035, dark = '#0C0A0B', tan = '#C98A4A';
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(4, 2, 98, 9, 0, 0, 7); c.fill();
    c.strokeStyle = dark; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(76, -12); c.quadraticCurveTo(104, -8, 112, -2); c.stroke();
    c.fillStyle = dark; c.beginPath(); c.moveTo(-52, 0); c.bezierCurveTo(-58, -34 * b, -20, -36 * b, 14, -35 * b); c.bezierCurveTo(56, -37 * b, 88, -28 * b, 84, 0); c.closePath(); c.fill();
    c.fillStyle = '#171214'; c.beginPath(); c.ellipse(58, -13 * b, 24, 15 * b, -0.1, 0, 7); c.fill();
    c.strokeStyle = rim; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-50, -20 * b); c.bezierCurveTo(-34, -35 * b, -10, -36 * b, 14, -35 * b); c.bezierCurveTo(52, -37 * b, 80, -30 * b, 84, -9); c.stroke();
    c.fillStyle = tan; c.beginPath(); c.roundRect(-92, -7, 44, 7, 3.5); c.roundRect(44, -6, 28, 6, 3); c.fill();
    c.fillStyle = dark; c.beginPath(); c.ellipse(-62, -20, 20, 14, -0.12, 0, 7); c.fill(); c.beginPath(); c.moveTo(-66, -28); c.quadraticCurveTo(-96, -20, -104, -10); c.quadraticCurveTo(-102, -5, -92, -5); c.lineTo(-58, -8); c.closePath(); c.fill();
    c.fillStyle = tan; c.beginPath(); c.moveTo(-82, -11); c.quadraticCurveTo(-98, -10, -100, -6); c.lineTo(-74, -5); c.closePath(); c.fill(); c.beginPath(); c.arc(-73, -26, 2.2, 0, 7); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.arc(-103, -9, 3.2, 0, 7); c.fill(); c.strokeStyle = '#4A3425'; c.lineWidth = 1.6; c.beginPath(); c.arc(-75, -20, 3.4, 0.2, 2.6); c.stroke();
    c.fillStyle = '#1D1517'; c.beginPath(); c.moveTo(-58, -32); c.bezierCurveTo(-42, -34, -38, -12, -46, -5); c.bezierCurveTo(-56, -4, -62, -18, -58, -32); c.fill(); c.strokeStyle = rim; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-78, -29); c.quadraticCurveTo(-66, -35, -54, -32); c.stroke(); c.restore();
  };

  // ---- Aurora: the northern lights over the docks across the river, and all of it again in the water.
  const lamp = document.getElementById('scene-gl'); let gl = null;
  const AU = { w: 200, h: 96, c: null, hue: 158, want: 158 };
  const aurora = {
    still(c, w, h) {
      const sea = h - 236; c.fillStyle = grad(c, 0, 0, 0, sea, [0, '#030A16'], [0.55, '#06182B'], [1, '#0C2B40']); c.fillRect(0, 0, w, sea); stars(c, w, sea, 260, 7);
      c.fillStyle = grad(c, 0, sea, 0, h, [0, '#0B2A3D'], [0.4, '#06182A'], [1, '#030B17']); c.fillRect(0, sea, w, h - sea);
      poly(c, '#071C2C', [0, sea], [0, sea - 20], [w * 0.12, sea - 30], [w * 0.3, sea - 17], [w * 0.42, sea - 12], [w * 0.42, sea]);
      poly(c, '#051522', [w * 0.36, sea], [w * 0.4, sea - 9], [w, sea - 9], [w, sea]);
      const r = roll(3); for (let i = 0; i < 52; i++) box(c, ['#12374C', '#1B3040', '#33303D', '#143F48'][Math.floor(r() * 4)], w * 0.47 + i * 14, sea - 16 - Math.floor(r() * 3) * 6, 13, 24);
      this.lamps = []; const n = 7, x0 = w * 0.5, gap = (w - x0 - 60) / n;
      for (let i = 0; i < n; i++) { const x = x0 + i * gap, s = 0.92 + (i % 3) * 0.07, up = i % 3 === 1, k = '#030E18'; c.save(); c.translate(x, sea - 9); c.scale(s, s); c.strokeStyle = k; c.lineCap = 'butt';
        c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(6, -128); c.moveTo(44, 0); c.lineTo(40, -128); c.moveTo(2, -52); c.lineTo(43, -52); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(3, -52); c.lineTo(41, -126); c.moveTo(42, -52); c.lineTo(6, -126); c.stroke();
        c.lineWidth = 6; c.beginPath(); c.moveTo(82, -128); c.lineTo(0, -128); if (up) c.lineTo(-38, -206); else c.lineTo(-92, -128); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(18, -128); c.lineTo(26, -170); c.lineTo(34, -128); c.stroke(); c.lineWidth = 1.4; c.beginPath(); c.moveTo(26, -170); c.lineTo(up ? -38 : -84, up ? -206 : -130); c.moveTo(26, -170); c.lineTo(78, -130); c.stroke(); box(c, k, 44, -146, 24, 16); c.restore();
        this.lamps.push([x + 26 * s, sea - 9 - 171 * s], [x + (up ? -38 : -90) * s, sea - 9 - (up ? 207 : 131) * s]); for (const q of [6, 40]) box(c, 'rgba(255,214,140,.85)', x + q * s - 1, sea - 9 - 60 * s, 2.4, 2.4); }
      for (let i = 0; i < 90; i++) { const x = w * 0.4 + r() * w * 0.6, y = sea - 6 - r() * 8; box(c, r() > 0.2 ? `rgba(255,${200 + r() * 40 | 0},130,.9)` : 'rgba(180,226,255,.9)', x, y, 1.8, 1.8); c.fillStyle = grad(c, 0, sea + 2, 0, sea + 60 + r() * 50, [0, 'rgba(255,205,130,.22)'], [1, 'rgba(255,205,130,0)']); c.fillRect(x - 1, sea + 2, 3, 110); }
      this.sea = sea; this.moon = null;
    },
    move(c, w, h, t, big) {
      const a = AU, sea = this.sea, turn = () => { const d = ((a.want - a.hue + 540) % 360) - 180; a.hue += d * (big ? 0.05 : 0.12); };
      if (big && gl && !gl.off) { turn(); if (gl(w, h, sea, t, a.hue)) { this.lights(c, t, true); return; } gl.off = true; lamp.hidden = true; }
      if (!a.c) { a.c = Object.assign(document.createElement('canvas'), { width: a.w, height: a.h }); } const g = a.c.getContext('2d'); turn(); g.clearRect(0, 0, a.w, a.h); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) for (let x = 0; x < a.w; x++) {
        const u = x / a.w, base = 60 - k * 13 + 13 * Math.sin(u * 5.2 + t * 0.11 + k * 2.1) + 6 * Math.sin(u * 13 - t * 0.17 + k), ray = 0.55 + 0.25 * Math.sin(u * 61 + t * 0.5 + k * 4) + 0.2 * Math.sin(u * 137 - t * 0.83), tall = (30 + 22 * Math.sin(u * 3.1 - t * 0.09 + k * 1.7)) * (0.6 + 0.6 * ray), hush = 0.35 + 0.65 * Math.pow(Math.sin(u * 2.3 + t * 0.06 + k * 1.3), 2), p = 0.42 * ray * hush * (1 - k * 0.2);
        const gr = g.createLinearGradient(0, base - tall, 0, base + 5); gr.addColorStop(0, `hsla(${a.hue + 95},80%,55%,0)`); gr.addColorStop(0.45, `hsla(${a.hue + 60},75%,55%,${(p * 0.6).toFixed(3)})`); gr.addColorStop(0.88, `hsla(${a.hue},90%,60%,${p.toFixed(3)})`); gr.addColorStop(1, `hsla(${a.hue},90%,60%,0)`); g.fillStyle = gr; g.fillRect(x, base - tall, 1, tall + 5);
      }
      g.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage(a.c, 0, 0, w, sea - 40);
      c.save(); c.globalAlpha = 0.34; c.beginPath(); c.rect(0, sea, w, h - sea); c.clip(); c.translate(0, sea); c.scale(1, -1); for (let i = 0; i < 24; i++) { const y = i * 10; c.drawImage(a.c, 0, a.h * (1 - (i + 1) / 24), a.w, a.h / 24, Math.sin(t * 1.3 + i * 0.9) * (1.5 + i * 0.35) - 8, -y - 10, w + 16, 10.6); } c.restore();
      this.lights(c, t);
    },
    /** The red lamps on the cranes, coming and going slowly. */
    lights(c, t, wipe) { if (wipe) for (const [x, y] of this.lamps) c.clearRect(x - 14, y - 14, 28, 28);
      this.lamps.forEach(([x, y], i) => { const on = Math.pow(Math.max(0, Math.sin(t * 1.5 + i * 0.35)), 3); c.fillStyle = glow(c, x, y, 13, [0, `rgba(255,84,70,${(0.95 * on).toFixed(2)})`], [0.2, `rgba(255,84,70,${(0.5 * on).toFixed(2)})`], [1, 'rgba(255,84,70,0)']); c.fillRect(x - 13, y - 13, 26, 26); });
    },
  };

  // ---- Fireside: a dark room, the stove lit, and Tommy asleep in front of it.
  const F = { bits: [] };
  /** One tongue of flame, standing on x,y. */
  const tongue = (c, x, y, wide, tall, lean, k) => { c.fillStyle = k; c.beginPath(); c.moveTo(x - wide / 2, y); c.bezierCurveTo(x - wide * 0.72, y - tall * 0.42, x - wide * 0.1 + lean * 0.3, y - tall * 0.5, x + lean, y - tall); c.bezierCurveTo(x + wide * 0.22 + lean * 0.5, y - tall * 0.58, x + wide * 0.78, y - tall * 0.4, x + wide / 2, y); c.closePath(); c.fill(); };
  const fireside = {
    still(c, w, h) {
      const floor = h - 196; this.floor = floor; const sx = 232; this.sx = sx; c.fillStyle = grad(c, 0, 0, 0, floor, [0, '#150D0C'], [1, '#241512']); c.fillRect(0, 0, w, floor);
      // the brick chimney breast behind the stove
      const r = roll(11), bx = 46, bw = 372; c.save(); c.beginPath(); c.rect(bx, 0, bw, floor); c.clip(); c.fillStyle = '#1B100E'; c.fillRect(bx, 0, bw, floor); for (let y = floor - 21, k = 0; y > -24; y -= 23, k++) for (let x = bx - (k % 2 ? 30 : 0); x < bx + bw; x += 60) { const v = r(); box(c, `rgb(${62 + v * 22 | 0},${32 + v * 12 | 0},${26 + v * 9 | 0})`, x + 1.5, y, 57, 20, 2); } c.restore();
      c.fillStyle = grad(c, bx, 0, bx + bw, 0, [0, 'rgba(10,6,6,.75)'], [0.3, 'rgba(10,6,6,.1)'], [0.7, 'rgba(10,6,6,.1)'], [1, 'rgba(10,6,6,.75)']); c.fillRect(bx, 0, bw, floor); c.fillStyle = grad(c, 0, 0, 0, floor, [0, 'rgba(12,7,7,.92)'], [0.5, 'rgba(12,7,7,.35)'], [1, 'rgba(12,7,7,0)']); c.fillRect(bx, 0, bw, floor);
      // floorboards
      c.fillStyle = grad(c, 0, floor, 0, h, [0, '#3A2116'], [0.35, '#24140F'], [1, '#120A09']); c.fillRect(0, floor, w, h - floor); c.strokeStyle = 'rgba(0,0,0,.33)'; c.lineWidth = 2; for (let i = -14; i < 26; i++) { c.beginPath(); c.moveTo(sx + i * 74, floor); c.lineTo(sx + i * 190, h); c.stroke(); }
      poly(c, '#3B3433', [bx - 8, floor + 20], [bx + 18, floor - 7], [bx + bw - 18, floor - 7], [bx + bw + 8, floor + 20]); box(c, '#2A2424', bx - 8, floor + 20, bw + 16, 9);
      // light on the bricks and floor
      c.globalCompositeOperation = 'lighter'; c.fillStyle = glow(c, sx, floor - 120, 420, [0, 'rgba(255,128,44,.30)'], [0.4, 'rgba(255,100,36,.12)'], [1, 'rgba(255,90,30,0)']); c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
      // the stove, and its pipe up the chimney
      const iron = '#0E0D0F', y = floor - 8; box(c, iron, sx - 21, 0, 42, y - 226); c.fillStyle = grad(c, sx - 21, 0, sx + 21, 0, [0, 'rgba(255,160,90,0)'], [0.75, 'rgba(255,170,100,.13)'], [1, 'rgba(0,0,0,.4)']); c.fillRect(sx - 21, 0, 42, y - 226); box(c, '#1A181B', sx - 27, y - 262, 54, 12, 3); box(c, '#1A181B', sx - 32, y - 238, 64, 12, 3);
      for (const q of [-1, 1]) poly(c, iron, [sx + q * 104, y - 24], [sx + q * 82, y - 24], [sx + q * 88, y], [sx + q * 108, y]); box(c, iron, sx - 116, y - 214, 232, 192, 9); box(c, '#1C1A1D', sx - 128, y - 228, 256, 17, 5); c.fillStyle = 'rgba(255,190,120,.22)'; c.fillRect(sx - 124, y - 228, 248, 2); box(c, '#1C1A1D', sx - 120, y - 30, 240, 10, 3);
      box(c, '#232024', sx - 97, y - 198, 194, 158, 13); this.glass = [sx - 82, y - 184, 164, 130]; box(c, '#120605', ...this.glass, 7); box(c, '#8B8186', sx + 89, y - 135, 6, 34, 3); c.fillStyle = '#4B454A'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(sx - 32 + i * 16, y - 35.500, 3, 0, 7); c.fill(); }
      // a basket of logs
      const lx = bx + bw + 40, ly = floor + 66; for (const [a, b] of [[0, 0], [34, 2], [16, -26], [50, -24], [32, -48]]) { c.fillStyle = '#5B3A24'; c.beginPath(); c.arc(lx + a + 14, ly + b - 26, 17, 0, 7); c.fill(); c.fillStyle = '#C79A63'; c.beginPath(); c.arc(lx + a + 14, ly + b - 26, 13.500, 0, 7); c.fill(); c.strokeStyle = 'rgba(110,68,36,.65)'; c.lineWidth = 1.2; for (const q of [4, 8]) { c.beginPath(); c.arc(lx + a + 14, ly + b - 26, q, 0, 7); c.stroke(); } }
      poly(c, '#4A2F1D', [lx - 10, ly - 34], [lx + 74, ly - 34], [lx + 66, ly + 8], [lx - 2, ly + 8]); c.strokeStyle = 'rgba(0,0,0,.32)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(lx - 9 + i * 2, ly - 25 + i * 10); c.lineTo(lx + 73 - i * 2, ly - 25 + i * 10); c.stroke(); }
      // the rug
      c.save(); c.translate(sx + 6, floor + 74); c.scale(1, 0.2); c.fillStyle = '#16303B'; c.beginPath(); c.arc(0, 0, 214, 0, 7); c.fill(); for (const [q, k] of [[192, '#2B6A78'], [172, '#16303B'], [150, '#C98A4A'], [140, '#16303B']]) { c.fillStyle = k; c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); } c.restore();
    },
    move(c, w, h, t) {
      const sx = this.sx, floor = this.floor, [gx, gy, gw, gh] = this.glass;
      const f = 0.82 + 0.1 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1 + 1); c.clearRect(0, 0, w, h); c.save(); c.beginPath(); c.roundRect(gx, gy, gw, gh, 7); c.clip(); c.fillStyle = glow(c, gx + gw / 2, gy + gh, gw * 0.9, [0, `rgba(255,110,30,${(0.65 * f).toFixed(2)})`], [1, 'rgba(120,20,5,0)']); c.fillRect(gx, gy, gw, gh); for (const [n, wide, tall, k] of [[7, 46, 112, 'rgba(206,52,14,.62)'], [6, 38, 88, 'rgba(255,110,24,.72)'], [5, 30, 64, 'rgba(255,172,52,.82)'], [4, 20, 38, 'rgba(255,236,168,.9)']]) for (let i = 0; i < n; i++) { const q = i * 2.4 + n * 1.7, m = Math.sin(((i + 0.5) / n) * Math.PI), up = tall * (0.45 + 0.55 * m) * (0.78 + 0.16 * Math.sin(t * 6.1 + q) + 0.12 * Math.sin(t * 10.7 + q * 2)); tongue(c, gx + 14 + ((i + 0.5) / n) * (gw - 28) + Math.sin(t * 3.1 + q) * 3, gy + gh - 4, wide, up, Math.sin(t * 4.3 + q) * 11, k); }
      for (const [x, y, a] of [[gx + 28, gy + gh - 15, 0.07], [gx + 60, gy + gh - 24, -0.16]]) { c.save(); c.translate(x, y); c.rotate(a); box(c, '#1C0C07', 0, -8, 92, 17, 8); c.fillStyle = `rgba(255,120,40,${(0.35 + 0.35 * f).toFixed(2)})`; for (let i = 0; i < 6; i++) c.fillRect(8 + i * 14, -4 + (i % 2) * 5, 7, 2); c.restore(); } c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.moveTo(gx + 96, gy); c.lineTo(gx + 128, gy); c.lineTo(gx + 70, gy + gh); c.lineTo(gx + 38, gy + gh); c.fill(); c.restore();
      c.globalCompositeOperation = 'lighter'; c.fillStyle = glow(c, sx, floor - 100, 340, [0, `rgba(255,130,50,${(0.17 * f).toFixed(3)})`], [1, 'rgba(255,100,30,0)']); c.fillRect(0, 0, 640, h); c.save(); c.translate(sx, floor + 44); c.scale(1, 0.24); c.fillStyle = glow(c, 0, 0, 330, [0, `rgba(255,140,60,${(0.42 * f).toFixed(3)})`], [1, 'rgba(255,120,40,0)']); c.beginPath(); c.arc(0, 0, 330, 0, 7); c.fill(); c.restore(); c.globalCompositeOperation = 'source-over';
      sleeper(c, sx + 10, floor + 80, 1.22, Math.sin(t * 1.25), `rgba(255,160,84,${(0.5 + 0.35 * f).toFixed(2)})`);
      if (F.bits.length < 7 && Math.random() < 0.05) F.bits.push({ x: gx + 20 + Math.random() * 120, y: gy + 20, v: 0.8 + Math.random(), a: 1, s: Math.random() * 6 }); F.bits = F.bits.filter((b) => { b.y -= b.v; b.x += Math.sin(t * 2 + b.s) * 0.6; b.a -= 0.009; if (b.a <= 0) return false; c.fillStyle = `rgba(255,${150 + 60 * b.a | 0},80,${(b.a * 0.8).toFixed(2)})`; c.beginPath(); c.arc(b.x, b.y, 1.5, 0, 7); c.fill(); return true; });
    },
  };

  // ---- The Orwell: the big bridge at dusk, cars going home over it, and a sailing barge on her way up to Ipswich.
  const orwell = {
    still(c, w, h) {
      const sea = h - 214, deck = (x) => sea - 118 - 34 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x + 200) / (w + 400)))); this.sea = sea; this.deck = deck; c.fillStyle = grad(c, 0, 0, 0, sea, [0, '#0A0F26'], [0.45, '#1B2047'], [0.76, '#4A3160'], [0.92, '#A2525F'], [1, '#E08A5E']); c.fillRect(0, 0, w, sea); stars(c, w, sea * 0.62, 170, 23);
      c.fillStyle = 'rgba(248,236,214,.95)'; c.beginPath(); c.arc(w - 214, 208, 30, 0, 7); c.fill(); c.fillStyle = '#141A3B'; c.beginPath(); c.arc(w - 201, 200, 27, 0, 7); c.fill(); c.fillStyle = glow(c, w - 214, 208, 150, [0, 'rgba(250,226,190,.16)'], [1, 'rgba(250,226,190,0)']); c.fillRect(w - 364, 58, 300, 300);
      const r = roll(5); for (const [k, up, seed] of [['#3B2A50', 40, 1], ['#241D3D', 24, 5]]) { c.fillStyle = k; c.beginPath(); c.moveTo(0, sea); for (let x = 0; x <= w; x += 9) c.lineTo(x, sea - up - 9 * Math.sin(x / 170 + seed) - 5 * Math.sin(x / 47 + seed * 2) - r() * 6); c.lineTo(w, sea); c.fill(); }
      c.fillStyle = grad(c, 0, sea, 0, h, [0, '#B8655E'], [0.14, '#6A3F62'], [0.42, '#262650'], [1, '#0B1028']); c.fillRect(0, sea, w, h - sea);
      // piers in pairs, wider apart in the middle, then the deck, deeper over each pier
      const k = '#0D1024', p = []; for (let x = -40, gap = 118; x < w + 60; x += gap) { p.push(x); gap = Math.abs(x - w * 0.6) < 190 ? 236 : 128; } this.piers = p; for (const x of p) { const y = deck(x); poly(c, k, [x - 11, sea + 4], [x - 7, y], [x - 1.500, y], [x - 2.500, sea + 4]); poly(c, k, [x + 11, sea + 4], [x + 7, y], [x + 1.500, y], [x + 2.500, sea + 4]); box(c, '#171A35', x - 15, sea - 1, 30, 7, 2); }
      c.fillStyle = k; c.beginPath(); c.moveTo(-10, deck(-10) - 7); for (let x = -10; x <= w + 10; x += 10) c.lineTo(x, deck(x) - 7); for (let x = w + 10; x >= -10; x -= 5) { let near = 1e9, gap = 128; for (let i = 0; i < p.length; i++) { const d = Math.abs(x - p[i]); if (d < near) { near = d; gap = Math.min(236, Math.abs((p[i + (x > p[i] ? 1 : -1)] ?? p[i] + 128) - p[i])); } } const m = Math.max(0, 1 - near / (gap / 2)); c.lineTo(x, deck(x) + 6 + 15 * m * m * (gap / 160)); } c.fill();
      c.strokeStyle = 'rgba(255,196,160,.3)'; c.lineWidth = 1.2; c.beginPath(); for (let x = 0; x <= w; x += 10) c[x ? 'lineTo' : 'moveTo'](x, deck(x) - 7.500); c.stroke(); for (let x = 30; x < w; x += 64) { const y = deck(x) - 7; c.strokeStyle = k; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 15); c.lineTo(x + 5, y - 17); c.stroke(); c.fillStyle = glow(c, x + 5, y - 16, 12, [0, 'rgba(255,214,150,.9)'], [0.15, 'rgba(255,200,130,.4)'], [1, 'rgba(255,190,120,0)']); c.fillRect(x - 8, y - 29, 26, 26); }
      // near bank
      c.fillStyle = '#080B1C'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h - 62); for (let x = 0; x <= w * 0.46; x += 6) c.lineTo(x, h - 62 + 62 * Math.pow(x / (w * 0.46), 2) - r() * 9 * (1 - x / (w * 0.46))); c.lineTo(w * 0.46, h); c.fill();
      this.cars = Array.from({ length: 16 }, (_, i) => ({ x: r() * w, v: (0.9 + r() * 0.7) * (i % 2 ? 1 : -1) }));
    },
    barge(c, x, y, s) {
      c.save(); c.translate(x, y); c.scale(s, s); const k = '#0A0C1D'; c.fillStyle = k; c.beginPath(); c.moveTo(-92, -10); c.quadraticCurveTo(-88, 5, -74, 6); c.lineTo(76, 6); c.quadraticCurveTo(92, 2, 98, -18); c.quadraticCurveTo(20, -7, -92, -10); c.fill(); c.strokeStyle = '#6A3B3A'; c.lineWidth = 2; c.beginPath(); c.moveTo(-90, -7); c.quadraticCurveTo(20, -3, 95, -14); c.stroke();
      c.strokeStyle = k; c.lineWidth = 3.500; c.beginPath(); c.moveTo(34, -10); c.lineTo(34, -150); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(34, -150); c.lineTo(34, -196); c.moveTo(-70, -10); c.lineTo(-70, -72); c.moveTo(98, -18); c.lineTo(128, -30); c.stroke();
      const sail = (a, ...p) => { c.fillStyle = a; c.beginPath(); p.forEach((q, i) => (i ? c.quadraticCurveTo(...q) : c.moveTo(...q))); c.closePath(); c.fill(); }; sail('#7C3230', [30, -18], [32, -80, 32, -146], [-20, -150, -62, -168], [-50, -90, -58, -22], [-10, -14, 30, -18]); sail('#933F37', [31, -150], [31, -172, 34, -194], [-14, -186, -58, -172], [-20, -158, 31, -150]); sail('#8A3A34', [40, -146], [82, -80, 120, -32], [80, -26, 42, -22], [44, -80, 40, -146]); sail('#6D2B2C', [-73, -70], [-72, -40, -72, -16], [-96, -14, -106, -18], [-98, -48, -73, -70]);
      c.strokeStyle = 'rgba(20,8,14,.6)'; c.lineWidth = 1.500; c.beginPath(); c.moveTo(32, -20); c.lineTo(-61, -167); c.stroke(); c.fillStyle = 'rgba(255,170,110,.12)'; c.fillRect(-58, -160, 3, 130); c.restore();
    },
    move(c, w, h, t) {
      const sea = this.sea, deck = this.deck; c.clearRect(0, 0, w, h);
      for (const q of this.cars) { q.x += q.v * 1.6; if (q.x > w + 20) q.x = -20; if (q.x < -20) q.x = w + 20; const y = deck(q.x) - (q.v > 0 ? 9.500 : 11.500), k = q.v > 0 ? '255,240,206' : '255,92,72'; c.fillStyle = glow(c, q.x, y, 8, [0, `rgba(${k},1)`], [0.2, `rgba(${k},.6)`], [1, `rgba(${k},0)`]); c.fillRect(q.x - 8, y - 8, 16, 16); const ry = sea + (sea - y) * 0.62; if (ry < h) { c.fillStyle = `rgba(${k},.16)`; c.fillRect(q.x - 1.500 + Math.sin(t * 2 + q.x) * 2, ry - 12, 3, 24); } }
      for (const p of this.piers) { c.fillStyle = 'rgba(9,11,28,.28)'; for (let i = 0; i < 7; i++) c.fillRect(p - 9 + Math.sin(t * 1.6 + i * 1.3) * (1 + i * 0.5), sea + 6 + i * 9, 18, 6); }
      const bx = ((t * 5.5 + w * 0.62 + 230) % (w + 460)) - 230, by = sea + 74 + Math.sin(t * 0.9) * 1.5; c.save(); c.globalAlpha = 0.22; c.translate(0, by + 8); c.scale(1, -0.6); this.barge(c, bx, 0, 1.05); c.restore(); this.barge(c, bx, by, 1.05); c.fillStyle = glow(c, bx - 96, by - 26, 20, [0, 'rgba(255,214,140,.95)'], [0.18, 'rgba(255,200,120,.5)'], [1, 'rgba(255,190,110,0)']); c.fillRect(bx - 118, by - 48, 44, 44);
      for (let i = 0; i < 46; i++) { const y = sea + 5 + Math.pow(i / 46, 1.5) * (h - sea), s = 12 + (y - sea) * 0.35, x = ((i * 397.3 + Math.sin(t * 0.5 + i) * 14 + t * (3 + i * 0.12)) % (w + 120)) - 60, a = 0.10 + 0.10 * Math.sin(t * 1.4 + i * 2.1); c.fillStyle = `rgba(255,186,150,${Math.max(0.02, a * (1 - (y - sea) / (h - sea) * 0.7)).toFixed(3)})`; c.fillRect(x, y, s, 1.4); }
    },
  };

  const all = { aurora, fireside, orwell }; let now = null, clock = 0, hold = true, W = 0, H = 0, T = 8, last = 0;   // T only runs while things are moving, so a scene that was held never leaps when it's next drawn
  const size = () => { const w = innerWidth, h = innerHeight; W = w; H = h; for (const c of [still, live]) { const z = c === live && now === 'aurora' ? 1 : devicePixelRatio; c.width = Math.round(w * z); c.height = Math.round(h * z); c.getContext('2d').setTransform(z, 0, 0, z, 0, 0); } }, frame = () => { const t = performance.now(); if (clock && last) T += Math.min(0.1, (t - last) / 1000); last = clock ? t : 0; all[now].move(live.getContext('2d'), W, H, T, true); };
  // Each picture is followed by a rest at least four times as long as it took, so a scene can never keep the laptop busy.
  const next = (ms) => { clock = setTimeout(() => { const t = performance.now(); frame(); const took = performance.now() - t; next(now === 'aurora' && !lamp.hidden ? Math.max(8, 33 - took, took * 2) : Math.max(now === 'aurora' ? 90 : 60, took * 4)); }, ms); }, halt = () => { clearTimeout(clock); clock = 0; last = 0; };
  const go = () => { const on = !!now && !hold && !calm.matches && !document.hidden; if (on && !clock) next(60); else if (!on) halt(); };
  const paint = () => { if (!now) return; if (now === 'aurora' && gl === null) gl = (window.jarvisAurora && window.jarvisAurora(lamp)) || false; lamp.hidden = !(now === 'aurora' && gl && !gl.off); size(); all[now].still(still.getContext('2d'), W, H); frame(); };
  addEventListener('resize', () => { clearTimeout(paint.t); paint.t = setTimeout(paint, 120); }); document.addEventListener('visibilitychange', go); calm.addEventListener('change', go);
  return { show(id) { now = Object.hasOwn(all, id) ? id : null; halt(); still.hidden = live.hidden = !now; lamp.hidden = true; if (now) paint(); go(); }, still(x) { hold = x; go(); }, hue(n) { AU.want = n; if (now === 'aurora' && !clock) { AU.hue = n; frame(); } }, get moving() { return !!clock; },
    /** A small picture of each one, for choosing between them. */
    small(id, w, h) { const c = document.createElement('canvas'), k = 900 / 810, W0 = 1440 * k, a = all[id], keep = { ...a }; c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); if (!a) return c; const s = (h * 2) / 900; const big = document.createElement('canvas'); big.width = c.width; big.height = c.height; const b = big.getContext('2d'); for (const x of [g, b]) x.setTransform(s, 0, 0, s, 0, 0); a.still(g, W0, 900); a.move(b, W0, 900, id === 'orwell' ? 60 : 8); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(big, 0, 0); Object.assign(a, keep); return c; } };
})();
