// "Good night": the windows go out one by one, Tommy curls up, tomorrow's weather shows, and the laptop goes to sleep. Anything pressed stops it.
window.jarvisNight = ({ os, calm, nap, quiet, done }) => {
  const box = document.getElementById('night'), $ = (i) => document.getElementById(i), NS = 'http://www.w3.org/2000/svg', S = (n, a) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; }, wait = (ms) => new Promise((r) => setTimeout(r, ms)); let go = 0;
  const PANES = [[24, 590], [72, 590], [120, 590], [232, 590], [280, 590], [400, 622], [448, 622], [600, 622], [648, 622], [760, 604], [888, 604], [824, 532], [1000, 606], [1048, 606], [1290, 606], [1338, 606], [1386, 606]];
  const roofs = () => { const s = document.getElementById('scene').cloneNode(true); s.removeAttribute('id'); for (const e of s.querySelectorAll('#corebox,.win,.puff')) e.remove(); for (const e of s.querySelectorAll('[id]')) e.removeAttribute('id'); s.append(...PANES.map(([x, y]) => { const g = S('g', { class: 'pane' }); g.append(S('rect', { x, y, width: 34, height: 40 }), S('path', { d: `M${x + 17} ${y}v40M${x} ${y + 20}h34` })); return g; })); return s; };
  const time = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, a) => `${a.toLowerCase()}m`);
  /** What the morning looks like, from what's really known. After midnight that's today. */
  const ahead = (st, list, now = new Date()) => {
    const d = new Date(now); if (now.getHours() >= 5) d.setDate(d.getDate() + 1); const day = now.getHours() >= 5 ? 'Tomorrow' : 'Today', key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, w = st && st.weather && (st.weather.days || []).find((x) => x.d === key), first = list.filter((r) => r.kind !== 'timer' && new Date(r.at).toDateString() === d.toDateString() && r.at > +now).sort((a, b) => a.at - b.at)[0];
    return { day: w, weather: w ? `${day}: ${window.jarvisWeather.word(w.code).toLowerCase()}, ${w.lo}° to ${w.hi}°${w.rain >= 30 ? `, ${w.rain}% chance of rain` : ''}.${w.sunrise ? ` Light at ${time(w.sunrise)}.` : ''}` : '', first: first ? `First up: ${first.text || (first.kind === 'alarm' ? 'your alarm' : 'a reminder')} at ${time(first.at)}.` : '' };
  };
  const stop = () => { if (!go) return; go = 0; if (box.open) box.close(); }, any = (e) => { if (e.type === 'keydown' && e.repeat) return; e.preventDefault(); e.stopPropagation(); stop(); };
  box.addEventListener('pad', stop); box.addEventListener('close', () => { go = 0; removeEventListener('keydown', any, true); removeEventListener('pointerdown', any, true); $('night-scene').replaceChildren(); document.body.classList.remove('asleep'); done(); });
  const start = async (st, list) => {
    if (go) return; const me = go = performance.now(), on = () => go === me, a = ahead(st, list), slow = !calm(), sc = roofs(), tom = document.createElement('canvas'); tom.width = 600; tom.height = 340; $('night-scene').replaceChildren(sc, tom); $('night-hi').textContent = `Good night${st && st.name ? `, ${st.name}` : ''}.`; $('night-wx').replaceChildren(...(a.day ? [window.jarvisWeather.icon(a.day.code, true)] : []), document.createTextNode(a.weather)); $('night-first').textContent = a.first; $('night-say').textContent = ''; box.className = ''; for (const d of document.querySelectorAll('dialog[open]')) if (d !== box) d.close(); box.showModal(); $('night-no').focus(); addEventListener('keydown', any, true); addEventListener('pointerdown', any, true); document.body.classList.add('asleep');
    const g = tom.getContext('2d'); nap(g, 1); let t = 0; const dog = slow && setInterval(() => { if (!on()) return clearInterval(dog); nap(g, t += 0.15); }, 150);
    try {
      const panes = [...sc.querySelectorAll('.pane')].map((p, i) => [(i * 7) % 17, p]).sort((x, y) => x[0] - y[0]); await wait(slow ? 900 : 100); for (const [, p] of panes) { if (!on()) return; p.classList.add('out'); if (slow) await wait(300); } if (!on()) return; box.classList.add('dark');
      const busy = await quiet(); if (!on()) return; if (busy) { $('night-say').textContent = busy; await wait(9000); return on() && stop(); }
      for (let n = 5; n; n--) { $('night-say').textContent = `Going to sleep in ${n}. Press anything to stay up.`; await wait(1000); if (!on()) return; } $('night-say').textContent = ''; box.classList.add('gone'); await wait(slow ? 900 : 0); if (!on()) return;
      if (!await os.act('sleep')) { box.classList.remove('gone'); $('night-say').textContent = 'It wouldn’t go to sleep just now. Lock works instead.'; await wait(6000); } else await wait(3000); if (on()) stop();
    } finally { clearInterval(dog); }
  };
  return { start, stop, ahead, get on() { return !!go; } };
};
