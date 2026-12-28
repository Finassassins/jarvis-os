#!/bin/zsh
# For Finley: double-click this if the Jarvis OS drive is ever lost or stolen.
# It takes Jarvis OS off the list of laptops this Mac trusts, and ends anything it had open. Your Windows app stays linked.
# It can be double-clicked any time: if Jarvis OS isn't linked, it says so and changes nothing.
setopt no_nomatch
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
OSA="${OSA:-/usr/bin/osascript}"; P="$HOME/Desktop/Local AI/Jarvis/Jarvis Phone App"
say_it() { "$OSA" -e 'on run a' -e 'display dialog (item 1 of a) with title "Jarvis OS" buttons {"OK"} default button "OK"' -e 'end run' "$1" >/dev/null 2>&1; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
cat > "$W/off.mjs" <<'JS'
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import net from 'node:net';
const F = path.join(os.homedir(), '.jarvis-phone', 'laptops.json'), S = path.join(os.homedir(), '.jarvis', 'jarvis.sock'), it = (x) => x && x.name === 'Jarvis OS laptop', what = process.argv[2];
let l; try { l = JSON.parse(fs.readFileSync(F, 'utf8')); } catch (e) { if (e.code === 'ENOENT') l = []; else { console.log('unreadable'); process.exit(1); } }
if (!Array.isArray(l)) { console.log('unreadable'); process.exit(1); }
if (what === 'count') console.log(l.filter(it).length);
if (what === 'off') { fs.writeFileSync(F + '.off', JSON.stringify(l.filter((x) => !it(x))), { mode: 0o600 }); fs.renameSync(F + '.off', F); }
if (what === 'screen') { const c = net.createConnection(S, () => c.write(JSON.stringify({ op: 'remote-forget-laptops' }) + '\n')); c.on('data', () => c.destroy()); c.on('error', () => process.exit(1)); setTimeout(() => process.exit(0), 120000).unref(); }
JS
N=$(node "$W/off.mjs" count 2>/dev/null)
if [ "$N" = 0 ]; then say_it "Jarvis OS isn't linked to this Mac, so there's nothing to cut off. This switch is working and ready if you ever need it."; echo NOT_LINKED; exit 0; fi
if [ -z "$N" ] || [ "$N" = unreadable ]; then say_it "I couldn't read the list of laptops. Turn off this Mac's Wi-Fi to be safe, then ask Claude for help."; echo UNREADABLE; exit 1; fi
A=$("$OSA" -e 'button returned of (display dialog "Cut off the Jarvis OS drive from this Mac?" & return & return & "It will not be able to see or control this Mac, chat to it or send it files. Your Windows app stays linked, but will ask for Allow once more before it can control the Mac." & return & return & "To use Jarvis OS with this Mac again, link it again from the laptop." with title "Jarvis OS" buttons {"Cancel", "Cut it off"} default button "Cancel" cancel button "Cancel")' 2>/dev/null)
[ "$A" = "Cut it off" ] || { echo CANCELLED; exit 0; }
node "$W/off.mjs" off
# End the Mac's screen if it has it open, and forget the remembered yes. This may ask for the Mac password, which makes that part last.
node "$W/off.mjs" screen &
if [ -f "$P/Restart helper quietly.command" ]; then /bin/zsh "$P/Restart helper quietly.command" >/dev/null 2>&1; else pkill -f jarvis-phone-bridge.mjs; fi   # drops any line that's still open
wait
if [ "$(node "$W/off.mjs" count 2>/dev/null)" = 0 ]; then say_it "Done. Jarvis OS is cut off from this Mac. If you had signed in to Claude or a web browser on that drive, sign those out from another device too."; echo CUT_OFF; else say_it "That didn't work. Turn off this Mac's Wi-Fi to be safe, then ask Claude for help."; echo FAILED; exit 1; fi
