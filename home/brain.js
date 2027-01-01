// Talking to Claude from this laptop, one message at a time.
const { spawn } = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
const { byId, claudeArgs } = require('./assistants');
/** Reads Claude's stream line by line and hands out words as they come. */
class Reader {
  constructor(on) { this.on = on; this.buf = ''; this.said = false; this.session = ''; this.ended = false; }
  push(d) { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); if (l.trim()) this.line(l); } }
  line(l) {
    let m; try { m = JSON.parse(l); } catch { return; }
    if (m.session_id) this.session = m.session_id;
    const e = m.type === 'stream_event' && m.event;
    if (e && e.type === 'content_block_delta' && e.delta && e.delta.type === 'text_delta') { this.said = true; this.on({ t: 'words', text: e.delta.text }); }
    if (m.type === 'result') { this.ended = true; if (m.is_error) this.on(oops(String(m.result || ''))); else { if (!this.said && m.result) this.on({ t: 'words', text: String(m.result) }); this.on({ t: 'done' }); } }
  }
}
function friendly(s) {
  if (/log ?in|authenticat|api key|401|oauth/i.test(s)) return 'You need to sign in to Claude on this laptop first. Press "Set up and sign in" on the home screen.';
  if (/limit|429/i.test(s)) return 'You have reached your Claude usage limit for now. Try again later.';
  if (/network|ENOTFOUND|ECONN|fetch failed|timed? ?out/i.test(s)) return 'I could not reach the internet.';
  return 'Something went wrong talking to Claude.';
}
/** Always his own Claude plan: a stray pay-as-you-go key on the laptop is never used. */
const clean = (e) => { const o = { ...e }; for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL']) delete o[k]; return o; };
const oops = (s) => { const text = friendly(s); return { t: 'error', text, sign: /sign in/.test(text) }; };
class Brain {
  constructor({ claude, on, cwd, notes = null, now = () => '' }) { this.notes = notes; this.now = now; this.before = {}; this.claude = claude; this.on = on; this.sessions = {}; this.proc = null; this.cwd = cwd || path.join(os.homedir(), '.local/share/jarvis-os/chat'); }
  say(id, text) {
    const a = byId(id); text = String(text || '').trim().slice(0, 20000);
    if (!a || !text || this.proc) return false;
    if (a.where !== 'claude') return false;
    const bin = this.claude(); if (!bin) { this.on({ t: 'error', text: 'Claude is not set up on this laptop yet.' }); return false; }
    fs.mkdirSync(this.cwd, { recursive: true }); const words = this.notes ? this.notes.words(text, this.before[id]) : ''; this.before[id] = text;   // what he said last too, for "and when is that?"
    const r = new Reader(this.on), p = this.proc = spawn(bin, claudeArgs(a, this.sessions[id], { notes: words, now: this.now() }), { cwd: this.cwd, env: clean(process.env), stdio: ['pipe', 'pipe', 'pipe'] }); let err = '';
    p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => r.push(d)); p.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    p.on('error', () => { this.proc = null; this.on({ t: 'error', text: 'Claude would not start.' }); });
    p.on('close', () => { if (this.proc !== p) return; this.proc = null; if (r.session) this.sessions[id] = r.session; if (!r.ended) this.on(p.stopped ? { t: 'done' } : oops(err)); });
    p.stdin.on('error', () => {}); p.stdin.end(text); return true;
  }
  /** One question on its own, with no chat, no tools and no notes: used for writing a film. Gives back the words, or fails in plain ones. */
  once(system, text, { model = 'claude-opus-5-6', effort = 'medium', most = 150000 } = {}) {
    const bin = this.claude(); if (!bin) return Promise.reject(new Error('Claude is not set up on this laptop yet.')); if (this.single) return Promise.reject(new Error('One at a time. The last one’s still being written.')); fs.mkdirSync(this.cwd, { recursive: true });
    return new Promise((ok, no) => {
      let out = '', err = '', done = false; const r = new Reader((m) => { if (m.t === 'words') out += m.text; else if (m.t === 'error') end(new Error(m.text)); else if (m.t === 'done') end(); }), p = this.single = spawn(bin, ['-p', '--model', model, '--effort', effort, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--output-format', 'stream-json', '--include-partial-messages', '--verbose', '--system-prompt', system], { cwd: this.cwd, env: clean(process.env), stdio: ['pipe', 'pipe', 'pipe'] });
      const end = (e) => { if (done) return; done = true; clearTimeout(late); this.single = null; p.kill('SIGTERM'); if (e) no(e); else ok(out); }, late = setTimeout(() => end(new Error('That took too long. Try again.')), most);
      p.stdout.setEncoding('utf8'); p.stdout.on('data', (d) => r.push(d)); p.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); p.on('error', () => end(new Error('Claude would not start.'))); p.on('close', () => end(p.stopped ? new Error('') : r.ended ? null : new Error(friendly(err)))); p.stdin.on('error', () => {}); p.stdin.end(String(text).slice(0, 12000));
    });
  }
  stopOnce() { if (this.single) { this.single.stopped = true; this.single.kill('SIGTERM'); } }
  stop() { if (this.proc) { this.proc.stopped = true; this.proc.kill('SIGTERM'); } }
  fresh(id) { delete this.sessions[id]; delete this.before[id]; }
}
module.exports = { Brain, Reader, friendly };
