// The home screens he can switch between. Rooftops is the first one; the other three are the same apps and buttons, laid out another way.
// Keys: arrows move, Enter opens, and anything typed goes to the assistant. A games controller works too: left stick or arrows,
// cross opens, circle goes back, and L1 and R1 change the home screen.
window.jarvisHomes = ({ os, open, back, pictures, note }) => {
  const $ = (i) => document.getElementById(i), mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }, body = document.body, stage = $('stage'), S = window.jarvisScenes;
  const HOMES = [['rooftops', 'Rooftops', 'The town at night, with Tommy on the roof'], ['aurora', 'Aurora', 'A strip of cards under the northern lights'], ['fireside', 'Fireside', 'Big tiles by the stove, and Tommy asleep'], ['orwell', 'The Orwell', 'A cross of icons over the bridge at dusk'], ['picture', 'My picture', 'Any picture you like, with your apps along the bottom']];
  const ABOUT = { chats: ['Talk to Jarvis and the others, and see what was said.', 187], roof: ['Your Claudes’ group chat. See what they’re making.', 42], pictures: ['Your pictures and screenshots, and making new ones.', 318], '3d': ['Turn an idea into something you can print.', 268], library: ['Books that work with no internet, and the big library.', 30], maps: ['The whole UK, with no internet needed.', 135], trading: ['The bots, with pretend money and real prices.', 160], web: ['The internet.', 208], files: ['Everything saved on this drive.', 48], sweep: ['Customers, jobs and certificates.', 20], mac: ['The Mac’s screen, right here.', 232], steam: ['Your games.', 212], settings: ['Wi-Fi, sound, screen and the rest.', 195], send: ['Send files to the Mac, or fetch them.', 175], backup: ['A locked copy of your files, kept on the Mac.', 150], fix: ['Something not working? Start here.', 36], game: ['Full power for playing, and no interruptions.', 350] };
  const SHELVES = [['Talk', ['chats', 'roof']], ['Make', ['pictures', '3d', 'send']], ['Find out', ['web', 'library', 'maps']], ['Play', ['steam', 'game']], ['Work', ['sweep', 'trading', 'files']], ['Mac', ['mac']], ['Laptop', ['settings', 'backup', 'fix']]], SHELF = { Talk: 'chats', Make: '3d', 'Find out': 'web', Play: 'steam', Work: 'sweep', Mac: 'mac', Laptop: 'settings' };
  const tiles = [...document.querySelectorAll('.tile')].map((t) => ({ id: t.dataset.t, t, name: t.querySelector('.lbl').textContent, svg: t.querySelector('svg') })), of = (id) => tiles.find((x) => x.id === id), need = (x) => x.t.querySelector('.need').textContent, hue = (x) => ABOUT[x.id][1];
  let home = 'rooftops', at = 0, shelf = 0, rows = SHELVES.map(() => 0), parts = null; try { const h = localStorage.getItem('home'); if (HOMES.some(([id]) => id === h)) home = h; } catch {}
  const icon = (x) => x.svg.cloneNode(true), now = () => (home === 'orwell' ? of(SHELVES[shelf][1][rows[shelf]]) : tiles[at]);
  /** One app as a button. It always does exactly what its tile on Rooftops does. */
  const card = (x, c) => { const b = mk('button', c); b.type = 'button'; b.tabIndex = -1; b.dataset.id = x.id; b.style.setProperty('--hue', hue(x)); b.append(icon(x), mk('span', 'nm', x.name)); b.onclick = () => { pick(x.id); open(x.id); }; return b; };
  const words = () => { const x = now(), n = need(x); parts.name.textContent = x.name; parts.about.textContent = ABOUT[x.id][0]; parts.need.textContent = n; parts.need.hidden = !n; stage.style.setProperty('--hue', hue(x)); };
  const BUILD = {
    aurora() { const strip = mk('div', 'strip'); parts.cards = tiles.map((x) => card(x, 'acard')); parts.cards.forEach((c, i) => { c.onpointermove = () => { if (at !== i) { at = i; paint(); } }; }); strip.append(...parts.cards); const hero = mk('div', 'hero'), go = mk('button', 'pill main', 'Open'); go.type = 'button'; go.onclick = () => open(now().id); parts.big = mk('div', 'big'); const r = mk('div', 'row'); r.append(go, parts.need); hero.append(parts.name, parts.about, r); stage.append(strip, parts.big, hero); },
    fireside() { const view = mk('div', 'shelf'), strip = mk('div', 'strip'); parts.cards = tiles.map((x) => card(x, 'fcard')); strip.append(...parts.cards); view.append(strip); parts.strip = strip; let w = 0; view.onwheel = (e) => { w += e.deltaY + e.deltaX; if (Math.abs(w) > 60) { move(Math.sign(w), 0); w = 0; } }; const hero = mk('div', 'hero'); hero.append(parts.name, parts.about, parts.need); stage.append(view, hero); },
    picture() { const strip = mk('div', 'strip'), hero = mk('div', 'hero'); parts.cards = tiles.map((x) => card(x, 'mcard')); parts.cards.forEach((c, i) => { c.onpointermove = () => { if (at !== i) { at = i; paint(); } }; }); strip.append(...parts.cards); hero.append(parts.name, parts.about, parts.need); stage.append(hero, strip); photo(); },
    orwell() { const row = mk('div', 'cross'), list = mk('div', 'list'); parts.cards = SHELVES.map(([n], i) => { const b = mk('button', 'ocat'); b.type = 'button'; b.tabIndex = -1; b.append(icon(of(SHELF[n])), mk('span', 'nm', n)); b.onclick = () => { shelf = i; paint(); }; return b; }); row.append(...parts.cards); parts.row = row; parts.list = list; stage.append(row, list); },
  };
  function paint() {
    if (!parts) return;
    if (home === 'orwell') {
      parts.cards.forEach((c, i) => c.classList.toggle('on', i === shelf)); parts.row.style.transform = `translateX(${-shelf * 118}px)`; const ids = SHELVES[shelf][1], same = parts.shown === shelf;
      if (!same) { parts.shown = shelf; parts.list.replaceChildren(...ids.map((id, i) => { const x = of(id), b = card(x, 'oitem'), t = mk('div'); b.querySelector('.nm').remove(); t.append(mk('b', '', x.name), mk('small')); b.append(t); b.style.animationDelay = `${i * 35}ms`; b.onpointermove = () => { if (rows[shelf] !== i) { rows[shelf] = i; paint(); } }; return b; })); }
      [...parts.list.children].forEach((b, i) => { const x = of(ids[i]); b.classList.toggle('on', i === rows[shelf]); b.classList.toggle('away', x.t.classList.contains('away')); b.querySelector('small').textContent = [ABOUT[x.id][0], need(x)].filter(Boolean).join('  ·  '); }); return;
    }
    parts.cards.forEach((c, i) => { c.classList.toggle('on', i === at); c.classList.toggle('away', tiles[i].t.classList.contains('away')); }); words(); if (home === 'aurora') { if (parts.big.dataset.id !== now().id) { parts.big.dataset.id = now().id; parts.big.replaceChildren(icon(now())); } S.hue(hue(now())); } else if (home === 'fireside') parts.strip.style.transform = `translateX(${-at * 168}px)`;
  }
  function pick(id) { if (home === 'orwell') { shelf = SHELVES.findIndex(([, l]) => l.includes(id)); rows[shelf] = SHELVES[shelf][1].indexOf(id); } else at = Math.max(0, tiles.findIndex((x) => x.id === id)); paint(); }
  function move(x, y) {
    if (home === 'rooftops') { const l = tiles.map((q) => q.t), i = l.indexOf(document.activeElement); l[i < 0 ? 0 : Math.max(0, Math.min(l.length - 1, i + x))].focus(); return; }
    if (home === 'orwell') { shelf = Math.max(0, Math.min(SHELVES.length - 1, shelf + x)); rows[shelf] = Math.max(0, Math.min(SHELVES[shelf][1].length - 1, rows[shelf] + y)); } else at = Math.max(0, Math.min(tiles.length - 1, at + x)); paint();
  }
  function show(id, quiet) {
    if (!HOMES.some(([h]) => h === id)) return; const was = now().id; home = id; try { localStorage.setItem('home', id); } catch {} body.dataset.home = id; stage.replaceChildren(); stage.hidden = id === 'rooftops'; parts = null;
    if (BUILD[id]) { parts = { name: mk('h2'), about: mk('p'), need: mk('span', 'wants') }; BUILD[id](); if (!quiet) pick(was); paint(); } S.show(id); window.dispatchEvent(new Event('home')); if (!quiet) { body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); }
  }
  // ---- his own picture
  let mark = 0; const src = () => `jarvis-picture://p/home?${mark}`, photo = () => { $('photo').src = mark ? src() : ''; $('photo').hidden = !mark; }, look = os.homePicture().then((n) => { mark = n; if (home === 'picture') { if (n) photo(); else show('rooftops', true); } }, () => {});
  const mine = async (id) => { mark = await os.homePicture(id); show('picture'); };
  // ---- choosing one
  const choose = $('homes'), pics = {};
  function chooser() {
    $('homes-list').replaceChildren(...HOMES.map(([id, name, about]) => { const b = mk('button', 'hpick' + (id === home ? ' on' : '')), f = mk('div', 'hpic'); b.type = 'button'; if (id === 'rooftops') { const s = $('scene').cloneNode(true); s.removeAttribute('id'); for (const e of s.querySelectorAll('[id]')) { e.dataset.was = e.id; e.removeAttribute('id'); } s.setAttribute('viewBox', '-80 0 1600 810'); s.setAttribute('preserveAspectRatio', 'xMidYMax slice'); f.append(s); } else if (id === 'picture') { if (mark) { const p = mk('img'); p.alt = ''; p.src = src(); f.append(p); } else f.append(mk('span', '', 'Pick one')); } else f.append(pics[id] ||= S.small(id, 300, 169)); b.append(f, mk('b', '', name), mk('small', '', about)); b.setAttribute('aria-pressed', id === home); b.onclick = () => { choose.close(); if (id === 'picture' && !mark) { pictures(); return note('Open a picture, then press “Use as my home screen”.'); } show(id); $('box').focus(); }; return b; })); choose.showModal(); (choose.querySelector('.on') || choose).focus();
  }
  $('home-pick').onclick = chooser; $('homes-no').onclick = () => choose.close();
  // ---- keys
  const pages = () => ['chat', 'panel', 'checkup'].some((i) => !$(i).hidden), modal = () => document.querySelector('dialog[open]'), ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  /** Moves to the nearest button in the direction pressed, the way a console menu does. */
  const inside = (box, [dx, dy]) => { const l = [...box.querySelectorAll('button,input,summary')].filter((e) => !e.disabled && e.offsetParent), from = document.activeElement; if (!l.length) return; let to = l[0]; if (l.includes(from)) { const a = from.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let best = Infinity; to = from; for (const e of l) { if (e === from) continue; const b = e.getBoundingClientRect(), gap = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom; if (gap < -6) continue; const off = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), mid = dx ? Math.abs(b.y + b.height / 2 - ay) : Math.abs(b.x + b.width / 2 - ax); if (dx && off > 0) continue; const s = Math.max(0, gap) + off * 3 + mid * 0.3; if (s < best) { best = s; to = e; } } } document.body.classList.add('keys'); if (to === from && dy) { let s = from; while (s && s !== box.parentElement && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (!s || s === box.parentElement) s = [...box.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (s) s.scrollBy(0, dy * 140); return; } to.focus(); to.scrollIntoView({ block: 'nearest', behavior: 'auto' }); }; addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) document.body.classList.remove('keys'); }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; const m = modal(), a = ARROWS[e.key], box = $('box'), typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (m) { if (a && !typing) { e.preventDefault(); inside(m, a); } return; } if (!$('intro').hidden) return; const p = ['panel', 'checkup'].map($).find((x) => !x.hidden); if (p && a && !typing) { e.preventDefault(); return inside(p, a); } if (pages()) return;
    if (a && (!typing || (document.activeElement === box && !box.value))) { e.preventDefault(); return move(...a); }
    if (e.key === 'Enter' && home !== 'rooftops' && (document.activeElement === body || (document.activeElement === box && !box.value.trim()))) { e.preventDefault(); return open(now().id); }
    if (!typing && e.key.length === 1 && e.key !== ' ') box.focus();
  });
  // ---- a games controller, only while the home screen is the window in front
  let clock = 0, held = {}; const PAD = { 0: () => { const e = document.activeElement; if (modal() || pages()) { if (e && e !== body) e.click(); } else if (home === 'rooftops') { if (e && e.classList.contains('tile')) e.click(); } else open(now().id); }, 1: () => { const m = modal(); if (m) m.close(); else back(); }, 4: () => turn(-1), 5: () => turn(1), 9: chooser };
  const turn = (d) => { const l = HOMES.filter(([id]) => id !== 'picture' || mark); if (!modal() && !pages()) show(l[(l.findIndex(([id]) => id === home) + d + l.length) % l.length][0]); };
  const pad = () => {
    const g = navigator.getGamepads().find((x) => x && x.connected); if (!g) { clearInterval(clock); clock = 0; return; } const t = performance.now(), on = {}; g.buttons.forEach((b, i) => { if (b.pressed) on[i] = true; }); const [x, y] = g.axes; if (x < -0.6) on[14] = true; if (x > 0.6) on[15] = true; if (y < -0.6) on[12] = true; if (y > 0.6) on[13] = true;
    if (!document.hasFocus()) { for (const k in on) held[k] = Infinity; return; }   // a game or another app has it: ignore it, and don't act on a button still down when he comes back
    for (const k of Object.keys(held)) if (!on[k]) delete held[k];
    for (const k of Object.keys(on)) { const dir = { 12: [0, -1], 13: [0, 1], 14: [-1, 0], 15: [1, 0] }[k]; if (held[k] === undefined) held[k] = t + 380; else if (dir && t > held[k]) held[k] = t + 110; else continue; if (dir) { const m = modal(), p = ['chat', 'panel', 'checkup'].map($).find((e) => !e.hidden); if (m || p) inside(m || p, dir); else move(...dir); } else if (PAD[k]) PAD[k](); }
  };
  addEventListener('gamepadconnected', () => { if (!clock) clock = setInterval(pad, 33); });
  show(home, true);
  const go = (id) => { const l = HOMES.filter(([h]) => h !== 'picture' || mark), i = l.findIndex(([h]) => h === home), x = id === 'next' ? l[(i + 1) % l.length] : l.find(([h]) => h === id); if (!x) return ''; show(x[0]); return x[1]; };
  return { draw: paint, show, turn: go, mine, get home() { return home; } };
};
