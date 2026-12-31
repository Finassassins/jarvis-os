// Timers, alarms and reminders. They're worked out here on the laptop, so they're instant, use none of his Claude usage and need no internet.
// They're kept on this drive, so they survive a restart. A sleeping laptop can't ring: anything missed is told as soon as it's back.
const fs = require('fs'), path = require('path'), os = require('os');
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, 'twenty five': 25, 'twenty-five': 25, thirty: 30, forty: 40, 'forty five': 45, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 };
const N = `(?:\\d+(?:\\.\\d+)?|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')})`, DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const num = (t) => (t in NUM ? NUM[t] : Number(t)), UNIT = { s: 1000, m: 60000, h: 3600000, d: 86400000 }, unit = (u) => UNIT[/^s/.test(u) ? 's' : /^m/.test(u) ? 'm' : /^h/.test(u) ? 'h' : 'd'];
const ONE = `(?:half an hour|(?:a )?quarter of an hour|${N}(?: and a half)? ?-?(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)(?: and a half)?)`, LONG = `${ONE}(?:(?: and |, | )${ONE})?`;
/** "an hour and a half" -> milliseconds. */
function length(t) {
  let ms = 0; for (const [p] of t.matchAll(new RegExp(ONE, 'g'))) { if (p === 'half an hour') { ms += 1800000; continue; } if (/quarter of an hour/.test(p)) { ms += 900000; continue; } const m = new RegExp(`^(${N})( and a half)? ?-?([a-z]+)( and a half)?$`).exec(p); if (m) ms += (num(m[1]) + (m[2] || m[4] ? 0.5 : 0)) * unit(m[3]); } return ms;
}
const CLOCK = `(?:noon|midday|midnight|(?:half past|quarter past|quarter to|(?:five|ten|twenty|twenty five) (?:past|to)) ${N}(?: ?[ap]\\.?m\\.?)?|\\d{1,2}(?:[:.]\\d\\d)?(?: ?[ap]\\.?m\\.?)?(?: o'?clock)?|${N} (?:o'?clock|[ap]\\.?m\\.?)(?: [ap]\\.?m\\.?)?)(?: (?:in the (?:morning|afternoon|evening)|at night|tonight))?`;
const DAY = `(?:today|tonight|tomorrow(?: (?:morning|afternoon|evening|night))?|(?:on |next |this )?(?:${DAYS.join('|')})(?: (?:morning|afternoon|evening))?|this (?:morning|afternoon|evening))`;
/** "half past four" -> hours and minutes, and whether he said which half of the day. */
function clock(t) {
  if (/^(noon|midday)/.test(t)) return { h: 12, m: 0, sure: true }; if (/^midnight/.test(t)) return { h: 0, m: 0, sure: true, late: true };
  let h, m = 0; const p = new RegExp(`^(half|quarter|five|ten|twenty five|twenty) (past|to) (${N})`).exec(t); if (p) { m = { half: 30, quarter: 15 }[p[1]] || NUM[p[1]]; h = num(p[3]); if (p[2] === 'to') { m = 60 - m; h -= 1; if (h < 1) h += 12; } } else { const d = new RegExp(`^(\\d{1,2})(?:[:.](\\d\\d))?|^(${N})`).exec(t); if (!d) return null; h = d[1] ? Number(d[1]) : num(d[3]); m = Number(d[2] || 0); }
  if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return null; const pm = /\bp\.?m|[0-9 ]p\.?m|afternoon|evening|night/.test(t), am = /\ba\.?m|[0-9 ]a\.?m|morning/.test(t); if (pm && h < 12) return { h: h + 12, m, sure: true }; if (am) return { h: h % 12, m, sure: true }; return { h, m, sure: h > 12 || h === 0 || /^\d\d[:.]\d\d$/.test(t) && h < 10 };
}
/** The next time it's that o'clock. Said without am or pm, he means the next one in waking hours, unless it's an alarm. */
function when(c, day, now, alarm) {
  const at = (n, h) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, c.m, 0, 0); return d.getTime(); }, t = +now; let n = 0, given = false;
  if (day) { given = true; if (/tomorrow/.test(day)) n = 1; else { const w = DAYS.findIndex((x) => day.includes(x)); if (w >= 0) { n = (w - new Date(now).getDay() + 7) % 7; if (/next/.test(day) && n === 0) n = 7; } } }
  let h = c.h; const part = /morning/.test(day) ? 'am' : /afternoon|evening|tonight|night/.test(day) ? 'pm' : ''; if (!c.sure && part === 'pm' && h < 12) h += 12; else if (!c.sure && !part && h < 12) { if (given && n > 0) { if (h < 7 && !alarm) h += 12; } else { const two = [at(0, h), at(0, h + 12), at(1, h), at(1, h + 12)].filter((x) => x > t && (alarm || (new Date(x).getHours() >= 7 && new Date(x).getHours() < 23))); return two[0]; } } else if (!c.sure && h === 12 && part === '') h = 12;
  if (c.late) return at(n + 1, 0); let r = at(n, h); if (r <= t) { if (given && n === 0 && !DAYS.some((x) => day.includes(x))) return null; r = at(n + (DAYS.some((x) => day.includes(x)) ? 7 : 1), h); } return r;
}
const tidy = (t) => t.replace(/^(?:to|that|about|for|called|saying)\s+/, '').replace(/[.!?\s]+$/, '').replace(/^(?:i|i've|i have) (?:need|got|have) to /, '').trim().slice(0, 120);
/** What he wants done with the clock, or null if he's asking about something else. */
function understand(said, now = new Date()) {
  const raw = String(said || '').trim().replace(/[’]/g, "'"), keep = raw.replace(/\s+/g, ' ').replace(/^(?:(?:hey |ok |okay )?(?:jarvis|vision|friday|karen|edith)[, ]+)?(?:(?:please|can you|could you|will you|would you)[, ]+)*/i, '').replace(/[, ]+please[.!?]*$/i, '').replace(/[.!?]+$/, ''), t = keep.toLowerCase(); if (!t || t.length > 200) return null;
  const own = (x) => { const i = t.lastIndexOf(x); return i < 0 ? x : keep.slice(i, i + x.length); }; let m;   // back to his own capitals
  if (/^(?:show|list|read)(?: me)? (?:all )?(?:my |the )?(?:reminders?|timers?|alarms?)$|^(?:what|which|tell me|have i got|do i have|are there)\b.{0,20}\b(?:reminders?|timers?|alarms?)\b(?: (?:have i got|do i have|are (?:set|on|running)|set|on|running|today|left))*$/.test(t) && !/\b(?:how|work|best|should|good|is an?)\b/.test(t) || /^how (?:long|much time)(?: is| have i got| do i have)? left(?: on (?:the|my) timer)?$/.test(t) || /^how long.*\b(?:on|for) (?:the|my) timer/.test(t)) return { list: true };
  if ((m = /^(?:cancel|stop|delete|remove|clear|turn off|forget)(?: (all|every))?(?: (?:of )?(?:the|my))*(?: (.{1,60}?))? (timer|alarm|reminder)(s)?(?: (?:about|to|for) (.+))?$/.exec(t))) return { cancel: true, kind: m[3], all: !!(m[1] || m[4]), about: tidy(m[5] || m[2] || '') };
  const make = (kind, at, text) => (at && at > +now && at - now < 366 * 864e5 ? { at: Math.round(at), text: text || '', kind } : { oops: at === null || at === undefined || at <= +now ? 'That time’s already been. Try again with the day, such as “tomorrow at 9am”.' : 'That’s further off than I can keep. Try something within a year.' });
  const timer = new RegExp(`^(?:(?:set|start|put|give me|make|begin)(?: on)?(?: me)? )?(?:a |an |the |another )?(?:(${LONG}) )?timer(?: (?:for|of) (${LONG}))?(?:(?: (?:for|called|to))? (.+))?$`).exec(t);
  if (timer && (timer[1] || timer[2])) { const ms = length(timer[1] || timer[2]); return ms > 0 ? make('timer', +now + ms, /^and\b/.test(timer[3] || '') ? '' : own(tidy(timer[3] || '').replace(/^(?:the|my|a|an) /, ''))) : null; } if (/^(?:set|start|put on|give me) (?:a |the |another )?timer$/.test(t)) return { ask: 'For how long? Say it all in one go, such as “set a timer for ten minutes”.' };
  const wake = new RegExp(`^(?:wake me(?: up)?|(?:set|put)(?: on)? (?:an |the |my )?alarm)(?: (${DAY}))?(?: (?:for|at))? (?:(in) (${LONG})|(${CLOCK}))(?: (${DAY}))?$`).exec(t);
  if (wake) { if (wake[2]) return make('alarm', +now + length(wake[3]), ''); const c = clock(wake[4]); if (c && !c.sure && c.h > 3 && c.h < 12) c.sure = true; return c ? make('alarm', when(c, wake[1] || wake[5] || '', now, true), '') : null; }
  if (/^remind me\b|^(?:set|make|add) (?:a |me a )?reminder\b/.test(t)) {
    const rest = t.replace(/^remind me\s*|^(?:set|make|add) (?:a |me a )?reminder\s*/, ''); if (!rest) return { ask: 'What about, and when? Such as “remind me to feed Tommy at 5pm”.' }; if (/^(?:what|who|where|why|how|which|of)\b/.test(rest)) return null;
    let at = null, cut = null, x; const T = `(?:(?:at|for|by) )?(${CLOCK})`;
    if ((x = new RegExp(`(?:^|\\s)in (${LONG})(?=\\s|$)`).exec(rest))) { at = +now + length(x[1]); cut = x; }
    else if ((x = new RegExp(`(?:^|\\s)(${DAY})(?:,? ${T})(?=\\s|$)`).exec(rest))) { const c = clock(x[2]); at = c && when(c, x[1], now); cut = x; }
    else if ((x = new RegExp(`(?:^|\\s)(?:at|for|by) (${CLOCK})(?: (${DAY}))?(?=\\s|$)`).exec(rest))) { const c = clock(x[1]); at = c && when(c, x[2] || '', now); cut = x; }
    else if ((x = new RegExp(`(?:^|\\s)(${DAY})(?=\\s|$)`).exec(rest))) { const d = x[1]; at = when({ h: /afternoon/.test(d) ? 14 : /evening|tonight|night/.test(d) ? 19 : 9, m: 0, sure: true }, d, now); cut = x; }
    else return /^(?:to|about|that)\b/.test(rest) ? { ask: 'When? Say it all in one go, such as “remind me to feed Tommy at 5pm”.' } : null;
    const text = own(tidy(`${rest.slice(0, cut.index)} ${rest.slice(cut.index + cut[0].length)}`.replace(/\s+/g, ' ').trim())); return make('reminder', at, text);
  }
  return null;
}
const spoken = (at, now = new Date()) => { const d = new Date(at), s = new Date(now); s.setHours(0, 0, 0, 0); const e = new Date(d); e.setHours(0, 0, 0, 0); const n = Math.round((e - s) / 864e5), t = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?/i, (m, x) => `${x.toLowerCase()}m`).replace(':00', '').replace(/^0(?=[ap])/, '12'); return n === 0 ? `at ${t}` : n === 1 ? `tomorrow at ${t}` : n < 7 ? `on ${d.toLocaleDateString('en-GB', { weekday: 'long' })} at ${t}` : `on ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at ${t}`; };
const lasts = (ms) => { let s = Math.max(1, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n, w) => (n ? [`${n} ${w}${n === 1 ? '' : 's'}`] : []); s %= 60; return [...p(h, 'hour'), ...p(m, 'minute'), ...(h || m >= 5 ? [] : p(s, 'second'))].join(' and ') || 'a moment'; };
class Reminders {
  constructor({ file = path.join(os.homedir(), '.local/share/jarvis-os/reminders.json'), ring = () => {}, on = () => {}, clock: now = () => Date.now() } = {}) { Object.assign(this, { file, ring, on, now }); this.next = 1; let l = []; try { l = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {} this.items = (Array.isArray(l) ? l : []).filter((x) => x && Number.isFinite(x.at) && ['timer', 'alarm', 'reminder'].includes(x.kind)).slice(0, 100).map((x) => ({ id: this.next++, at: x.at, kind: x.kind, text: String(x.text || '').slice(0, 120), from: Number(x.from) || x.at })); }
  begin() { this.look(); this.t = setInterval(() => this.look(), 1000); if (this.t.unref) this.t.unref(); }
  end() { clearInterval(this.t); }
  save() { try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(`${this.file}.new`, JSON.stringify(this.items.map(({ id, ...x }) => x)), { mode: 0o600 }); fs.renameSync(`${this.file}.new`, this.file); } catch {} this.on(this.view()); }
  view() { return [...this.items].sort((a, b) => a.at - b.at); }
  look() { const t = this.now(), due = this.items.filter((x) => x.at <= t); if (!due.length) return; this.items = this.items.filter((x) => x.at > t); this.save(); for (const x of due.sort((a, b) => a.at - b.at)) this.ring(x, t - x.at > 90000); }
  add(x) { if (this.items.length >= 100) return 'That’s a hundred already. Take some off first.'; this.items.push({ id: this.next++, at: x.at, kind: x.kind, text: x.text, from: this.now() }); this.save(); const n = new Date(this.now()), far = x.at - this.now() > 15 * 60000; return x.kind === 'timer' ? `${lasts(x.at - this.now())}${x.text ? ` for ${x.text}` : ''}, starting now.`.replace(/^./, (c) => c.toUpperCase()) : x.kind === 'alarm' ? `Alarm set for ${spoken(x.at, n).replace(/^(?:at|on) /, '')}. Leave the laptop awake, or I can’t ring.` : `I’ll remind you ${spoken(x.at, n)}${x.text ? `: ${x.text}` : ''}.${far ? ' If the laptop’s asleep then, I’ll tell you when it wakes.' : ''}`; }
  drop(id) { const n = this.items.length; this.items = this.items.filter((x) => x.id !== id); if (this.items.length !== n) this.save(); return this.items.length !== n; }
  list() { const l = this.view(), n = new Date(this.now()); if (!l.length) return 'Nothing set just now.'; const s = l.slice(0, 5).map((x) => (x.kind === 'timer' ? `${lasts(x.at - this.now())} left on the${x.text ? ` ${x.text}` : ''} timer` : x.kind === 'alarm' ? `an alarm ${spoken(x.at, n)}` : `${x.text || 'a reminder'} ${spoken(x.at, n)}`)); return `${s.join(', then ')}${l.length > 5 ? `, and ${l.length - 5} more` : ''}.`.replace(/^./, (c) => c.toUpperCase()); }
  /** One sentence from him. Answers with what was done, or null if it isn't about the clock. */
  hear(said) {
    const x = understand(said, new Date(this.now())); if (!x) return null; if (x.ask || x.oops) return x.ask || x.oops; if (x.list) return this.list(); if (!x.cancel) return this.add(x);
    let l = this.view().filter((i) => i.kind === x.kind); if (x.about) { const w = x.about.toLowerCase(), f = l.filter((i) => i.text.toLowerCase().includes(w)); if (!f.length) return `I can’t find a ${x.kind} for “${x.about}”.`; l = f; } if (!l.length) return `There’s no ${x.kind} set.`;
    if (l.length > 1 && !x.all) return `There are ${l.length}. Say which one, or “cancel all ${x.kind}s”.`; const gone = new Set(l.map((i) => i.id)); this.items = this.items.filter((i) => !gone.has(i.id)); this.save(); return l.length === 1 ? `Done, that ${x.kind}’s off.` : `Done, all ${l.length} are off.`;
  }
}
module.exports = { Reminders, understand, length, spoken, lasts };
