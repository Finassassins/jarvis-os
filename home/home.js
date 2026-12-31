(async () => {
  const $ = (i) => document.getElementById(i), os = window.os, team = await os.assistants(); let roofNew = 0, vs = { state: 'off' }, needSign = false, st = null, now = team[0], busy = false, reply = null; const chats = {};
  const mk = (c, t) => { const d = document.createElement('div'); d.className = c; d.textContent = t; return d; };
  // ---- the time and the greeting
  const clock = () => { const d = new Date(), h = d.getHours(); $('clock').textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, a) => ' ' + a.toLowerCase() + 'm'); $('hello').textContent = (h < 5 ? 'Evening' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening') + (st ? ', ' + st.name : '') + '.'; $('hello').className = $('hello').textContent.length > 18 ? 'long' : ''; };
  // ---- the laptop's state
  const chip = (id, text, kind) => { const c = $(id); c.hidden = !text; c.className = 'chip ' + (kind || ''); c.lastElementChild.textContent = text; };
  function draw() {
    if (!st) return; clock();
    // The houses: a window is lit only for what lights.js says was checked and is fine.
    for (const l of st.lights) { const w = $('w-' + l.id); w.classList.toggle('lit', l.on === true); w.lastElementChild.textContent = l.text; } const said = st.lights.map((l) => l.text).join('|'); if ($('lights').dataset.said !== said) { $('lights').dataset.said = said; $('lights').replaceChildren(...st.lights.map((l) => { const i = document.createElement('li'); i.textContent = l.text; return i; })); }
    window.jarvisMotion.still(!!(st.game || st.saver) || homes.home !== 'rooftops'); window.jarvisScenes.still(!!(st.game || st.saver));
    chip('c-kbd', st.keyboard === false ? 'Keyboard light off' : '', 'bad'); const b = st.battery; chip('c-bat', b ? `Battery ${b.percent}%` + '' : '', b && b.percent < 20 && b.status !== 'Charging' ? 'bad' : 'good');
    $('sub').textContent = !st.hasClaude && now.where === 'claude' ? `${now.name} needs signing in before ${/friday|karen|edith/.test(now.id) ? 'she' : 'he'} can talk.` : st.mac ? (st.weather ? st.weather.text : '') : st.macLinked ? "I can't reach the Mac just now." : 'The Mac has not been linked yet.'; $('linkmac').hidden = st.macLinked && st.hasLink;
    for (const t of document.querySelectorAll('.tile')) { const n = t.dataset.need, away = !!n && !st.mac; t.classList.toggle('away', away); t.querySelector('.need').textContent = n ? (away ? 'Needs Mac' : t.dataset.t === 'roof' && roofNew ? `${roofNew} new` : n === 'mac5' && st.five !== true ? (st.five === false ? 'Unplugged' : 'Needs 5TB') : '') : t.dataset.t === 'backup' ? pages.words() : t.dataset.t === 'game' && st.game ? 'On' : ''; t.classList.toggle('on', t.dataset.t === 'game' && !!st.game); }
    homes.draw(); const u = st.update, words = u && { available: 'Update available', installing: 'Installing update…', ready: 'Restart to finish update', refused: 'Update stopped', failed: 'Update didn’t work' }[u.state]; $('update').hidden = !words; $('update').textContent = words || ''; $('update').disabled = !!u && u.state === 'installing';
    who();
  }
  const look = async () => { st = await os.status() || st; draw(); };
  // ---- the six
  const why = (a) => (a.where === 'claude' ? (!st || st.hasClaude ? (st && st.net === 'off' ? 'Needs the internet.' : '') : 'Not signed in yet.') : a.where === 'mac' ? (st && st.mac ? 'Opens in its own window.' : 'Needs the Mac.') : !st || st.vision.ready ? '' : fetching ? `Getting ready: ${Math.floor(fetching.part * 100)}%` : 'Not set up yet.');
  let fetching = null; const gb = (n) => `${(n / 1e9).toFixed(n > 2e9 ? 0 : 1)} GB`;
  let lit = '', loud = false; const glow = () => { const id = busy || loud ? now.id : ''; if (id !== lit) os.glow(lit = id).catch(() => {}); };   // the keyboard follows whoever's answering
  function who() { glow(); document.documentElement.style.setProperty('--accent', now.color); $('who').textContent = $('chatwho').textContent = now.name; $('tier').textContent = now.tier; $('ready').textContent = busy ? 'Thinking…' : !st ? 'Waking up…' : (why(now) || (now.where === 'claude' && vs.state !== 'off' && vs.state !== 'getting' ? { hearing: 'Listening', ready: 'Listening', speaking: 'Speaking' }[vs.state] || 'Say “Jarvis”' : 'Ready')).replace(/\.$/, ''); $('box').placeholder = `Ask ${now.name} anything`; $('mini').querySelector('b').textContent = now.name; $('mini').querySelector('span').textContent = $('ready').textContent; $('mini').classList.toggle('busy', busy); $('corebox').classList.toggle('busy', busy); $('signin').hidden = !(now.where === 'claude' && ((st && !st.hasClaude) || needSign)); const far = now.where === 'mac', raw = now.where === 'local' && st && !st.vision.ready && !fetching; $('openit').hidden = !raw && (!far || !!(st && st.macLinked && st.hasLink && !st.mac)); $('openit').textContent = raw ? `Set up Vision (${gb(st.vision.bytes)})` : st && st.mac && st.hasLink ? `Open ${now.name}` : 'Link the Mac'; for (const p of $('team').children) { const a = team.find((x) => x.id === p.dataset.id), on = a === now; p.style.background = on ? a.color : ''; p.style.borderColor = a.color; p.style.color = on ? '#07131E' : a.color; p.setAttribute('aria-pressed', on); } }
  for (const a of team) { const p = document.createElement('button'); p.className = 'pill'; p.dataset.id = a.id; p.textContent = a.name; p.onclick = () => { if (busy) return; now = a; draw(); who(); lines(); $('box').focus(); }; $('team').append(p); }
  // ---- chat
  const lines = () => { $('lines').replaceChildren(...(chats[now.id] = chats[now.id] || [])); $('lines').scrollTop = 1e9; }, add = (c, t) => { const l = mk('line ' + c, t); (chats[now.id] = chats[now.id] || []).push(l); $('lines').append(l); $('lines').scrollTop = 1e9; return l; };
  const chat = (on) => { $('chat').hidden = !on; $('checkup').hidden = $('panel').hidden = true; if (on) lines(); };
  // Something wrong with the laptop is looked at right here: quicker than asking, works offline, and uses none of his Claude usage.
  let offer = null; const YES = /^(yes|yeah|yep|yes please|please do|go on|do it|sure|ok|okay|go ahead)\b/i, NO = /^(no|nope|don'?t|leave it|never mind)\b/i;
  async function trouble(id, t, aloud) {
    const r = await os.look(id); if (!r) return; const l = add('', r.text + (r.then && !r.fix ? ' ' + r.then : '')), row = mk('row', ''), b = (w, f, main) => { const x = document.createElement('button'); x.className = 'pill' + (main ? ' main' : ''); x.textContent = w; x.onclick = () => { offer = null; row.remove(); f(); }; row.append(x); };
    const doit = async () => { const x = await os.fix(r.fix.id); add(x.ok ? '' : 'oops', x.text + (x.ok || !r.then ? '' : ' ' + r.then)); return x; }; if (r.fix) b(r.fix.label, doit, true); b(`Ask ${now.name} instead`, () => send(t, false, true)); l.append(row); $('lines').scrollTop = 1e9;
    if (aloud) os.tell(r.text + (r.fix ? ` Shall I ${r.fix.label[0].toLowerCase()}${r.fix.label.slice(1)}?` : r.then ? ' ' + r.then : '')); offer = r.fix ? { until: Date.now() + 60000, go: () => { row.remove(); return doit(); }, no: () => row.remove() } : null;
  }
  async function send(t, aloud, asked) { chat(true); add('me', t); const o = offer; offer = null; if (o && Date.now() < o.until && t.length < 40 && (YES.test(t) || NO.test(t))) { if (NO.test(t)) { o.no(); if (aloud) os.tell('All right.'); return; } const x = await o.go(); if (aloud) os.tell(x.text); return; } const id = !asked && await os.problem(t); if (id) return trouble(id, t, aloud); const no = why(now); if (now.where === 'mac' || (now.where === 'local' && no) || (aloud && no)) { const w = `${now.name}: ${no}`; add('oops', w); if (aloud) os.tell(now.where === 'claude' && st && st.net === 'off' ? 'There’s no internet just now. Say, hey Vision, and he can help without it.' : no); return; } busy = true; reply = null; who(); if (!await os.say(now.id, t)) { busy = false; who(); if (!$('lines').lastElementChild.classList.contains('oops')) add('oops', "That didn't go through."); if (aloud) os.tell('That didn’t go through.'); } }
  $('ask').onsubmit = (e) => { e.preventDefault(); if (busy) return os.stop(); const t = $('box').value.trim(); if (!t) return; $('box').value = ''; send(t, false); };
  os.onChat((m) => { if (m.t === 'words') { if (!reply) reply = add('', ''); reply.textContent += m.text; $('lines').scrollTop = 1e9; } else { if (m.t === 'error') { add('oops', m.text); needSign = !!m.sign; } else needSign = false; busy = false; reply = null; who(); } });
  $('close').onclick = () => chat(false); $('new').onclick = () => { if (busy) return; os.fresh(now.id); chats[now.id] = []; lines(); $('box').focus(); };
  // ---- tiles
  const note = (t) => { $('sub').textContent = t; clearTimeout(note.t); note.t = setTimeout(draw, 6000); };
  $('tiles').onclick = (e) => { const t = e.target.closest('.tile'); if (t) launch(t); };
  const launch = async (t) => { const id = t.dataset.t; if (id === 'chats') return chat(true); if (id === 'backup') return pages.backup(); if (id === 'fix') return pages.fix(); if (id === 'game') return play(); if (t.dataset.need && !(st && st.mac)) return (st && st.macLinked && st.hasLink ? note('That needs the Mac, and I can’t reach it just now.') : linkUp()); if (id === 'send') return pages.files(); if (id === 'roof') return pages.roof(); if (id === 'library') return pages.library(); if (id === 'pictures') return pages.pictures(); if (id === 'sweep' && !(st && st.hasSweep)) return note('The Sweep Book link has not been added on this laptop yet.'); if (!await os.act(id)) note("That didn't open."); };
  // ---- linking to the Mac
  const box = $('linkbox'), step = (t, p, code, yes, no) => { $('link-t').textContent = t; $('link-p').textContent = p; $('link-code').hidden = !code; $('link-code').textContent = code || ''; $('link-yes').hidden = !yes; $('link-yes').textContent = yes || ''; $('link-no').textContent = no || 'Cancel'; if (!box.open) box.showModal(); };
  let asked = '';
  function linkUp() { asked = ''; step('Link the Mac', 'Your phone will ask you to say yes, so have the Jarvis app ready. Both need to be on your home Wi-Fi.', '', 'Start'); }
  $('linkmac').onclick = linkUp; $('link-yes').onclick = () => { if (asked === 'confirm') { asked = 'sent'; os.linkSame(true); } else os.link(); };
  $('link-no').onclick = () => { if (asked === 'confirm') { asked = ''; return os.linkSame(false); } box.close(); }; box.addEventListener('close', () => { os.linkStop(); look(); });
  os.onLink((m) => {
    if (!box.open) return; asked = m.state;
    if (m.state === 'looking') step('Looking for the Mac…', 'This can take half a minute.');
    else if (m.state === 'hello') step('Found the Mac', 'Getting the six figures ready…');
    else if (m.state === 'code') step('Check your phone', 'Open the Jarvis app on your phone. Only say yes if it shows these same figures.', m.code);
    else if (m.state === 'confirm') step('Were they the same?', 'Your phone said yes. Did it show exactly these figures?', m.code, 'Yes, the same', 'No, different');
    else if (m.state === 'fetching') step('Linked', 'The Mac is sending its laptop app…');
    else if (m.state === 'done') step('All done', 'The Mac is linked, and its tiles work now.', '', '', 'Close');
    else if (m.state === 'stopped' && m.why) step('Not linked', m.why, '', 'Try again', 'Close');
  });
  $('openit').onclick = () => { if (now.where === 'local') return sure('Set up Vision?', `This fetches ${gb(st.vision.bytes)} once, over your internet. After that Vision works with no internet and uses none of your Claude usage.`, 'Fetch it', () => { fetching = { part: 0 }; who(); os.getVision(); }); if (st && st.mac && st.hasLink) os.act('ultron'); else linkUp(); };
  // ---- power, always asked first
  const sure = (t, p, yes, what) => { $('sure-t').textContent = t; $('sure-p').textContent = p; $('sure-yes').textContent = yes; $('sure-yes').onclick = () => { $('sure').close(); if (typeof what === 'function') what(); else os.act(what); }; $('sure').showModal(); };
  $('signin').onclick = () => { needSign = false; who(); os.act('signin'); };
  $('sure-no').onclick = () => $('sure').close(); $('lock').onclick = () => os.act('lock');
  $('off').onclick = () => sure('Turn the laptop off?', 'Save anything you have open first.', 'Turn off', 'off'); $('windows').onclick = () => sure('Restart into Windows?', 'Save anything open first. When the laptop’s own logo appears, unplug the USB drive. Windows then starts as normal.', 'Restart', 'restart');
  $('update').onclick = () => { const u = st && st.update; if (!u) return; if (u.state === 'available') return sure(`Install version ${u.version}?`, 'It has been checked and is genuine. It installs while you carry on, and starts the next time you restart. If it goes wrong you can go back to this version.', 'Install', 'install'); if (u.state === 'ready') return sure('Restart now?', 'Save anything open first. The new version starts after you type your password.', 'Restart', 'restart'); note(u.text); if (u.state === 'failed') os.act('check'); };
  os.onPart((m) => { if (m.part !== undefined) fetching = m; else { fetching = null; if (m.why) note(m.why); look(); } who(); });
  os.onRoof((n) => { roofNew = Number(n) || 0; draw(); });
  const shut = () => { if (!$('chat').hidden) chat(false); else if (!$('panel').hidden) $('panel-close').click(); else if (!$('checkup').hidden) $('check-close').click(); };
  const homes = window.jarvisHomes({ open: (id) => launch(document.querySelector(`.tile[data-t="${id}"]`)), back: shut }); addEventListener('home', () => { if (st) draw(); });
  // ---- the pages, and game mode
  const pages = window.jarvisPanels({ os, note, state: () => st, open: (on) => { $('panel').hidden = !on; $('chat').hidden = $('checkup').hidden = true; if (!on) draw(); } });
  const play = async () => { if (st && st.game) { await os.game(false); await look(); return note('Game mode is off. Everything is back as it was.'); } sure('Turn on game mode?', 'Full power and fans, no pop-ups, and the voice switched off to leave more room for the game. Press the tile again afterwards to put it all back.' + (st && st.battery && st.battery.status === 'Discharging' ? ' Plug the laptop in first: this uses the battery quickly.' : ''), 'Turn on', async () => { const r = await os.game(true); await look(); note(r && r.fast ? 'Game mode is on. Have fun.' : 'Pop-ups are off and there’s more room, but the fans didn’t change. Fn and F5 changes them too.'); os.act('steam'); }); };
  // Something changed with the Mac or the backup: look again soon, so the windows don't lag behind.
  let soon = 0; const again = () => { clearTimeout(soon); soon = setTimeout(look, 400); }; os.onBackup(again); os.onFiles(again); os.backup().then((b) => { if (b) draw(); });
  // ---- the voice (see voice.js)
  const V = window.jarvisVoice;
  const called = (id) => (team.find((a) => a.id === id) || now).name;
  const paintVoice = () => { const s = vs.state, on = s !== 'off'; $('voice').dataset.on = on ? '1' : ''; $('voice').setAttribute('aria-pressed', on); $('voice').textContent = { off: 'Voice: off', getting: `Getting the voice: ${Math.floor((vs.part || 0) * 100)}%`, starting: 'Voice: waking up…', asleep: 'Say “Jarvis”', hearing: 'Listening…', ready: `${called(vs.who)}’s listening…`, thinking: 'Thinking…', speaking: 'Speaking' }[s] || 'Voice'; };
  $('voice').onclick = () => { if (vs.state !== 'off') return os.voice(false); if (st && !st.voice.have) return sure('Turn on Jarvis’s voice?', `This fetches ${gb(st.voice.bytes)} once. Then the microphone listens for “Jarvis”. That’s all worked out on this laptop, and nothing is recorded. Only what you say after his name goes to Claude, as text.`, 'Turn on', () => os.voice(true)); os.voice(true); };
  os.onVoice((m) => {
    if (m.t === 'state') { vs = m; V.state(m.state); paintVoice(); who(); if (m.why) note(m.why); }
    else if (m.t === 'sound') V.play(m.x, m.rate, () => os.played(m.turn)); else if (m.t === 'hush') V.hush(); else if (m.t === 'ring') { V.ring(); note(m.label ? `Time’s up: ${m.label}` : 'Time’s up.'); }
    else if (m.t === 'heard') { const a = team.find((x) => x.id === m.who); const go = () => { if (a) now = a; who(); lines(); send(m.text, true); }; if (busy) { os.stop(); waiting = go; } else go(); }
  });
  let waiting = null; os.onChat((m) => { if (m.t !== 'words' && waiting) { const f = waiting; waiting = null; setTimeout(f, 0); } });
  V.loud = (v) => { loud = v > 0; glow(); $('corebox').classList.toggle('live', v > 0); $('mini').classList.toggle('live', v > 0); document.documentElement.style.setProperty('--loud', (1 + Math.min(0.35, v * 1.6)).toFixed(3)); };
  const check = window.jarvisCheckup({ os, voice: window.jarvisVoice, open: (on) => { $('checkup').hidden = !on; $('chat').hidden = $('panel').hidden = true; } }); $('c-check').onclick = check.open; $('check-close').onclick = check.close; $('check-again').onclick = check.again;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) shut(); });
  who(); clock(); setInterval(clock, 5000); const film = os.intro(); st = await os.status() || st; if (await film) window.jarvisIntro(st ? st.name : 'sir', 'Good ' + $('hello').textContent.split(/[,.]/)[0].toLowerCase()); draw(); if (st) { vs = { state: st.voice.state }; V.state(vs.state); paintVoice(); who(); } setInterval(look, 15000); setTimeout(look, 3000); $('box').focus();
})();
