// Vision: a small model that runs on this laptop with no internet and none of his Claude usage. It can chat, and do the few things in DO.
// It has no way to delete, send, buy, read files or go online: those simply aren't in the list, whatever it says.
const { spawn, execFile } = require('child_process'), http = require('http'), path = require('path'), fs = require('fs'), os = require('os'), parts = require('./parts');
const BIN = process.env.JARVIS_LLAMA || path.join(__dirname, '..', 'llama', 'llama-server'), IDLE = 10 * 60000;
const run = (c, a) => new Promise((ok) => execFile(c, a, { timeout: 5000 }, (e, o) => ok(e ? null : String(o))));
const tool = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
/** A plain calculator: numbers, + - * / and brackets. Small models get sums wrong, so he always uses this instead of guessing. */
function sum(text) {
  const t = String(text).replace(/[£,\s]/g, '').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/%of/g, '%*'); let i = 0; if (!t || t.length > 200 || /[^\d.+\-*/()%]/.test(t)) return null;
  const num = () => { if (t[i] === '-') { i++; return -num(); } let v; if (t[i] === '(') { i++; v = add(); if (t[i++] !== ')') throw 0; } else { const m = /^\d*\.?\d+/.exec(t.slice(i)); if (!m) throw 0; i += m[0].length; v = Number(m[0]); } if (t[i] === '%') { i++; v /= 100; } return v; };
  const mul = () => { let v = num(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * num() : v / num(); return v; }, add = () => { let v = mul(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + mul() : v - mul(); return v; };
  try { const v = add(); return i === t.length && Number.isFinite(v) ? Number(v.toPrecision(12)) : null; } catch { return null; }
}
const TOOLS = [
  tool('sum', 'Work out a sum exactly. Always use this for any arithmetic, prices or totals.', { sum: { type: 'string', description: 'Only numbers and + - * / ( ), such as 65+65+70' } }, ['sum']),
  tool('open', 'Open something on the laptop.', { what: { type: 'string', enum: ['files', 'web', 'steam', 'settings'] } }, ['what']),
  tool('volume', 'Set how loud the laptop is, 0 to 100.', { percent: { type: 'integer', minimum: 0, maximum: 100 } }, ['percent']),
  tool('timer', 'Start a timer that tells him when time is up.', { minutes: { type: 'number', minimum: 0.1, maximum: 1440 }, label: { type: 'string' } }, ['minutes']),
  tool('lock', 'Lock the laptop.', {}, []),
];
const LOOK = tool('look_up', 'Look something up in the books kept on this laptop. Use it for first aid, repairs, survival, knots, cooking and facts you are not sure of.', { words: { type: 'string', description: 'Two to four plain key words, such as: sprained ankle' } }, ['words']);
class Vision {
  constructor({ on, act, timer = () => '', look = null, bin = BIN, model = () => path.join(parts.store(), 'vision/model.gguf'), facts = async () => '' }) { Object.assign(this, { on, act, timer, look, bin, model, facts }); this.log = []; this.proc = null; this.req = null; }
  ready() { return fs.existsSync(this.bin) && parts.have('vision'); }
  /** The things it can do. Each checks its own numbers and words, whatever the model asked for. */
  async do(name, a) {
    if (name === 'open' && ['files', 'web', 'steam', 'settings'].includes(a.what)) return (await this.act(a.what)) ? 'Opened.' : "It didn't open.";
    if (name === 'volume' && Number.isFinite(Number(a.percent))) { const p = Math.round(Math.max(0, Math.min(100, Number(a.percent)))); return (await run('wpctl', ['set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', `${p}%`])) !== null ? `Volume is now ${p}%.` : "The volume didn't change."; }
    if (name === 'timer' && Number(a.minutes) > 0 && Number(a.minutes) <= 1440 ) return this.timer(Number(a.minutes) * 60000, String(a.label || '').replace(/[^\p{L}\p{N} '-]/gu, '').slice(0, 60));
    if (name === 'look_up' && this.look && this.look.ready()) return (await this.look.up(String(a.words || '').slice(0, 120))) || 'Nothing about that in his books. Say so, then answer from what you know if you can.';
    if (name === 'sum') { const v = sum(a.sum); return v === null ? "I couldn't work that out as written." : `${a.sum} = ${v}`; }
    if (name === 'lock') { setTimeout(() => this.act('lock'), 1500); return 'Locking.'; }
    return "That isn't something I can do.";
  }
  start() {
    clearTimeout(this.idle); if (this.proc) return this.up; const dir = fs.mkdtempSync(path.join(process.env.XDG_RUNTIME_DIR || os.tmpdir(), 'jarvis-vision-')); this.sock = path.join(dir, 'v.sock');   // a private socket, not a network port
    // Stopped outright: two polite stops close together (closing the home screen sends both) can freeze it with 3 GB held. It has nothing to save.
    const p = this.proc = spawn('setpriv', ['--pdeathsig', 'KILL', '--', this.bin, '-m', this.model(), '--host', this.sock, '-c', '8192', '-np', '1', '--jinja', '--no-webui', '--offline', '--cache-ram', '256', '--no-slots'], { stdio: 'ignore', env: { ...process.env, LD_LIBRARY_PATH: path.dirname(this.bin), HTTP_PROXY: '', HTTPS_PROXY: '' } });
    const gone = () => { if (this.proc === p) this.proc = null; fs.rmSync(dir, { recursive: true, force: true }); }; this.dir = dir; p.on('error', gone); p.on('exit', gone);
    this.up = (async () => { for (let i = 0; i < 600 && this.proc === p; i++) { if (await new Promise((ok) => http.get({ agent: false, socketPath: this.sock, path: '/health', timeout: 2000 }, (r) => { r.resume(); ok(r.statusCode === 200); }).on('error', () => ok(false)))) return true; await new Promise((k) => setTimeout(k, 200)); } return false; })(); return this.up;
  }
  end() { clearTimeout(this.idle); if (this.proc) { this.proc.kill('SIGKILL'); fs.rmSync(this.dir, { recursive: true, force: true }); } this.proc = null; }
  rest() { clearTimeout(this.idle); this.idle = setTimeout(() => this.end(), IDLE); }   // gives the memory back after ten quiet minutes
  /** One reply from the model: words are passed on as they come; anything it wants done is returned. */
  ask(messages) {
    return new Promise((ok, no) => {
      const body = JSON.stringify({ messages, tools: this.look && this.look.ready() ? [...TOOLS, LOOK] : TOOLS, stream: true, temperature: 0.4, top_p: 0.9, max_tokens: 900, chat_template_kwargs: { enable_thinking: false } }), calls = []; let buf = '', text = '';
      const q = this.req = http.request({ agent: false, socketPath: this.sock, path: '/v1/chat/completions', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (r) => {
        if (r.statusCode !== 200) { r.resume(); return no(new Error('answer ' + r.statusCode)); } r.setEncoding('utf8');
        r.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data: {')) continue; let c; try { c = JSON.parse(l.slice(6)).choices[0].delta; } catch { continue; } if (!c) continue; if (c.content) { text += c.content; this.on({ t: 'words', text: c.content }); } for (const t of c.tool_calls || []) { const x = calls[t.index] = calls[t.index] || { id: t.id || `c${t.index}`, type: 'function', function: { name: '', arguments: '' } }; if (t.function && t.function.name) x.function.name = t.function.name; if (t.function && t.function.arguments) x.function.arguments += t.function.arguments; } } });
        r.on('end', () => ok({ text, calls: calls.filter(Boolean).slice(0, 4) })); r.on('error', no); });
      q.on('error', no); q.end(body);
    });
  }
  async say(text) {
    text = String(text || '').trim().slice(0, 6000); if (!text || this.busy) return false; this.busy = true; this.stopped = false;
    (async () => {
      try {
        if (!await this.start()) throw new Error('did not start'); if (this.stopped) return this.on({ t: 'done' });
        const now = new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
        const sys = `You are Vision, an assistant on the user's own laptop: thoughtful, calm and exact. You run on the laptop itself with no internet, so you don't know today's news, weather or prices: say so rather than guess. Use British English, plain words and short answers, usually one to three sentences, with no lists or symbols, because it may be read aloud. For any sum, price or total, always use the sum tool and give its answer: never work it out yourself. You can open Files, Web, Steam or Settings, set the volume, start a timer and lock the laptop, using your tools.${this.look && this.look.ready() ? ` You can also look things up in these books on the laptop: ${this.look.titles().join(', ')}. When you use one, say which book it came from.` : ''} You cannot delete, send, buy, open his files or change anything else: if asked, say so plainly. Never claim to have done something unless a tool said it worked. In an emergency, give the ordinary first aid steps clearly, as the NHS teaches them, and say to ring 999 if it is serious (for burns: cool running water for at least 20 minutes, no ice or creams, then cover loosely with cling film). If you aren't sure of a fact, say so. It is ${now}. ${await this.facts(text)}`;
        this.log.push({ role: 'user', content: text }); while (this.log.length > 24 || JSON.stringify(this.log).length > 16000) { this.log.shift(); while (this.log.length && this.log[0].role !== 'user') this.log.shift(); }
        for (let i = 0; i < 3; i++) {
          const r = await this.ask([{ role: 'system', content: sys }, ...this.log]); this.log.push(r.calls.length ? { role: 'assistant', content: r.text, tool_calls: r.calls } : { role: 'assistant', content: r.text }); if (!r.calls.length) break;
          for (const c of r.calls) { let a = {}; try { a = JSON.parse(c.function.arguments || '{}') || {}; } catch {} this.log.push({ role: 'tool', tool_call_id: c.id, content: await this.do(c.function.name, a) }); }
        }
        this.on({ t: 'done' });
      } catch (e) { if (process.env.JARVIS_VISION_WHY) console.error('vision:', e.message); this.log = this.log.filter((m, i, l) => !(i === l.length - 1 && m.role === 'user')); this.on(this.stopped ? { t: 'done' } : { t: 'error', text: 'Vision could not start or stopped part way. Try again.' }); } finally { this.busy = false; this.req = null; this.rest(); }
    })(); return true;
  }
  stop() { this.stopped = true; if (this.req) this.req.destroy(); }
  fresh() { this.log = []; }
}
module.exports = { Vision, TOOLS, sum };
