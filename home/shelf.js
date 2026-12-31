// The pocket library: a few whole websites and manuals kept on this drive, to read with no internet, no Mac and no 5TB drive.
// He picks each one. They come from Kiwix, the charity behind offline Wikipedia, and each is checked against Kiwix's own fingerprint.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), net = require('net'), { spawn } = require('child_process'), parts = require('./parts');
const BOOKS = [   // id, which edition, what it's called here, what's in it, about how big (MB), part of the starter set?
  ['zimgit-medicine_en', '', 'First aid and medicine', 'Field guides and handbooks. In an emergency, ring 999 first.', 70, true],
  ['zimgit-water_en', '', 'Clean water', 'Finding it, filtering it and making it safe.', 21, true],
  ['zimgit-food-preparation_en', '', 'Food and cooking', 'Cooking and keeping food without the usual kitchen.', 97, true],
  ['zimgit-knots_en', '', 'Knots', 'Which knot, and how to tie it.', 28, true],
  ['beready.campaign.gov.uk_en_all', '', 'Be ready, UK', 'The government’s own advice for power cuts, floods and the rest.', 166, true],
  ['outdoors.stackexchange.com_en_all', '', 'The great outdoors', 'Thousands of camping and survival questions, answered.', 142, true],
  ['zimgit-post-disaster_en', '', 'After a disaster', 'Shelter, tools, growing food and getting going again.', 644, false],
  ['wikipedia_en_medicine', 'maxi', 'Medical encyclopedia', 'Every medical page on Wikipedia, with pictures.', 1864, false],
  ['ifixit_en_all', '', 'Fix anything', 'iFixit’s step by step repairs, with photos.', 4261, false],
  ['diy.stackexchange.com_en_all', '', 'DIY answers', 'Building, wiring and plumbing questions, answered.', 2086, false],
  ['wikipedia_en_top', 'maxi', 'Wikipedia’s best', 'The pages people read most, with pictures.', 7748, false],
  ['wikivoyage_en_europe', 'maxi', 'Travel in Europe', 'Guides to towns and countries. Paris is in here.', 387, false],
].map(([id, flavour, title, about, mb, first]) => ({ id, flavour, title, about, mb, first }));
const BIN = process.env.JARVIS_KIWIX || path.join(__dirname, '..', 'kiwix', 'kiwix-serve'), IDLE = 20 * 60000;
const store = () => process.env.JARVIS_SHELF || path.join(os.homedir(), '.local/share/jarvis-os/library');
const plain = (t) => t.replace(/<[^>]*>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ' })[e] ?? (/^#x/i.test(e) ? String.fromCodePoint(parseInt(e.slice(2), 16) || 32) : /^#\d/.test(e) ? String.fromCodePoint(Math.min(0x10ffff, Number(e.slice(1)) || 32)) : ' ')).replace(/\s+/g, ' ').trim();
const FILE = /^https:\/\/(?:lb\.)?download\.kiwix\.org\/zim\/((?:[a-z0-9_]+\/)+)([A-Za-z0-9._-]+\.zim)$/;
/** Where the newest edition is, how big it is, and its fingerprint. */
async function newest(b, go = fetch) {
  const ask = async (u) => { const r = await go(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('answer ' + r.status); return r.text(); };
  const x = (await ask(`https://library.kiwix.org/catalog/v2/entries?count=50&name=${encodeURIComponent(b.id)}`)).split('<entry>').slice(1).find((e) => e.includes(`<name>${b.id}</name>`) && ((e.match(/<flavour>([^<]*)</) || [])[1] || '') === b.flavour);
  const l = x && x.match(/type="application\/x-zim" href="([^"]+)" length="(\d+)"/), m = l && l[1].replace(/\.meta4$/, '').match(FILE); if (!m || !m[2].startsWith(b.id)) throw new Error('not in the list');
  const url = `https://download.kiwix.org/zim/${m[1]}${m[2]}`, sha = ((await ask(url + '.sha256')).match(/^[0-9a-f]{64}(?=\s|$)/) || [])[0]; if (!sha) throw new Error('no fingerprint');
  return { file: m[2], url, bytes: Number(l[2]), sha };
}
/** Some books are really a shelf of handbooks with no index inside, so their list of titles is looked through instead. */
function handbooks(b, n, list, words) {
  const want = words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2 && !/^(the|and|for|how|with|what|make|you|are|from)$/.test(x)).map((x) => (x.length > 4 ? x.replace(/(ing|es|s|ed)$/, '') : x)), str = `('(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`, un = (t) => (t || '').slice(1, -1).replace(/\\(.)/g, '$1'); if (!want.length) return [];
  return list.split('\n').map((x) => { const g = (k) => un((x.match(new RegExp(`'${k}': ${str}`)) || [])[1]), title = g('ti'), text = g('dsc'), fp = un((x.match(new RegExp(`'fp': \\[${str}`)) || [])[1]); return { title, text, fp, hits: want.filter((q) => `${title} ${text}`.toLowerCase().includes(q)).length + want.filter((q) => title.toLowerCase().includes(q)).length }; }).filter((x) => x.fp && x.title && x.hits).sort((p, q) => q.hits - p.hits).slice(0, 6).map((x) => ({ part: !want.every((q) => `${x.title} ${x.text} ${b.title}`.toLowerCase().includes(q)), book: b.title, title: plain(x.title).slice(0, 160), text: plain(x.text).slice(0, 260), at: `/content/${n}/files/${encodeURIComponent(x.fp)}` }));
}
class Shelf {
  constructor({ on = () => {}, dir = store(), bin = BIN, go = fetch } = {}) { Object.assign(this, { on, dir, bin, go }); this.queue = []; this.doing = null; this.proc = null; }
  names() { try { return fs.readdirSync(this.dir); } catch { return []; } }
  /** The file for a book, once it's all here. Only a checked file ever gets its proper name. */
  fileOf(b, l = this.names()) { return l.filter((f) => f.endsWith('.zim') && f.startsWith(b.id + '_') && (!b.flavour || f.includes(`_${b.flavour}_`))).sort().at(-1) || ''; }
  view() {
    const l = this.names(), d = this.doing; let free = 0; try { const s = fs.statfsSync(fs.existsSync(this.dir) ? this.dir : os.homedir()); free = s.bavail * s.bsize; } catch {}
    return { free, books: BOOKS.map((b) => { const f = this.fileOf(b, l); let size = b.mb * 1e6; if (f) try { size = fs.statSync(path.join(this.dir, f)).size; } catch {} return { id: b.id, title: b.title, about: b.about, first: b.first, size, here: !!f, part: d && d.id === b.id ? d.part : null, waiting: this.queue.includes(b.id) }; }) };
  }
  book(id) { return BOOKS.find((b) => b.id === id); }
  /** Asks for one or more books. They're fetched one after another. */
  want(ids) { for (const id of ids) { const b = this.book(id); if (b && !this.fileOf(b) && !this.queue.includes(id) && !(this.doing && this.doing.id === id)) this.queue.push(id); } this.on(this.view()); this.work(); }
  async work() {
    if (this.doing) return; const id = this.queue.shift(); if (!id) return; const b = this.book(id); this.doing = { id, part: 0 }; this.on(this.view()); let why = '', at = 0;
    try {
      const n = await newest(b, this.go).catch(() => { throw new Error('I couldn’t reach the library to fetch that. Check the internet and try again.'); });
      for (const f of this.names()) if (f.endsWith('.part') && f.startsWith(b.id + '_') && f !== n.file + '.part') fs.rmSync(path.join(this.dir, f), { force: true });   // half of an edition that isn't there any more
      await parts.get('book:' + id, (d, all) => { this.doing.part = d / all; if (Date.now() - at > 500) { at = Date.now(); this.on(this.view()); } }, { dir: this.dir, go: this.go, parts: { ['book:' + id]: [[n.file, n.url, n.bytes, n.sha]] } });
    } catch (e) { why = e.message; if (/room|reach|stopped/.test(why)) this.queue = []; }
    this.doing = null; this.end(); this.on(this.view(), why); this.work();
  }
  /** Takes one off the drive. It can always be fetched again. */
  drop(id) { const b = this.book(id); if (!b || (this.doing && this.doing.id === id)) return false; this.end(); for (const f of this.names()) if (f.startsWith(b.id + '_') && (!b.flavour || f.includes(`_${b.flavour}_`))) fs.rmSync(path.join(this.dir, f), { force: true }); this.on(this.view()); return true; }
  /** The reader. It only listens inside this laptop, only while it's wanted, and only has these books in it. */
  async start() {
    this.rest(); if (this.proc) return this.up; const l = this.names(), f = BOOKS.map((b) => this.fileOf(b, l)).filter(Boolean); if (!f.length) throw new Error('There aren’t any books on this laptop yet.');
    const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }); if (this.proc) return this.up;
    const p = this.proc = spawn('setpriv', ['--pdeathsig', 'KILL', '--', this.bin, '--address', '127.0.0.1', '--port', String(port), '--threads', '2', '--blockexternal', '--nolibrarybutton', '--skipInvalid', ...f.map((x) => path.join(this.dir, x))], { stdio: 'ignore' });
    const gone = () => { if (this.proc === p) this.proc = null; }; p.on('error', gone); p.on('exit', gone); this.at = `http://127.0.0.1:${port}`;
    this.up = (async () => { for (let i = 0; i < 100 && this.proc === p; i++) { if (await this.page('/catalog/v2/root.xml').then(() => true, () => false)) return this.at; await new Promise((k) => setTimeout(k, 150)); } this.end(); throw new Error('The library didn’t open. Try again.'); })(); return this.up;
  }
  page(u) { return new Promise((ok, no) => { const q = http.get(this.at + u, { agent: false, timeout: 15000 }, (r) => { let t = ''; r.setEncoding('utf8'); r.on('data', (d) => { if (t.length < 2e6) t += d; }); r.on('end', () => (r.statusCode === 200 ? ok(t) : no(new Error('answer ' + r.statusCode)))); }); q.on('error', no); q.on('timeout', () => q.destroy(new Error('slow'))); }); }
  /** Looks through every book at once. */
  async search(words) {
    const w = String(words || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 120); if (!w) return []; await this.start(); const l = this.names(), out = [];
    // One book at a time, so a big one can't crowd the rest out; then the best of each in turn.
    const each = await Promise.all(BOOKS.filter((b) => this.fileOf(b, l)).map(async (b) => { const n = this.fileOf(b, l).slice(0, -4); try { if (b.id.startsWith('zimgit-')) return handbooks(b, n, await this.page(`/content/${n}/database.js`), w); const x = await this.page(`/search?format=xml&pageLength=6&books.name=${encodeURIComponent(n)}&pattern=${encodeURIComponent(w)}`); return x.split('<item>').slice(1).map((i) => { const g = (t) => (i.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || ''; return { book: b.title, title: plain(plain(g('title'))).slice(0, 160), text: plain(plain(g('description'))).slice(0, 260), at: g('link').replace(/&amp;/g, '&') }; }).filter((r) => r.title && r.at.startsWith(`/content/${n}/`) && !/\/(tagged|users)\//.test(r.at)); } catch { return []; } }));
    for (let i = 0; i < 6; i++) for (const e of each) if (e[i]) out.push(e[i]); return out.sort((a, b) => !!a.part - !!b.part).slice(0, 30);   // titles with only some of his words go last
  }
  /** For Vision: the few best pages about something, cut down to the part that matters. Handbooks are only named, since they're pictures of pages. */
  async read(words, room = 2600) {
    const all = await this.search(words), pdf = (r) => /\.pdf$/i.test(r.at), l = [...all.filter((r) => pdf(r)).slice(0, 1), ...all.filter((r) => !r.part && !pdf(r)).slice(0, 5)], out = [], want = String(words).toLowerCase().split(/\W+/).filter((x) => x.length > 3); let left = room;
    for (const r of l) { if (out.length > 3 || left < 300) break; if (pdf(r)) { out.push(`“${r.book}” has a handbook that may cover this, called “${r.title}”. He can open it in Library.`); continue; }
      try { let t = plain((await this.page(r.at.replace(/ /g, '%20'))).replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, ' ').replace(/^[\s\S]*?<body[^>]*>/i, '')); const at = Math.max(0, ...want.map((w) => t.toLowerCase().indexOf(w, r.title.length + 20)).filter((n) => n > 0).sort((a, b) => a - b).slice(0, 1)); t = t.slice(Math.max(0, at - 200), Math.max(0, at - 200) + Math.min(1200, left)); left -= t.length; out.push(`From “${r.book}”, the page “${r.title}”:\n${t}`); } catch {} }
    return out.join('\n\n');
  }
  async where(id, at) {   // the address of a book, or of one page the search gave
    const b = this.book(id), f = b && this.fileOf(b); await this.start(); const p = typeof at === 'string' && /^\/content\/[\w.-]+\/[^\u0000-\u0020"'<>\\]*$/.test(at) && !at.includes('..') ? at : f ? `/content/${f.slice(0, -4)}/` : ''; if (!p) throw new Error('That book isn’t here any more.'); return `${this.at}/viewer#${p.slice(9)}`;
  }
  rest() { clearTimeout(this.idle); this.idle = setTimeout(() => (this.busy && this.busy() ? this.rest() : this.end()), IDLE); if (this.idle.unref) this.idle.unref(); }
  end() { clearTimeout(this.idle); if (this.proc) this.proc.kill('SIGKILL'); this.proc = null; }
}
module.exports = { Shelf, BOOKS, newest, plain, handbooks, store };
