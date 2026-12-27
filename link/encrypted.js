// Is his home folder on a LUKS-encrypted drive? Asked of the system itself. Any doubt counts as no.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), os = require('os');
const source = () => execFileSync('findmnt', ['-nvo', 'SOURCE', '-T', os.homedir()], { encoding: 'utf8', timeout: 5000 }).trim();
function encrypted({ from = source, sys = '/sys/class/block', real = fs.realpathSync } = {}) {
  try { return /^CRYPT-LUKS2?-/.test(fs.readFileSync(path.join(sys, path.basename(real(from())), 'dm/uuid'), 'utf8')); } catch { return false; }
}
module.exports = { encrypted };
