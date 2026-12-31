// Draws the library and the pictures page. Words from books are only ever put in as words, never as page code.
window.jarvisLibrary = ({ os, body, sub, mk, btn, row, card, bar, size, note, fail, here, state }) => {
  let v = null, found = null, asked = '', sure = ''; const list = mk('div', '', 'books'), out = mk('div', '', 'finds'), form = mk('form', '', 'lsay'), box = mk('input'); box.placeholder = 'Look something up, such as “bowline” or “sprained ankle”'; box.maxLength = 120; box.autocomplete = 'off'; box.setAttribute('aria-label', 'Search the pocket library'); form.append(box, btn('Search', null, true));
  const open = (id, at) => { note('Opening…'); os.shelfOpen(id, at).then(() => note('Opened in its own window. Close it to come back here.'), fail); };
  const get = (ids) => os.shelfGet(ids).catch(fail);
  const one = (b) => {
    const c = mk('article', '', 'book' + (b.here ? ' here' : '')); c.append(mk('b', b.title), mk('p', b.about)); const f = mk('div', '', 'bfoot');
    if (b.part !== null) { c.append(bar(b.part)); f.append(mk('small', `Fetching: ${Math.floor(b.part * 100)}% of ${size(b.size)}`)); }
    else if (b.waiting) f.append(mk('small', 'Next in line'));
    else if (b.here) { const o = btn('Open', () => open(b.id), true), d = btn(sure === b.id ? 'Really remove?' : 'Remove', () => { if (sure !== b.id) { sure = b.id; return draw(); } sure = ''; os.shelfDrop(b.id).catch(fail); }); o.setAttribute('aria-label', `Open ${b.title}`); d.setAttribute('aria-label', `${d.textContent} ${b.title}`); f.append(o, d, mk('small', size(b.size))); }
    else { const g = btn('Get it', () => get([b.id])); g.setAttribute('aria-label', `Get ${b.title}, ${size(b.size)}`); g.disabled = b.size + 2e9 > v.free; f.append(g, mk('small', g.disabled ? `${size(b.size)}. Not enough room` : size(b.size))); }
    c.append(f); return c;
  };
  const draw = () => {
    if (!v) return; const have = v.books.filter((b) => b.here), first = v.books.filter((b) => b.first && !b.here && !b.waiting && b.part === null), s = state(); sub.textContent = have.length ? `${have.length} ${have.length === 1 ? 'book' : 'books'} on this laptop. They work with no internet.` : 'Books that work with no internet and no Mac.'; form.hidden = !have.length; list.replaceChildren(...v.books.map(one));
    const start = first.length > 1 && !have.length ? card('Start with the essentials', `First aid, clean water, food, knots, UK emergency advice and the outdoors. Together they’re ${size(first.reduce((a, b) => a + b.size, 0))}, and they stay on this drive.`, row(btn('Get the essentials', () => get(first.map((b) => b.id)), true))) : null;
    const big = card('The big library', s && s.mac ? (s.five === false ? 'Your survival library is on the 5TB drive, which isn’t plugged into the Mac.' : 'Your survival library, on the 5TB drive.') : 'Your survival library is on the 5TB drive. It needs the Mac, and I can’t reach that just now.', s && s.mac && s.five !== false ? row(btn('Open the big library', () => os.act('library').then((ok) => ok || note('That didn’t open.')))) : null);
    const keep = document.activeElement === box, at = body.scrollTop; body.replaceChildren(...[form, found && out, start, list, big].filter(Boolean)); body.scrollTop = at; if (keep) box.focus();
  };
  const show = () => { out.replaceChildren(...(found.length ? found.map((r) => { const b = mk('button', '', 'find'); b.type = 'button'; b.append(mk('b', r.title), mk('small', r.book), mk('span', r.text)); b.onclick = () => open('', r.at); return b; }) : [mk('p', `Nothing about “${asked}” in the books on this laptop.`, 'rnone')])); };
  form.onsubmit = async (e) => { e.preventDefault(); const t = box.value.trim(); if (!t) { found = null; return draw(); } asked = t; sub.textContent = 'Looking…'; try { const r = await os.shelfFind(t); if (!here() || asked !== t) return; found = r; show(); draw(); body.scrollTop = 0; } catch (x) { fail(x); draw(); } };
  os.onShelf((m) => { v = m.v; if (m.why) note(m.why); if (here()) draw(); });
  return async () => { found = null; sure = ''; box.value = ''; sub.textContent = ''; body.replaceChildren(); v = await os.shelf(); if (here()) draw(); };
};
window.jarvisPictures = ({ os, body, sub, mk, btn, row, card, note, fail, here, state }) => {
  const big = document.getElementById('viewer'), img = document.getElementById('viewer-img'), cap = document.getElementById('viewer-t'), go = document.getElementById('viewer-go'), send = document.getElementById('viewer-send'); let all = [], group = 'All', seen = [], at = 0, show = 0, squad = null;
  const src = (p) => p.src || `jarvis-picture://p/${p.id}`, stop = () => { clearInterval(show); show = 0; go.textContent = 'Slideshow'; };
  const turn = (n) => { if (!seen.length) return; at = (n + seen.length) % seen.length; const p = seen[at]; img.src = src(p); img.alt = p.name; cap.textContent = `${p.name}  (${at + 1} of ${seen.length})`; send.hidden = !p.id || !(state() && state().mac); };
  const open = (i) => { turn(i); if (!big.open) big.showModal(); };
  document.getElementById('viewer-x').onclick = () => big.close(); big.addEventListener('close', () => { stop(); img.removeAttribute('src'); }); document.getElementById('viewer-l').onclick = () => { stop(); turn(at - 1); }; document.getElementById('viewer-r').onclick = () => { stop(); turn(at + 1); };
  big.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); stop(); turn(at + d); } }); big.addEventListener('click', (e) => { if (e.target === big) big.close(); });
  go.onclick = () => { if (show) return stop(); go.textContent = 'Stop'; show = setInterval(() => turn(at + 1), 5000); };
  send.onclick = async () => { const p = seen[at]; send.disabled = true; try { await os.pictureSend(p.id); note('Sent to the Mac.'); cap.textContent = `${p.name} is on the Mac, in “From Laptop”.`; } catch (e) { cap.textContent = String(e.message).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''); } send.disabled = false; };
  const draw = () => {
    const mac = !!(state() && state().mac), names = ['All', ...['Pictures', 'Screenshots', 'From the Mac'].filter((g) => all.some((p) => p.group === g)), ...(mac ? ['The Rooftop'] : [])]; if (!names.includes(group)) group = 'All'; seen = group === 'The Rooftop' ? squad || [] : group === 'All' ? all : all.filter((p) => p.group === group);
    sub.textContent = group === 'The Rooftop' ? 'What your Claudes have been making' : all.length ? `${all.length} on this laptop` : ''; const tabs = mk('div', '', 'ptabs'); for (const n of names) { const b = btn(n, () => { group = n; if (n === 'The Rooftop' && !squad) fetchSquad(); draw(); }); b.setAttribute('aria-pressed', n === group); tabs.append(b); } if (mac) { const m = btn('Make a picture', () => os.act('pictures').then((ok) => ok || note('That didn’t open.')), true); m.classList.add('end'); tabs.append(m); }
    const g = mk('div', '', 'pics'); seen.forEach((p, i) => { const b = mk('button'), im = mk('img'); b.type = 'button'; b.setAttribute('aria-label', p.name); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = src(p); im.onerror = () => { all = all.filter((x) => x !== p); if (squad) squad = squad.filter((x) => x !== p); if (here()) draw(); }; b.append(im); b.onclick = () => open(i); g.append(b); });
    body.replaceChildren(...[tabs, seen.length ? g : card(group === 'The Rooftop' ? (squad ? 'Nothing just now' : 'Fetching them from the Mac…') : 'No pictures here yet', group === 'The Rooftop' ? 'Pictures your Claudes post show up here.' : 'Pictures you save, screenshots, and pictures sent from the Mac all show up here. Press Print Screen to take one.')].filter(Boolean));
  };
  const fetchSquad = async () => { try { const t = await os.roof(), l = t.notes.flatMap((n) => n.lines.filter((x) => x.pic).map((x) => ({ pic: x.pic, name: `${t.who[n.who].name}: ${x.text || 'a picture'}` }))).reverse().slice(0, 24); squad = []; for (const p of l) { const s = await os.roofPic(p.pic).catch(() => ''); if (s) squad.push({ name: p.name, src: s }); } } catch (e) { squad = []; fail(e); } if (here() && group === 'The Rooftop') draw(); };
  return async () => { group = 'All'; squad = null; sub.textContent = ''; body.replaceChildren(); all = (await os.pictures()).items; if (here()) draw(); };
};
