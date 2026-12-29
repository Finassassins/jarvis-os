// The lit windows on the home screen. A window is lit only when the thing itself was checked and is fine. Dark means it isn't, and
// "not known" means nobody has been able to look. Never a guess.
const DAY = 864e5, FRESH = 20 * 60000;
const when = (t, now) => { const d = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
/** Is the big drive in the Mac? From the Mac's own list of drives: true, false, or null if its answer doesn't say. */
function bigDrive(m) { if (!m || !Array.isArray(m.drives)) return null; if (m.drives.some((d) => d && Number(d.totalGB) > 4000 && d.freeGB !== null && !d.note)) return true; return m.drives.length || !m.drive ? false : null; }
/** web: what the last look at the internet found. line: the Mac has proved it's his and is answering. five: { on, at } from the Mac. backup: Backup.view(). */
function lights({ web = null, line = false, linked = false, five = null, backup = null, now = Date.now() }) {
  const w = (id, on, text) => ({ id, on, text }), out = [w('internet', web, web === null ? 'Internet not known' : web ? 'Internet on' : 'No internet'), w('mac', line, line ? 'Mac connected' : linked ? 'Mac not connected' : 'Mac not linked')];
  const f = line && five && five.on !== null && now - five.at < FRESH ? five.on : null; out.push(w('five', f, f === null ? '5TB drive not known' : f ? '5TB drive plugged in' : '5TB drive unplugged'));
  const b = backup, l = b && b.last; if (!b) out.push(w('backup', null, 'Backup not known')); else if (b.doing) out.push(w('backup', false, 'Backing up now')); else if (!b.on) out.push(w('backup', false, 'Backup not set up')); else if (!l) out.push(w('backup', false, 'Nothing backed up yet'));
  else if (l.kept && line && b.listed && !b.listed.includes(l.name)) out.push(w('backup', false, 'Backup not found')); else out.push(w('backup', now - Date.parse(l.at) < (l.kept ? 2 : 8) * DAY, `Backed up ${when(l.at, now)}`)); return out;
}
module.exports = { lights, bigDrive };
