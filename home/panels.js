// The pages that open over the tiles: files to and from the Mac, backup, and fixing a problem.
window.jarvisPanels = ({ os, open, note, sure, ask, state = () => null }) => {
  const $ = (i) => document.getElementById(i), mk = (t, x, c) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; return e; }, btn = (t, f, main) => { const b = mk('button', t, 'pill' + (main ? ' main' : '')); b.type = f ? 'button' : 'submit'; if (f) b.onclick = f; return b; }, row = (...l) => { const r = mk('div', '', 'row'); r.append(...l.filter(Boolean)); return r; };
  const card = (title, words, ...more) => { const c = mk('div', '', 'pcard'); c.append(mk('h3', title)); for (const w of [].concat(words || [])) if (w) c.append(mk('p', w)); c.append(...more.filter(Boolean)); return c; }, bar = (part) => { const o = mk('div', '', 'pbar'), i = mk('i'); o.setAttribute('role', 'progressbar'); if (part === null || part === undefined) o.classList.add('wait'); else { i.style.width = `${Math.round(part * 100)}%`; o.setAttribute('aria-valuenow', Math.round(part * 100)); } o.append(i); return o; };
  const size = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`), day = (t) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5), h = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, a) => ' ' + a.toLowerCase() + 'm'); return (days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + ', ' + h; };
  let now = '', files = { up: false, items: [], moving: null }, back = null, typing = false; const body = $('panel-body'), P = {}, show = (...l) => body.replaceChildren(...l.filter(Boolean));
  const go = (id, title) => { now = id; typing = false; $('panel-t').textContent = title; $('panel').classList.toggle('wide', id === 'library' || id === 'pictures'); open(true); P[id](); const f = body.querySelector('button,input'); if (f) f.focus(); };
  const fail = (e) => note(String((e && e.message) || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''));
  // ---- files
  P.files = () => {
    const m = files.moving; $('panel-s').textContent = files.up ? 'The Mac is connected.' : 'I can’t reach the Mac just now.';
    const send = btn('Choose files', async () => { try { const l = await os.sendFiles(); if (l && l.length) note(l.length === 1 ? 'Sent to the Mac.' : `${l.length} files sent to the Mac.`); } catch (e) { fail(e); } }, true); send.disabled = !files.up || !!m;
    const list = mk('div', '', 'plist'); for (const f of files.items) { const r = mk('div', '', 'pitem'), t = mk('div'); t.append(mk('b', f.name), mk('span', size(f.size) + (f.here ? ', already here' : ''))); const b = btn(f.here ? 'Fetch again' : 'Fetch', () => os.fetchFile(f.name).catch(fail)); b.disabled = !!m || !files.up; b.setAttribute('aria-label', `${b.textContent} ${f.name}`); r.append(t, b); list.append(r); }
    show(m && card(m.way === 'up' ? `Sending ${m.name}` : `Fetching ${m.name}`, '', bar(m.part)), card('Send to the Mac', 'Drop files anywhere on this screen, or choose them. They land in “From Laptop” on the Mac’s Desktop.', row(send)),
      card('From the Mac', files.items.length ? 'These are in “To Laptop” on the Mac’s Desktop. New ones come over by themselves.' : 'Put a file in “To Laptop” on the Mac’s Desktop and it comes over by itself.', files.items.length ? list : null, row(btn('Open “From Mac”', () => os.act('inbox')))));
  };
  // ---- backup
  const pass = (label, hint) => { const l = mk('label', label, 'pfield'), i = mk('input'); i.type = 'password'; i.autocomplete = 'off'; i.maxLength = 200; if (hint) l.append(mk('small', hint)); l.append(i); return [l, i]; };
  P.backup = async () => {
    if (!back) back = await os.backup(); if (now !== 'backup') return; const b = back; $('panel-s').textContent = b.doing || (b.last ? `Last backup: ${day(b.last.at)}.` : b.on ? 'Nothing backed up yet.' : 'Not set up yet.');
    if (b.doing) { typing = false; return show(card(b.doing, 'You can carry on using the laptop.', bar(b.part))); } if (typing) return;
    const put = b.there.length && b.mac ? row(btn('Put files back…', () => P.back())) : null;
    if (!b.on) return show(card('Keep a copy of your files on the Mac', ['Once a day your files are locked with a password and sent to the Mac. If this drive is ever lost or breaks, you can get them back.', 'Games, Vision and your sign-ins aren’t included. They fetch themselves again, or you sign in again.'], row(btn('Choose a password', () => P.first(), true))), put && card('Already have a backup?', 'Use this on a new drive to get your files back.', put));
    const l = b.last, all = btn('Back up now', () => os.backupNow().then(() => note('Backed up and checked.'), fail), true); all.disabled = !b.mac;
    show(card(l ? 'Your files are backed up' : 'Ready for the first backup', [l ? `${day(l.at)}: ${l.files.toLocaleString('en-GB')} files, ${size(l.bytes)}. Read back and checked before it was sent.` : 'It happens by itself when the Mac is on.', l && !l.kept ? 'Backups go in “From Laptop” on the Mac’s Desktop once a week. You can throw old ones away there. To put one back, move it to “To Laptop” first.' : l ? 'It happens once a day. The Mac keeps the newest few.' : '', b.why && !b.mac ? '' : b.why, b.mac ? '' : 'I can’t reach the Mac just now.'], row(all, put && put.firstChild)));
  };
  P.first = () => {
    typing = true; const [l1, a] = pass('Backup password', 'At least 8 characters. Your drive password is fine, so there’s only one to remember.'), [l2, b] = pass('And again'), f = mk('form'); f.append(l1, l2, row(btn('Cancel', (e) => { e.preventDefault(); typing = false; P.backup(); }), btn('Save', null, true)));
    f.onsubmit = async (e) => { e.preventDefault(); if (a.value !== b.value) return note('Those two weren’t the same.'); const v = a.value; try { await os.backupSet(v); a.value = b.value = ''; typing = false; back = null; await P.backup(); os.backupNow().then(() => note('Backed up and checked.'), fail); } catch (x) { fail(x); } };
    show(card('Choose a backup password', 'Nobody can get the files back without it, not even Claude. Write it on paper and keep it somewhere safe.', f)); a.focus();
  };
  P.back = () => {
    typing = true; const s = mk('select'), [l, a] = pass('Its password'), f = mk('form'), w = mk('label', 'Which backup?', 'pfield'); for (const x of [...back.there].sort((p, q) => q.at - p.at)) { const o = mk('option', `${day(x.at)}  (${size(x.size)})`); o.value = x.name; s.append(o); } w.append(s);
    f.append(w, l, row(btn('Cancel', (e) => { e.preventDefault(); typing = false; P.backup(); }), btn('Put files back', null, true)));
    f.onsubmit = async (e) => { e.preventDefault(); const v = a.value, n = s.value; a.value = ''; typing = false; try { const r = await os.backupBring(n, v); back = await os.backup(); const w2 = [`${r.back.toLocaleString('en-GB')} files were put back.`, r.older ? `${r.older} were different here, so I left yours alone and put the older copies in “Older copies from a backup”.` : '', r.same + r.kept ? 'Everything else was already here.' : '', 'Restart Firefox if it’s open, to see your bookmarks.']; show(card('All done', w2, row(btn('OK', () => P.backup(), true)))); } catch (x) { fail(x); back = null; P.backup(); } };
    show(card('Put files back', 'Nothing already on this laptop is changed or removed.', f)); a.focus();
  };
  // ---- fixing a problem
  const found = (r) => { const act = r.fix && btn(r.fix.label, async () => { act.disabled = true; act.textContent = 'Working on it…'; const x = await os.fix(r.fix.id); show(card(x.ok ? 'Done' : 'Not fixed yet', x.text, row(btn('Something else', () => P.fix()), x.ok ? null : btn('Send Claude a report', report, true)))); }, true); show(card(r.title, [r.text, r.then && (r.fix ? `If that doesn’t work: ${r.then}` : r.then)], row(btn('Back', () => P.fix()), act || btn('Still wrong', report)))); };
  const report = async () => { $('panel-s').textContent = 'Writing the report…'; const r = await os.report().catch(() => null); $('panel-s').textContent = ''; if (!r) return note('I couldn’t write the report.'); show(card(r.sent ? 'The report is on the Mac' : 'The report is ready', [r.sent ? `It’s in “From Laptop” on the Mac’s Desktop, called “${r.name}”. Tell Claude it’s there.` : 'I couldn’t reach the Mac, so it’s in your Files, called “Jarvis OS report”. Send that to Claude, or take a photo of what’s wrong.', 'It only says how the laptop is working. Your files, passwords and network name aren’t in it.'], row(btn('Read it', () => os.act('report')), btn('Done', () => P.fix(), true)))); };
  P.fix = async () => {
    $('panel-s').textContent = 'Or just tell Jarvis, such as “the sound’s gone”.'; const g = mk('div', '', 'pgrid'); for (const [id, t] of Object.entries(await os.problems())) g.append(btn(t, async (e) => { const b = e.currentTarget; b.textContent = 'Looking…'; found(await os.look(id)); })); if (now !== 'fix') return;
    show(card('What’s wrong?', 'I’ll look first, then offer something safe to try. Nothing changes unless you press it.', g), card('Something else?', 'I can write a short report about how the laptop is working, for Claude to read.', row(btn('Send Claude a report', report))));
  };
  // Only redrawn when something really changed, so a button is never swapped just as it's pressed.
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  os.onFiles((v) => { const d = differs(files, v); files = v; if (d && now === 'files' && !$('panel').hidden) P.files(); }); os.onBackup((v) => { const d = differs(back, v); back = v; if (d && now === 'backup' && !$('panel').hidden) P.backup(); });
  // Drop a file anywhere on the home screen to send it.
  let over = 0; const drop = (on) => $('drop').hidden = !on;
  addEventListener('dragover', (e) => { e.preventDefault(); if ([...e.dataTransfer.types].includes('Files')) { drop(true); clearTimeout(over); over = setTimeout(() => drop(false), 250); } });
  // ---- The Rooftop
  P.roof = window.jarvisRoof({ os, body, sub: $('panel-s'), mk, btn, note, fail, here: () => now === 'roof' });
  // ---- the library and the pictures
  const kit = { os, body, sub: $('panel-s'), mk, btn, row, card, bar, size, note, fail, state };
  P.library = window.jarvisLibrary({ ...kit, here: () => now === 'library' }); P.pictures = window.jarvisPictures({ ...kit, here: () => now === 'pictures' });
  addEventListener('drop', async (e) => { e.preventDefault(); drop(false); const l = [...e.dataTransfer.files]; if (!l.length) return; if (!files.up) return note('I can’t reach the Mac just now, so I haven’t sent it.'); note('Sending…'); try { const s = await os.dropFiles(l); note(s.length === 1 ? `${s[0]} is on the Mac.` : `${s.length} files are on the Mac.`); } catch (x) { fail(x); } });
  os.backup().then((v) => { back = back || v; });
  $('panel-close').onclick = () => { typing = false; now = ''; show(); open(false); };
  return { files: () => { os.files().then((v) => { files = v; if (now === 'files') P.files(); }); go('files', 'Files to and from the Mac'); }, backup: () => { back = null; go('backup', 'Backup'); }, fix: () => go('fix', 'Fix a problem'), roof: () => go('roof', 'The Rooftop'), library: () => go('library', 'Library'), pictures: () => go('pictures', 'Pictures'), left: () => { typing = false; now = ''; show(); },
    words: () => (!back ? '' : back.doing ? 'Backing up…' : !back.on ? 'Not set up' : back.why && back.mac ? 'Needs a look' : back.last ? day(back.last.at).split(',')[0] : 'Waiting for the Mac') };
};
