// The Rooftop on the laptop: the group chat for Finley, his Claude chats and Jarvis. It lives on the Mac, and comes over the same sealed line.
// Everything in it was written by somebody else, so only plain words, colours and small pictures are kept from what the Mac sends.
const ID = /^[0-9a-f]{16}$/, KEY = /^[a-z0-9]{1,40}$/, PIC = /^[a-z0-9-]{1,70}-\d{1,4}x\d{1,4}\.jpg$/, FACES = ['👍', '❤️', '😂', '🔥', '👏', '🤔'];
const words = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : ''), list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const image = (v, kind, most) => (typeof v === 'string' && v.length < most && new RegExp(`^data:image/${kind};base64,[A-Za-z0-9+/=]+$`).test(v) ? v : '');
/** What the page may draw. Null when the Mac didn't send a chat. */
function tidy(t) {
  if (!t || typeof t !== 'object' || !t.who || !Array.isArray(t.notes)) return null; const who = {};
  for (const [k, p] of Object.entries(t.who).slice(0, 60)) if (KEY.test(k) && p) who[k] = { name: words(p.name, 40) || 'Somebody', about: words(p.about, 160), status: words(p.status, 120), colour: /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : '#A9BECB', pic: image(p.pic, 'svg\\+xml', 17000), emoji: words(p.emoji, 12), on: p.on === true };
  const known = (k) => (Object.hasOwn(who, String(k)) ? String(k) : '');
  const notes = list(t.notes, 80).filter((n) => n && ID.test(n.id) && known(n.who)).map((n) => {
    const l = list(n.lines, 40).map((x) => words(x, 1300)).filter(Boolean).map((x) => { const m = x.match(/^\[picture: (\S+)\] ?(.*)$/); return m ? (PIC.test(m[1]) ? { pic: m[1], text: m[2] } : { text: m[2] }) : /^TECH\b[^:]{0,40}:/.test(x) ? { tech: true, text: x.replace(/^TECH:\s*/, '') } : /^IDEA\b[^:]{0,40}:/.test(x) ? { idea: true, text: x.replace(/^IDEA:\s*/, '') } : { text: x }; });
    return { id: n.id, who: n.who, at: Number(n.at) || 0, lines: l, to: n.to && known(n.to.who) ? { who: n.to.who, q: words(n.to.q, 200) } : null, poll: n.poll ? list(n.poll.o, 4).map((o) => ({ o: words(o.o, 100), n: list(o.who, 60).length })) : null, re: list(n.re, 6).filter((r) => r && FACES.includes(r.e)).map((r) => ({ e: r.e, n: list(r.who, 60).length, mine: r.mine === true })) };
  });
  return { me: known(t.me), who, notes, from: ID.test(t.from) ? t.from : '', unread: Math.max(0, Number(t.unread) || 0) };
}
class Roof {
  /** line() is the sealed line to the Mac, or null when it can't be reached. */
  constructor({ line, on = () => {} }) { this.line = line; this.on = on; this.pics = new Map(); this.count = 0; this.shy = 0; }
  async get(page) {
    const l = this.line(); if (!l) throw new Error('I can’t reach the Mac just now.'); if (Date.now() < this.shy) throw new Error('The Mac isn’t sharing The Rooftop with this laptop yet.');
    try { return await l.page(page); } catch (e) { if (/stopped answering/.test(e.message)) { this.shy = Date.now() + 120000; throw new Error('The Mac isn’t sharing The Rooftop with this laptop yet.'); } throw e; }   // an older Mac doesn't answer at all
  }
  async talk() { const t = tidy(((await this.get('rooftop')) || {}).talk); if (!t) throw new Error('The Rooftop isn’t there just now.'); return t; }
  async news() { try { const n = Number(((await this.get('roof-count')) || {}).count) || 0; if (n !== this.count) { this.count = n; this.on(); } } catch {} }
  async picture(f) { if (!PIC.test(f)) return ''; if (this.pics.has(f)) return this.pics.get(f); const p = image(((await this.get('roof-pic:' + f)) || {}).pic, 'jpeg', 280000); if (p) { this.pics.set(f, p); if (this.pics.size > 40) this.pics.delete(this.pics.keys().next().value); } return p; }
  /** The only three things the laptop can do up there: talk, react, and mark it read. A thumbs up on an idea counts as his yes, so that stays on the Mac and phone. */
  async act(act, arg, value) { const l = this.line(); if (!l) throw new Error('I can’t reach the Mac just now.'); const r = await l.pageAct('rooftop', act, arg, value); if (r.ok === false) throw new Error(words(r.text, 200) || 'That didn’t work.'); return true; }
  async say(t) { const w = words(String(t || '').replace(/\s+/g, ' '), 400); if (!w) throw new Error('Type something first.'); return this.act('roof-say', '', w); }
  async react(id, e) { if (!ID.test(id) || !FACES.includes(e)) return false; return this.act('roof-react', `${id}|${e}`, ''); }
  async read(id) { if (!ID.test(id)) return false; if (this.count) { this.count = 0; this.on(); } return this.act('roof-read', id, ''); }
}
module.exports = { Roof, tidy };
