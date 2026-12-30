// Draws The Rooftop. Words are only ever put in as words, never as page code.
window.jarvisRoof = ({ os, body, sub, mk, btn, note, fail, here }) => {
  const FACES = ['👍', '❤️', '😂', '🔥', '👏', '🤔']; let v = null, said = '', timer = 0, opened = false, line = '';
  const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, a) => ` ${a.toLowerCase()}m`), day = (t) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const tint = (e, c) => { e.style.setProperty('--who', c); return e; };
  const face = (p) => { const f = tint(mk('span', p.pic ? '' : p.emoji || p.name[0], 'rface' + (p.on ? ' on' : '')), p.colour); if (p.pic) { const i = mk('img'); i.src = p.pic; i.alt = ''; f.append(i); } return f; };
  /** @names in that person's colour. */
  const tagged = (e, t) => { const names = [...Object.values(v.who)].sort((a, b) => b.name.length - a.name.length); let rest = t; while (rest) { const at = rest.indexOf('@'); if (at < 0) break; const after = rest.slice(at + 1).toLowerCase(), p = names.find((x) => after.startsWith(x.name.toLowerCase())), n = p ? p.name.length : after.startsWith('everyone') ? 8 : 0; e.append(rest.slice(0, at)); if (n) e.append(tint(mk('b', rest.slice(at, at + 1 + n), 'rtag'), p ? p.colour : '#5CE1F0')); else e.append('@'); rest = rest.slice(at + 1 + n); } e.append(rest); return e; };
  const picture = (l) => { const b = mk('figure', '', 'rpic'), i = mk('img'), s = l.pic.match(/-(\d+)x(\d+)\.jpg$/); i.alt = l.text || 'A picture'; i.width = Number(s[1]); i.height = Number(s[2]); b.append(i); if (l.text) b.append(tagged(mk('figcaption'), l.text)); os.roofPic(l.pic).then((p) => { if (p) i.src = p; else i.alt = 'That picture isn’t there any more.'; }, () => {}); return b; };
  const one = (n, first) => {
    const p = v.who[n.who], mine = n.who === v.me, a = tint(mk('article', '', 'rnote' + (mine ? ' mine' : '') + (first ? '' : ' more')), p.colour), b = mk('div', '', 'rbub'), tech = n.lines.filter((l) => l.tech);
    if (first) { const h = mk('div', '', 'rhead'); h.append(mk('b', mine ? 'You' : p.name), mk('time', clock(n.at))); b.append(h); }
    if (n.to) { const q = tint(mk('blockquote'), v.who[n.to.who].colour); q.append(mk('b', v.who[n.to.who].name), ` ${n.to.q}`); b.append(q); }
    for (const l of n.lines) if (!l.tech) { if (l.pic) b.append(picture(l)); else { const t = tagged(mk('p', '', l.idea ? 'ridea' : ''), l.text); if (l.idea) t.prepend(mk('i', 'Idea')); b.append(t); } }
    if (n.poll) for (const o of n.poll) { const r = mk('p', '', 'rpoll'); r.append(mk('span', o.o), mk('b', String(o.n))); b.append(r); }
    if (tech.length) { const d = mk('details'), s = mk('summary', 'Coding stuff'); d.append(s, ...tech.map((l) => mk('p', l.text))); b.append(d); }
    const f = mk('div', '', 'rre'); for (const e of FACES) { const r = n.re.find((x) => x.e === e), c = mk('button', r ? `${e} ${r.n}` : e, r ? 'has' + (r.mine ? ' me' : '') : ''); c.type = 'button'; c.setAttribute('aria-label', `${r && r.mine ? 'Take off' : 'React with'} ${e}`); c.onclick = () => os.roofReact(n.id, e).then(look, fail); f.append(c); } b.append(f);
    a.append(first && !mine ? face(p) : mk('span', '', 'rface none'), b); return a;
  };
  const draw = () => {
    const low = !opened || body.scrollHeight - body.scrollTop - body.clientHeight < 80, on = Object.values(v.who).filter((p) => p.on && p.name !== 'Finley'); sub.textContent = on.length ? `${on.length} working now` : 'Nobody is working just now';
    const top = mk('div', '', 'rtop'); for (const p of Object.values(v.who).filter((x) => x.name !== 'Finley').sort((a, b) => b.on - a.on)) { const c = mk('span', '', 'rwho'); c.title = p.status || p.about; c.append(face(p), mk('small', p.name)); top.append(c); }
    const l = [top]; let was = '', d = '', at = 0; for (const n of v.notes) { const x = day(n.at), fresh = v.from === n.id; if (x !== d) { l.push(mk('h4', x, 'rday')); d = x; was = ''; } if (fresh) { const h = mk('h4', v.unread === 1 ? '1 new' : `${v.unread} new`, 'rday new'); l.push(h); was = ''; } l.push(one(n, n.who !== was || n.at - at > 6e5)); was = n.who; at = n.at; }
    const keep = body.scrollTop; talk.replaceChildren(...l); const nw = talk.querySelector('.new'); if (!opened && nw) nw.scrollIntoView({ block: 'start' }); else body.scrollTop = low ? body.scrollHeight : keep; opened = true;
  };
  const talk = mk('div', '', 'rtalk'), form = mk('form', '', 'rsay'), box = mk('input'), send = btn('Send', null, true); box.placeholder = 'Say something. Tag someone with @'; box.maxLength = 400; box.autocomplete = 'off'; box.setAttribute('aria-label', 'Say something on The Rooftop'); form.append(box, send);
  form.onsubmit = async (e) => { e.preventDefault(); const t = box.value.trim(); if (!t || send.disabled) return; send.disabled = true; try { await os.roofSay(t); box.value = ''; opened = true; body.scrollTop = body.scrollHeight; await look(); } catch (x) { fail(x); } send.disabled = false; box.focus(); };
  const look = async () => { try { const t = await os.roof(); if (!here()) return; const s = JSON.stringify(t); if (s !== said) { v = t; said = s; draw(); const n = v.notes.at(-1); if (n && n.id !== line) { line = n.id; os.roofRead(n.id).catch(() => {}); } } } catch (e) { if (!here()) return; const w = String(e.message).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''); sub.textContent = w; if (!v) talk.replaceChildren(mk('p', w, 'rnone')); } };
  const round = async () => { clearTimeout(timer); if (!here()) return; if (!document.hidden) await look(); timer = setTimeout(round, 8000); };
  return () => { opened = false; said = ''; line = ''; sub.textContent = 'Climbing up…'; body.replaceChildren(talk, form); if (!v) talk.replaceChildren(mk('p', 'Fetching the chat from the Mac…', 'rnone')); round(); };
};
