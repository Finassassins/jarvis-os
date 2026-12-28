// Small word jobs for the voice: tidying what is said aloud, and making sense of what was heard.
// The names as they come out when written down by ear: "Jarvis" is often "Javis", "Jarbis" or "Java's".
const NAMES = { jarvis: "j[ae]r?[vb][aeiu]s|jarb(?:y|ie)'?s|java'?s?", friday: 'friday|fridays', karen: 'k[ae]r[ei]n|car[ei]n', edith: '[aeè]d[iy]th?|edeth|edit', vision: 'visions?|visio' };
const HEY = '(?:hey|hay|he|hi|k|ok|okay|hello|oh)';
const HANGING = new Set('and or but so then um uh to the a an of for with in on at is are can could i my if when also just because'.split(' '));
/** Something said aloud: no stars, web addresses or code, and money and symbols as words. */
const aloud = (t) => String(t).replace(/```[\s\S]*?(```|$)/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'a link').replace(/^\s*(#+|[-*•]|\d+\.)\s+/gm, '').replace(/[*_~|>#]+/g, '')
  .replace(/£(\d[\d,]*)\.(\d\d)\b/g, '$1 pounds $2').replace(/£(\d[\d,]*)/g, '$1 pounds').replace(/(\d),(?=\d{3})/g, '$1').replace(/(\d)\s?°\s?C\b/g, '$1 degrees').replace(/°/g, ' degrees').replace(/(\d)\s?%/g, '$1 percent').replace(/&/g, ' and ').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
/** Cuts a stream of words into sentences as they arrive, so he can start talking before the answer is finished. */
class Sentences {
  constructor(out) { this.out = out; this.buf = ''; this.code = false; }
  push(t) { this.buf += t; let m; while ((m = /^([\s\S]{12,}?[.!?…:]["”’)]?)(\s+)(?=\S)|^([\s\S]+?)\n+/.exec(this.buf)) && !/\b(Mr|Mrs|Ms|Dr|St|e\.g|i\.e|approx|No)\.$/.test(m[1] || '')) { this.buf = this.buf.slice(m[0].length); this.one(m[1] || m[3]); } }
  one(s) { let t = ''; s.split('```').forEach((x, n) => { if (n) this.code = !this.code; if (!this.code) t += ' ' + x; }); t = aloud(t); if (/[\p{L}\p{N}]/u.test(t)) this.out(t); }   // code is shown, never read out
  end() { const s = this.buf; this.buf = ''; this.one(s); this.code = false; }
}
/** "Jarvis, what's the time?" -> { named: true, text: "what's the time?" }. Only counts when the name comes first, and the names that are
 *  ordinary words or people he may know (Friday, Karen, Edith, Vision) need a "hey". */
function called(text, who) {
  text = String(text).replace(/^(\W*)java ?(stop|script)(ped|ping)?\b/i, '$1Jarvis stop');   // "Jarvis, stop", said fast
  const m = new RegExp(`^\\W*(?:(?:${HEY}${who === 'jarvis' ? '|a' : ''})\\W+)${who === 'jarvis' ? '?' : ''}(?:${NAMES[who]})(?:'s)?(?=$|\\W)[\\s,.!?-]*`, 'i').exec(text); return m ? { named: true, text: text.slice(m[0].length).trim() } : { named: false, text: text.trim() };
}
/** Whose name does this start with, if anybody's? */
const whose = (text) => Object.keys(NAMES).find((w) => called(text, w).named) || '';
const bare = (t) => t.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\b(please|now|jarvis|thanks|thank you|ok|okay)\b/g, ' ').replace(/\s+/g, ' ').trim();
/** Words that act on the voice itself, rather than being a question. */
const control = (t) => { const b = bare(t); return /^(stop|stopped|stop talking|stop it|cancel|quiet|be quiet|shut up|enough|never mind|that's enough|wait|shush|hush)$/.test(b) ? 'stop' : /^(stop listening|voice off|turn (your |the )?voice off|turn off (your |the )?voice)$/.test(b) ? 'off' : ''; };
/** Did he break off mid-thought ("and…")? */
const hanging = (t) => HANGING.has((bare(t).split(' ').pop()) || '') || /(,|…|-)$/.test(t.trim());
module.exports = { aloud, Sentences, called, whose, control, hanging };
