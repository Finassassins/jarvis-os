// The real sky behind the Rooftops home screen: light and dark by the real sunrise and sunset, cloud, rain, snow and fog from the Mac's
// forecast, and the moon as it really is tonight. With no forecast, or switched off, it's the plain night it always was.
window.jarvisSky = ({ calm }) => {
  const $ = (i) => document.getElementById(i), back = $('sky'), air = $('air'), g = air.getContext('2d'), W = air.width = 960, H = air.height = 540, NS = 'http://www.w3.org/2000/svg', svg = $('scene'), DAY = 864e5;
  let on = true, w = null, still = true, clock = 0, bits = [], kind = '', last = 0, said = ''; try { on = localStorage.getItem('sky') !== 'no'; } catch {}
  const sort = (c) => (c === 0 ? 'clear' : c <= 2 ? 'part' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : 'rain');
  /** How far through the month the moon is: 0 new, 0.5 full. Counted from a new moon on 6 January 2000. */
  const moonAge = (t) => { const x = ((t - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588853) % 1; return x < 0 ? x + 1 : x; };
  /** The lit part of a small moon as a path, as it looks from here: growing moons are lit on the right. */
  const moonPath = (p, r) => { const k = Math.cos(p * 2 * Math.PI), grow = p < 0.5, a = `M0 ${-r}A${r} ${r} 0 0 ${grow ? 1 : 0} 0 ${r}`, rx = Math.abs(k) * r; return `${a}A${rx.toFixed(2)} ${r} 0 0 ${(k > 0) === grow ? 0 : 1} 0 ${-r}Z`; };
  /** What the sky should look like: light 0 to 1, warm 0 to 1 near sunrise and sunset, and where the sun or moon is on its way over. */
  const read = (x, now = Date.now()) => {
    if (!x || !x.days || !x.days.length || !x.hours || !x.hours.length) return null; const d = x.days[0], up = Date.parse(d.sunrise), down = Date.parse(d.sunset); if (!(up < down)) return null; const M = 60000, ramp = (a, b) => Math.min(1, Math.max(0, (now - a) / (b - a)));
    const light = Math.min(ramp(up - 40 * M, up + 30 * M), 1 - ramp(down - 30 * M, down + 40 * M)), near = Math.min(Math.abs(now - up), Math.abs(now - down)), day = now > up && now < down, p = day ? (now - up) / (down - up) : now >= down ? (now - down) / (up + DAY - down) : (now - down + DAY) / (up - down + DAY), h = x.hours.filter((q) => Date.parse(q.t) <= now).at(-1) || x.hours[0];
    return { light, warm: Math.max(0, 1 - near / (55 * M)), day, p: Math.min(1, Math.max(0, p)), kind: sort(h.code), moon: moonAge(now) };
  };
  const mix = (a, b, p) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - p) + parseInt(b.slice(i, i + 2), 16) * p).toString(16).padStart(2, '0')).join('');
  const el = (n, a) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; }, orb = el('g', { id: 'orb' }), halo = el('circle', { r: 62, fill: 'url(#orbglow)' }), glow = el('radialGradient', { id: 'orbglow' }), dim = el('circle', { r: 21, fill: '#20374B' }), lit = el('path', {}), snow = el('path', { d: 'M62 482H292M410 520H652M712 584L836 462L962 584M1022 496H1396M92 430H132M600 470H644M902 452H936M1040 446H1088', fill: 'none', stroke: '#E9F2F8', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  glow.append(el('stop', { offset: '.3', 'stop-opacity': '.45' }), el('stop', { offset: '1', 'stop-opacity': '0' })); orb.append(glow, halo, dim, lit); svg.insertBefore(orb, $('corebox')); svg.insertBefore(snow, $('w-internet')); const hills = [...svg.querySelectorAll('path[fill="#122B40"]')], stars = svg.querySelector('g[fill="#9DB8C9"]'); hills.forEach((h) => { h.dataset.was = '#122B40'; });
  const make = () => { const r = Math.random, n = kind === 'rain' ? 130 : kind === 'snow' ? 110 : kind === 'fog' ? 7 : 0; bits = Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, z: 0.4 + r() * 0.6, s: r() * 6.3 })); };
  const paint = (dt) => {
    g.clearRect(0, 0, W, H); if (!bits.length) return;
    if (kind === 'rain') { g.strokeStyle = 'rgba(178,212,234,.34)'; g.lineWidth = 1.1; g.beginPath(); for (const b of bits) { b.y += 560 * b.z * dt; b.x -= 70 * b.z * dt; if (b.y > H) { b.y = -20; b.x = Math.random() * (W + 60); } g.moveTo(b.x, b.y); g.lineTo(b.x + 2.2 * b.z, b.y - 17 * b.z); } g.stroke(); }
    else if (kind === 'snow') { g.fillStyle = 'rgba(238,246,252,.75)'; g.beginPath(); for (const b of bits) { b.s += dt; b.y += 34 * b.z * dt; b.x += Math.sin(b.s) * 12 * dt; if (b.y > H) { b.y = -5; b.x = Math.random() * W; } const r = 0.7 + 1.5 * b.z; g.moveTo(b.x + r, b.y); g.arc(b.x, b.y, r, 0, 7); } g.fill(); }
    else for (const b of bits) { b.x += 5 * b.z * dt; if (b.x > W + 260) b.x = -260; const y = 250 + b.s * 42, q = g.createRadialGradient(b.x, y, 0, b.x, y, 260); q.addColorStop(0, 'rgba(178,198,212,.15)'); q.addColorStop(1, 'rgba(178,198,212,0)'); g.fillStyle = q; g.save(); g.translate(0, y * 0.72); g.scale(1, 0.28); g.fillRect(b.x - 260, y - 260, 520, 520); g.restore(); }
  };
  const step = () => { const t = performance.now(), dt = Math.min(0.15, (t - last) / 1000); last = t; paint(dt); };
  const move = () => { air.hidden = !bits.length || still || calm(); back.hidden = !document.body.dataset.sky; const go = bits.length && !still && !calm() && !document.hidden; if (go && !clock) { last = performance.now(); clock = setInterval(step, 66); } else if (!go && clock) { clearInterval(clock); clock = 0; } if (!go) { if (still || calm()) g.clearRect(0, 0, W, H); } };
  const draw = (now = Date.now()) => {
    const s = on ? read(w, now) : null, root = document.documentElement; document.body.dataset.sky = s ? s.kind : ''; orb.style.display = s && s.kind !== 'fog' ? '' : 'none'; snow.style.display = s && s.kind === 'snow' ? '' : 'none';
    if (!s) { back.style.background = ''; root.style.removeProperty('--skysoft'); stars.style.opacity = ''; for (const h of hills) h.setAttribute('fill', h.dataset.was); kind = ''; bits = []; g.clearRect(0, 0, W, H); move(); return s; }
    const grey = { clear: 0, part: 0.15, cloud: 0.55, fog: 0.75, rain: 0.7, snow: 0.6 }[s.kind], top = mix(mix('#081626', '#1B4A73', s.light), mix('#0B1722', '#33495A', s.light), grey), low = mix(mix(mix('#12283C', '#33708F', s.light), mix('#14242F', '#4A6272', s.light), grey), '#A8583E', s.warm * (1 - grey) * 0.85); back.style.background = `linear-gradient(${top}, ${mix(top, low, 0.45)} 45%, ${low} 78%)`;
    for (const h of hills) h.setAttribute('fill', mix(mix('#122B40', '#1F4A63', s.light), '#3A3440', s.warm * 0.5)); root.style.setProperty('--skysoft', mix('#A9BECB', '#D9E7F0', Math.max(s.light, s.warm))); stars.style.opacity = ((1 - s.light) * (1 - s.warm * 0.6) * (1 - grey)).toFixed(2);
    orb.setAttribute('transform', `translate(${(740 + 300 * s.p).toFixed(0)} ${(300 - 165 * Math.sin(Math.PI * s.p)).toFixed(0)})${s.day ? '' : ' rotate(-18)'}`); orb.style.opacity = { clear: 1, part: 0.95, cloud: 0.28, rain: 0.16, snow: 0.24 }[s.kind] || 0; lit.setAttribute('d', s.day ? 'M0 -21A21 21 0 1 1 -0.01 -21Z' : moonPath(s.moon, 21)); lit.setAttribute('fill', s.day ? mix('#FFE08A', '#FFB070', s.warm) : '#EFEBD8'); for (const q of glow.children) q.setAttribute('stop-color', s.day ? '#FFD98A' : '#CFE2F2'); dim.style.display = s.day ? 'none' : '';
    const k = ['rain', 'snow', 'fog'].includes(s.kind) ? s.kind : ''; if (k !== kind) { kind = k; make(); } move(); return s;
  };
  move(); document.addEventListener('visibilitychange', move); setInterval(() => draw(), 60000);
  return { set(x) { const k = JSON.stringify(x && [x.hours && x.hours[0], x.days && x.days[0]]); if (x) w = x; if (k !== said) { said = k; draw(); } }, still(x) { if (x !== still) { still = x; move(); } }, get on() { return on; }, turn(x) { on = x; try { localStorage.setItem('sky', x ? 'yes' : 'no'); } catch {} draw(); }, draw, read, moonAge, moonPath, get busy() { return !!clock; } };
};
