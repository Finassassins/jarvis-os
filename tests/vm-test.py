#!/usr/bin/env python3
"""Starts a practice Jarvis OS disk like the laptop would: from USB, Secure Boot on, encrypted, with a pretend Windows drive
inside. Then checks it works, and that the Windows drive and the firmware's start-up list came through untouched.
usage: vm-test.py DISK PASSWORD TRUST-KEY.crt OUT-FOLDER [by-hand|update]
update: installs a real update from the project's own page, as the logged-in person, restarts into it and checks again.
by-hand: a computer that has never seen Jarvis OS. The trust key is added on the blue screen and the log-in is made on the
first-start screen, all with the keyboard, the way a person does it."""
import base64, hashlib, json, os, pathlib, re, socket, subprocess, sys, time
disk, password, key, out = sys.argv[1], sys.argv[2], sys.argv[3], pathlib.Path(sys.argv[4]); out.mkdir(parents=True, exist_ok=True)
by_hand, updating = sys.argv[5:] == ['by-hand'], sys.argv[5:] == ['update']
for old in out.iterdir():
    if old.is_file() or old.is_socket(): old.unlink()
# Everything is written to a throwaway layer, so each test starts from the same fresh disk.
layer = out / 'layer.qcow2'; subprocess.run(['qemu-img', 'create', '-q', '-f', 'qcow2', '-F', 'raw', '-b', os.path.realpath(disk), layer], check=True)
OVMF = pathlib.Path('/usr/share/OVMF')
sha = lambda f: hashlib.file_digest(open(f, 'rb'), 'sha256').hexdigest()

# A pretend Windows drive: a start-up section, and a real NTFS main section with files on it. Finley's isn't scrambled by BitLocker, so anything that
# could open it could read or change it. (Beside it is a stretch of filled space no section covers.)
win = out / 'windows.img'; subprocess.run(['truncate', '-s', '512M', win], check=True)
subprocess.run(['sfdisk', '-q', win], input='label: gpt\nsize=100MiB, type=uefi, name=WIN-EFI\nsize=300MiB, type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7, name=Windows\n', text=True, check=True)
with open(win, 'r+b') as f:
    f.seek(420 << 20); f.write(os.urandom(64 << 20))
loop = subprocess.run(['losetup', '-fP', '--show', win], check=True, capture_output=True, text=True).stdout.strip(); time.sleep(1); files = pathlib.Path(out / 'win-files'); files.mkdir(exist_ok=True)
subprocess.run(['mkfs.ntfs', '-qQF', '-L', 'Windows', loop + 'p2'], check=True); subprocess.run(['ntfs-3g', loop + 'p2', files], check=True)
(files / 'People').mkdir(); (files / 'People/photo.jpg').write_bytes(os.urandom(3 << 20)); (files / 'People/letter.txt').write_text('mine'); subprocess.run(['umount', files], check=True); subprocess.run(['losetup', '-d', loop], check=True); files.rmdir()
win_before = sha(win)

vars0, vars1 = out / 'vars-before.fd', out / 'vars.fd'
subprocess.run(['virt-fw-vars', '-i', OVMF / 'OVMF_VARS_4M.ms.fd', '-o', vars0, *([] if by_hand else ['--add-mok', '5b0c5d1e-1d5a-4a7e-9b57-0a5f7c1f6a01', key]), '--secure-boot'], check=True)
# Start the bare test computer once with no drives at all. Anything its own firmware changes by itself happens now, so that
# whatever differs later can only have come from Jarvis OS.
bare = subprocess.Popen(['qemu-system-x86_64', '-M', 'q35,smm=on,accel=kvm:tcg', '-m', '2048', '-display', 'none', '-nic', 'none', '-global', 'driver=cfi.pflash01,property=secure,value=on',
    '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={OVMF}/OVMF_CODE_4M.secboot.fd', '-drive', f'if=pflash,format=raw,unit=1,file={vars0}'])
time.sleep(40); bare.kill(); bare.wait()
vars1.write_bytes(vars0.read_bytes())

CHECK = r'''
say() { echo "JARVIS-CHECK $*" > /dev/ttyS0; }
ok() { if eval "$2" >/dev/null 2>&1; then say "ok $1"; else say "FAIL $1"; fi; }
for i in $(seq 60); do pgrep -f jarvis-os/home >/dev/null && break; sleep 3; done; sleep 15
ok "Secure Boot is on" 'mokutil --sb-state | grep -q enabled'
ok "running from an encrypted drive" 'lsblk -snro TYPE $(findmnt -nvo SOURCE /sysroot) | grep -q crypt'
ok "the trust key is known, so the Nvidia driver will load" 'keyctl list %:.machine | grep -qi ublue || mokutil --list-enrolled | grep -qi ublue'
ok "Windows drive is there" '[ -b /dev/nvme0n1p2 ]'
ok "Windows drive is read-only" '[ "$(blockdev --getro /dev/nvme0n1)$(blockdev --getro /dev/nvme0n1p1)$(blockdev --getro /dev/nvme0n1p2)" = 111 ]'
ok "writing to the Windows drive is refused" '! dd if=/dev/zero of=/dev/nvme0n1p2 bs=4k count=1 oflag=direct'
udevadm trigger --action=change /dev/nvme0n1 /dev/nvme0n1p1 /dev/nvme0n1p2; echo 1 > /sys/class/nvme/nvme0/rescan_controller; udevadm settle; sleep 2
ok "still read-only after the drive is looked for again" '[ "$(blockdev --getro /dev/nvme0n1)$(blockdev --getro /dev/nvme0n1p1)$(blockdev --getro /dev/nvme0n1p2)" = 111 ]'
ok "writing to the whole Windows drive is refused too" '! dd if=/dev/zero of=/dev/nvme0n1 bs=4k count=1 oflag=direct'
ok "Windows drive is not mounted" '! lsblk -no MOUNTPOINTS /dev/nvme0n1 | grep -q "[^[:space:]]"'
ok "it really is an unscrambled Windows section" '[ "$(blkid -p -s TYPE -o value /dev/nvme0n1p2)" = ntfs ]'
ok "nothing has opened it" '! findmnt -S /dev/nvme0n1p2 && ! findmnt -S /dev/nvme0n1p1'
mkdir -p /tmp/w; for k in ntfs3 ntfs ntfs-3g; do mount -t $k -o rw /dev/nvme0n1p2 /tmp/w 2>/dev/null && { touch /tmp/w/new /tmp/w/People/letter.txt 2>/dev/null; echo changed > /tmp/w/People/letter.txt; rm -f /tmp/w/People/photo.jpg; sync; umount /tmp/w; } 2>/dev/null; done
ok "even the administrator, trying to open it for writing, can't change a file" 'mount -t ntfs3 -o ro /dev/nvme0n1p2 /tmp/w && [ "$(cat /tmp/w/People/letter.txt)" = mine ] && [ -s /tmp/w/People/photo.jpg ] && [ ! -e /tmp/w/new ]'; umount /tmp/w 2>/dev/null
ok "Windows drive is hidden from the desktop" 'udevadm info /dev/nvme0n1p2 | grep -q UDISKS_IGNORE=1'
ok "the drive Jarvis OS runs from is still writable" 'touch /var/.t && rm /var/.t'
V=/sys/firmware/efi/efivars; GG=8be4df61-93ca-11d2-aa0d-00e098032b8c; vv() { od -An -tx1 -j4 "$V/$1-$GG" | tr -d ' \n'; }; order=$(vv BootOrder)
say "note started from line $(vv BootCurrent) of the list $order"
ok "told to start here again next time, and only next time" 'systemctl start jarvis-os-start-up@next.service && [ "$(vv BootNext)" = "$(vv BootCurrent)" ] && [ "$(vv BootOrder)" = "$order" ]'
ok "start here every time, and back again" 'systemctl start jarvis-os-start-up@first.service && [ "$(vv BootOrder | cut -c1-4)" = "$(vv BootCurrent)" ] && systemctl start jarvis-os-start-up@undo.service && [ "$(vv BootOrder | fold -w4 | sort | tr -d "\n")" = "$(fold -w4 <<<"$order" | sort | tr -d "\n")" ]'
ok "no Windows in the list: refused, and nothing changed" '! systemctl start jarvis-os-start-up@windows.service && [ "$(vv BootNext)" = "$(vv BootCurrent)" ]'; systemctl reset-failed 'jarvis-os-start-up@*'
ok "and nobody else may write there" '! touch $V/x-$GG'; mount -o remount,rw $V; rm -f $V/BootNext-$GG; mount -o remount,ro $V   # put back, so the before and after can be compared
ok "firmware settings are read-only" 'findmnt -no OPTIONS /sys/firmware/efi/efivars | grep -qw ro'
ok "firewall is on and closed" 'firewall-cmd --state && [ "$(firewall-cmd --get-default-zone)" = jarvis ]'
ok "log-in screen service" 'systemctl is-active gdm'
ok "home screen is open" 'pgrep -f jarvis-os/home'
ok "home screen runs inside its safety box" '! pgrep -af jarvis-os | grep -q -- --no-sandbox'
ok "Steam" 'command -v steam'
shell() { runuser -u tester -- env XDG_RUNTIME_DIR=/run/user/$(id -u tester) DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u tester)/bus "$@"; }
ok "home screen helper is on" 'shell gnome-extensions info home@jarvis-os | grep -qiE "state: *(active|enabled)"'
ok "straight to the home screen, not the overview" 'shell gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.freedesktop.DBus.Properties.Get org.gnome.Shell OverviewActive | grep -q false'
ok "nothing else opened by itself" '! pgrep -x steam && ! pgrep -f "yafti|bazzite-portal"'
ok "firmware updates off" '! systemctl is-active fwupd'
as_him() { shell systemd-run --user --wait --quiet "$@"; }
D=/home/tester/.local/share/jarvis-laptop/app; install -d -o tester -g tester /home/tester/.local /home/tester/.local/share /home/tester/.local/share/jarvis-laptop "$D"
echo '{"name":"x","version":"9.9.9","main":"main.js"}' > "$D/package.json"
echo 'const {app,safeStorage:s}=require("electron");app.whenReady().then(()=>{require("fs").writeFileSync(app.getPath("userData")+"/said",[app.getVersion(),app.getName(),s.isEncryptionAvailable(),process.argv.slice(-1)].join(" "));app.exit(0)})' > "$D/main.js"
E=/usr/lib/jarvis-os/electron/electron
ok "it can tell the drive is encrypted, so the Mac may be remembered" '[ "$(shell env ELECTRON_RUN_AS_NODE=1 $E -p "require(\"/usr/lib/jarvis-os/link/encrypted.js\").encrypted()")" = true ]'
as_him /usr/libexec/jarvis-os/set-up-claude fetch-only
ok "Claude is fetched from Anthropic" 'shell /home/tester/.local/bin/claude --version'
ok "and knows nobody is signed in" '! shell /home/tester/.local/bin/claude auth status'
shell systemd-run --user --quiet ptyxis --new-window -- /usr/libexec/jarvis-os/set-up-claude
for i in $(seq 40); do pgrep -u tester -f firefox >/dev/null && break; sleep 2; done; sleep 25
ok "pressing sign in opens the web browser" 'pgrep -u tester -f firefox'
ok "the coloured window buttons are on" '[ "$(readlink /home/tester/.config/gtk-4.0/gtk.css)" = /usr/lib/jarvis-os/windows/gtk.css ] && shell gsettings get org.gnome.desktop.wm.preferences button-layout | grep -q "close,minimize,maximize:"'
ok "the desktop add-on that brings windows back is working" 'shell gnome-extensions info home@jarvis-os | grep -qw ACTIVE'
say "note picture 3-sign-in"; sleep 5
# The check-up, as his log-in would run it. There's no Nvidia card, Wi-Fi, battery or Bluetooth here, so those have to say so.
CK=$(shell env ELECTRON_RUN_AS_NODE=1 $E -e 'const k=require("/usr/lib/jarvis-os/home/checkup.js");(async()=>{for(const i of k.AUTO){const x=await k.one(i);console.log(i+"="+x.ok+" "+x.text)}})()' 2>&1); while read -r l; do say "note check-up: $l"; done <<<"$CK"
for w in 'windows=true' 'drive=true' 'secure=true' 'internet=true' 'speed=\(true\|false\) .*MB a second' 'graphics=false' 'wifi=false' 'bluetooth=false' 'charge=null'; do ok "check-up says $w" 'grep -q "^$w" <<<"$CK"'; done
ok "check-up leaves no test file behind" '[ ! -e /home/tester/.local/share/jarvis-os/speed-test ]'
blockdev --setrw /dev/nvme0n1; blockdev --setrw /dev/nvme0n1p2; ok "check-up notices if the Windows drive is not locked" 'shell env ELECTRON_RUN_AS_NODE=1 $E -e "require(\"/usr/lib/jarvis-os/home/checkup.js\").one(\"windows\").then(x=>process.exit(x.ok===false?0:1))"'; for d in /dev/nvme0n1p1 /dev/nvme0n1p2 /dev/nvme0n1; do blockdev --setro $d; done
ok "and it is locked again" '[ "$(blockdev --getro /dev/nvme0n1)$(blockdev --getro /dev/nvme0n1p2)" = 11 ]'
pkill -u tester firefox; pkill -u tester ptyxis; pkill -u tester -f jarvis-os/home; sleep 3
# The voice, with a pretend microphone and speaker. The question is asked aloud with the internet switched off, and his answer is listened to.
as_node() { shell env ELECTRON_RUN_AS_NODE=1 JARVIS_VOICE_LIB=/usr/lib/jarvis-os/voice $E -e "$1"; }
t=$(date +%s); as_node 'const p=require("/usr/lib/jarvis-os/home/parts.js");p.get("voice").then(()=>p.get("vision")).catch(e=>{console.error(e);process.exit(1)})' 2>/dev/ttyS0
ok "the voice and Vision files arrive and match their fingerprints" 'as_node "const p=require(\"/usr/lib/jarvis-os/home/parts.js\");process.exit(p.have(\"voice\")&&p.have(\"vision\")?0:1)"'
say "note fetched in $(( $(date +%s) - t )) seconds"
S='const s=require("/usr/lib/jarvis-os/voice/node_modules/sherpa-onnx-node"),fs=require("fs"),M=process.env.HOME+"/.local/share/jarvis-os/models/",{sounds}=require("/usr/lib/jarvis-os/home/mouth.js");'
export HOME=/home/tester
as_node "$S"'const t=new s.OfflineTts({model:{kokoro:{model:M+"kokoro/model.onnx",voices:M+"kokoro/voices.bin",tokens:M+"kokoro/tokens.txt",lexicon:""},numThreads:4,provider:"cpu"},maxNumSentences:1});const ok=new Set([...fs.readFileSync(M+"kokoro/tokens.txt","utf8")]);for(const [f,q] of [["a","Hey Vision, what is twelve times nine?"],["b","Jarvis, how are you this evening?"]]){const a=t.generate({text:"",enableExternalBuffer:false,generationConfig:{sid:27,speed:1,phonemeCodepoints:[[...sounds(q)].filter(c=>ok.has(c)).map(c=>c.codePointAt(0))]}});s.writeWave("/home/tester/"+f+".wav",{samples:a.samples,sampleRate:a.sampleRate})}'
shell pactl load-module module-null-sink sink_name=ears sink_properties=device.description=ears; shell pactl load-module module-remap-source master=ears.monitor source_name=mic; shell pactl load-module module-null-sink sink_name=loud
shell pactl set-default-source mic; shell pactl set-default-sink loud
# Fixing a problem, on a real sound system: muted, found, fixed. Then his files locked, read back and put back somewhere else.
shell wpctl set-mute @DEFAULT_AUDIO_SINK@ 1; as_node 'const d=require("/usr/lib/jarvis-os/home/doctor.js");(async()=>{const r=await d.look("sound");console.log("JARVIS-CHECK note asked about the sound: "+r.text);process.exit(/muted/.test(r.text)&&r.fix.id==="unmute"&&(await d.fix("unmute")).ok?0:1)})()' > /dev/ttyS0; ok "he finds the sound is muted and turns it on" '[ '$?' = 0 ] && ! shell wpctl get-volume @DEFAULT_AUDIO_SINK@ | grep -q MUTED'
as_node 'const d=require("/usr/lib/jarvis-os/home/doctor.js");d.report().then(r=>console.log(r))' > /tmp/report 2>/dev/null; ok "the report for Claude is written, with no addresses in it" 'grep -q "What I found" /tmp/report && ! grep -qE "([0-9a-f]{2}:){5}[0-9a-f]{2}|([0-9]{1,3}[.]){3}[0-9]{1,3}" /tmp/report'
echo 'my own letter' > /home/tester/letter.txt; chown tester: /home/tester/letter.txt; ok "his files are backed up, locked, and come back" 'as_node "const B=require(\"/usr/lib/jarvis-os/home/backup.js\"),f=require(\"fs\"),h=process.env.HOME,k=Buffer.alloc(32,7),o=h+\"/.cache/b\",z=f.mkdtempSync(h+\"/.cache/z-\");(async()=>{const m=await B.make({home:h,key:k,salt:Buffer.alloc(16),out:o});if(m.files<3||f.readFileSync(o).includes(\"my own letter\"))throw 1;await B.restore({file:o,key:k,home:z});if(f.readFileSync(z+\"/letter.txt\",\"utf8\")!==\"my own letter\\n\")throw 2;f.rmSync(o);f.rmSync(z,{recursive:true})})().catch(e=>{console.error(e);process.exit(1)})"'
ok "game mode quietens the pop-ups and puts them back" 'as_node "const {Game}=require(\"/usr/lib/jarvis-os/home/game.js\"),c=require(\"child_process\"),b=()=>c.execSync(\"gsettings get org.gnome.desktop.notifications show-banners\").toString().trim();(async()=>{const g=new Game({power:async()=>true});await g.start();if(b()!==\"false\")throw 1;await g.stop();if(b()!==\"true\"||g.on)throw 2})().catch(()=>process.exit(1))"'
nmcli networking off; sleep 2; ok "the internet is off" '! curl -sm 5 https://www.google.com'
install -d -o tester -g tester /home/tester/.config/jarvis-os; echo '{"on":true}' > /home/tester/.config/jarvis-os/voice.json; chown tester: /home/tester/.config/jarvis-os/voice.json
shell systemd-run --user --quiet /usr/libexec/jarvis-os/home; for i in $(seq 60); do pgrep -u tester -f mouth.js >/dev/null && break; sleep 1; done; sleep 20
mic_on() { shell pactl list source-outputs | grep -iE 'application.(name|process.binary) = ' | grep -qiE 'chromium|electron|jarvis'; }   # not the pretend microphone's own wiring
ok "the voice is on" 'pgrep -u tester -f jarvis-os/home/ears.js && pgrep -u tester -f jarvis-os/home/mouth.js'
ok "the microphone is in use" 'mic_on'
# Only the part with sound in it is listened to: long silence makes the listener add words that were never said.
hear() { shell timeout "$2" parecord -d loud.monitor --latency-msec=200 --rate=16000 --channels=1 --file-format=wav /home/tester/said.wav & sleep 1; shell pw-play --target ears "/home/tester/$1.wav"; wait $!
  as_node "$S"'const e=M+"ears/",r=new s.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:e+"encoder.int8.onnx",decoder:e+"decoder.int8.onnx",joiner:e+"joiner.int8.onnx"},tokens:e+"tokens.txt",numThreads:4,provider:"cpu",modelType:"nemo_transducer"}}),w=s.readWave("/home/tester/said.wav",false),x=w.samples,q=r.createStream();let i=x.findIndex(v=>Math.abs(v)>.01),j=x.findLastIndex(v=>Math.abs(v)>.01);q.acceptWaveform({sampleRate:w.sampleRate,samples:i<0?new Float32Array(16000):x.slice(Math.max(0,i-5000),j+5000)});r.decode(q);console.log(r.getResult(q).text)' 2>/dev/null; }
a=$(hear a 75); [ -n "$a" ] || { say "note he missed his name the first time, so he was asked again"; a=$(hear a 75); }   # a miss now and then is expected; two in a row is not
say "note asked aloud, offline: Hey Vision, what is twelve times nine?"; say "note Vision said aloud: $a"; say "note picture 4-vision"
ok "Vision heard, worked it out and answered aloud with no internet" 'grep -qiE "108|hundred and eight([^y]|$)" <<<"$a"'
a=$(hear b 20); grep -qiE "sign|internet" <<<"$a" || { say "note he missed his name the first time (heard: $a), so he was asked again"; a=$(hear b 30); }   # the same second go as above, and only one
say "note Jarvis, not signed in and offline, said aloud: $a"; ok "Jarvis answers to his name and says what is wrong" 'grep -qiE "sign|internet" <<<"$a"'
echo "tester:practice only" | chpasswd   # the desktop only truly locks when there is a password
shell timeout 20 gdbus monitor --system --dest org.freedesktop.login1 > /tmp/m1 & shell timeout 20 gdbus monitor --session --dest org.gnome.ScreenSaver > /tmp/m2 & sleep 2
shell loginctl lock-session "$(loginctl --no-legend list-sessions | awk '$3=="tester"&&/seat0/{print $1;exit}')"; sleep 10; say "note lock signs: $(grep -oE "LockedHint': <[a-z]+>" /tmp/m1 | tr '\n' ' ') $(grep -oE 'ActiveChanged .*' /tmp/m2 | tr '\n' ' ') sessions: $(loginctl --no-legend list-sessions | tr '\n' ';')"
ok "locked: he stops listening" '! pgrep -u tester -f jarvis-os/home/ears.js'
ok "locked: the microphone is let go" '! mic_on'
pkill -u tester -f jarvis-os/home; sleep 2; ok "nothing of Vision is left running" '! pgrep llama-server'
nmcli networking on; rm -rf /home/tester/.local/share/jarvis-os/models /home/tester/*.wav
bad=$(systemctl --failed --no-legend --plain | awk '{print $1}' | tr '\n' ' '); say "note services that failed: ${bad:-none}"
say "note start-up time: $(systemd-analyze 2>/dev/null | head -1)"
say finished; sleep 5; systemctl poweroff
'''
USER = r'''
echo 'JARVIS-CHECK note the drive was unlocked with the keyboard' > /dev/ttyS0
useradd -m -c "Test Person" tester; passwd -d tester; mkdir -p /etc/gdm
printf '[daemon]\nAutomaticLoginEnable=True\nAutomaticLogin=tester\nInitialSetupEnable=False\n' > /etc/gdm/custom.conf
install -d -o tester -g tester /home/tester/.config; touch /home/tester/.config/gnome-initial-setup-done; chown tester:tester /home/tester/.config/*
'''
if by_hand:
    USER = "echo 'JARVIS-CHECK note the drive was unlocked with the keyboard' > /dev/ttyS0"
    CHECK = r'''
say() { echo "JARVIS-CHECK $*" > /dev/ttyS0; }
ok() { if eval "$2" >/dev/null 2>&1; then say "ok $1"; else say "FAIL $1"; fi; }
until pgrep -f /usr/libexec/gnome-initial-setup >/dev/null; do sleep 2; done; sleep 12; say "note the first-start screen is up"
ok "the home screen stays out of the way until there is a log-in" '! pgrep -f jarvis-os/home'
until getent passwd 1000 >/dev/null; do sleep 2; done; say "note a log-in was made"
for i in $(seq 60); do pgrep -u 1000 -f jarvis-os/home >/dev/null && break; sleep 3; done; sleep 15
ok "Secure Boot is on" 'mokutil --sb-state | grep -q enabled'
ok "the trust key added by hand is known" 'mokutil --list-enrolled | grep -qi "universal blue\|ublue"'
ok "his log-in has the name he typed" 'getent passwd 1000 | cut -d: -f5 | grep -q "Test Person"'
ok "his log-in has a password" 'passwd -S "$(id -nu 1000)" | grep -q " P "'
ok "his log-in may change settings" 'id -nG "$(id -nu 1000)" | grep -qw wheel'
ok "the home screen opened for him" 'pgrep -u 1000 -f jarvis-os/home'
ok "nothing else opened by itself" '! pgrep -x steam && ! pgrep -f "yafti|bazzite-portal"'
ok "Windows drive is read-only" '[ "$(blockdev --getro /dev/nvme0n1)$(blockdev --getro /dev/nvme0n1p2)" = 11 ]'
# The Mac is only remembered if his key can be locked away: with the password he logs in with, on this encrypted drive.
him=$(id -nu 1000); H=$(getent passwd 1000 | cut -d: -f6); D=$H/.local/share/jarvis-laptop/app; runuser -u "$him" -- mkdir -p "$D"
echo '{"name":"x","version":"9.9.9","main":"main.js"}' > "$D/package.json"
echo 'const {app,safeStorage:s}=require("electron");app.whenReady().then(()=>{const f=app.getPath("userData")+"/said",on=s.isEncryptionAvailable();let b="";try{b=s.decryptString(s.encryptString("hello"))}catch(e){b=String(e)}require("fs").writeFileSync(f,[app.getVersion(),app.getName(),on,s.getSelectedStorageBackend(),b,process.argv.slice(-1)].join(" "));const l=app.getPath("userData")+"/link";require("fs").mkdirSync(l,{recursive:true});require("fs").writeFileSync(l+"/link.json",JSON.stringify({pub:"p",mac:"m",host:"h",locked:s.encryptString("his own key").toString("base64")}));app.exit(0)})' > "$D/main.js"
runuser -u "$him" -- env XDG_RUNTIME_DIR=/run/user/1000 DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus systemd-run --user --wait --quiet timeout 60 /usr/lib/jarvis-os/electron/electron /usr/lib/jarvis-os/link --open=mac
say "note the Mac app said: $(cat "$H/.config/JARVIS/said")"
ok "the Mac app opens at the right tool, and can lock its key away" 'grep -q "^9.9.9 JARVIS true gnome_libsecret hello --open=mac$" "$H/.config/JARVIS/said"'
echo 'const p=require("child_process").spawn(process.execPath,["/usr/lib/jarvis-os/link/key.js"],{env:{...process.env,ELECTRON_RUN_AS_NODE:undefined},stdio:["ignore","ignore","ignore","ipc"]});let k="";p.on("message",m=>k=m.me&&m.me.priv);p.on("exit",()=>process.exit(k==="his own key"?0:1))' > /tmp/key.js; chmod 644 /tmp/key.js
ok "sending files can use that locked key" 'runuser -u "$him" -- env XDG_RUNTIME_DIR=/run/user/1000 DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus systemd-run --user --wait --quiet -E ELECTRON_RUN_AS_NODE=1 timeout 60 /usr/lib/jarvis-os/electron/electron /tmp/key.js'
say finished; sleep 5; systemctl poweroff
'''
if updating:
    # The practice version of the settings file: take the "try" copy, which is signed as not yet tested.
    USER = "echo 'JARVIS-CHECK note the drive was unlocked with the keyboard' > /dev/ttyS0\n" + r"""
if ! getent passwd tester >/dev/null; then useradd -m -c "Test Person" -G wheel tester; passwd -d tester; mkdir -p /etc/gdm
printf '[daemon]\nAutomaticLoginEnable=True\nAutomaticLogin=tester\nInitialSetupEnable=False\n' > /etc/gdm/custom.conf
install -d -o tester -g tester /home/tester/.config; touch /home/tester/.config/gnome-initial-setup-done; chown tester:tester /home/tester/.config/*; fi
mkdir -p /run/systemd/system/jarvis-os-update@.service.d; printf 'TAG=try\nSTATE=try\n' > /run/practice-settings
printf '[Service]\nEnvironment=JARVIS_UPDATE_SETTINGS=/run/practice-settings\n' > /run/systemd/system/jarvis-os-update@.service.d/practice.conf; systemctl daemon-reload
"""
    CHECK = r'''
say() { echo "JARVIS-CHECK $*" > /dev/ttyS0; }
ok() { if eval "$2" >/dev/null 2>&1; then say "ok $1"; else say "FAIL $1"; fi; }
for i in $(seq 60); do pgrep -f jarvis-os/home >/dev/null && break; sleep 3; done; sleep 15
v=$(cut -d'"' -f2 /usr/lib/jarvis-os/version); note=/run/jarvis-os/update.json
shell() { runuser -u "$1" -- env XDG_RUNTIME_DIR=/run/user/$(id -u "$1") DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u "$1")/bus "${@:2}"; }
as_him() { shell tester systemd-run --user --wait --quiet "$@"; }
if [ ! -e /var/updated ]; then
  timeout 300 systemctl is-system-running --wait >/dev/null; say "note running version $v"   # Bazzite restarts itself once on the first start
  ok "an unchecked copy of this project is refused" '! bootc switch ghcr.io/finassassins/jarvis-os:try && [ "$(bootc status --json | jq .status.staged)" = null ]'
  as_him systemctl start --no-ask-password jarvis-os-update@check.service
  ok "he can look for an update, and it is there and genuine" 'jq -e ".state == \"available\"" $note'
  say "note looking for an update said: $(jq -r .text $note)"
  ok "looking did not install anything" '[ "$(bootc status --json | jq .status.staged)" = null ]'
  ok "he can not start other system services without a password" '! as_him systemctl start --no-ask-password sshd.service && ! as_him systemctl restart --no-ask-password firewalld.service'
  echo "$v" > /var/updated; t=$(date +%s); as_him systemctl start --no-ask-password jarvis-os-update@install.service
  ok "he said yes and it installed" 'jq -e ".state == \"ready\"" $note'
  say "note installing said: $(jq -r .text $note) ($(( $(date +%s) - t )) seconds)"; journalctl -b -u jarvis-os-update@install.service -o cat | tail -5 | while read -r l; do say "note $l"; done
  jq -e '.state == "ready"' $note >/dev/null || { say finished; sleep 3; systemctl poweroff; exit; }
  systemctl reboot; exit
fi
say "note running version $v"
ok "the new version is running" '[ "$v" -gt "$(cat /var/updated)" ]'
ok "his log-in and files are still there" 'id tester && [ -e /home/tester/.config/gnome-initial-setup-done ]'
ok "the old version is kept, to go back to" '[ "$(bootc status --json | jq .status.rollback)" != null ]'
ok "Secure Boot is on" 'mokutil --sb-state | grep -q enabled'
ok "running from an encrypted drive" 'lsblk -snro TYPE $(findmnt -nvo SOURCE /sysroot) | grep -q crypt'
ok "home screen is open" 'pgrep -f jarvis-os/home'
ok "Windows drive is read-only" '[ "$(blockdev --getro /dev/nvme0n1)$(blockdev --getro /dev/nvme0n1p2)" = 11 ]'
ok "the new version still refuses unchecked copies" '! bootc switch ghcr.io/finassassins/jarvis-os:try'
as_him systemctl start --no-ask-password jarvis-os-update@check.service
ok "it knows it is up to date" 'jq -e ".state == \"current\"" $note'
say finished; sleep 5; systemctl poweroff
'''
b64 = lambda s: base64.b64encode(s.encode()).decode()
unit = lambda s, more: f'[Unit]\nDescription=Jarvis OS practice test\n{more}\n[Service]\nType=oneshot\nTimeoutStartSec=2400\nExecStart=/usr/bin/bash -c "echo {b64(s)} | base64 -d | bash"\n'
creds = {'systemd.extra-unit.jarvis-test-user.service': unit(USER, 'Before=gdm.service\nAfter=systemd-sysusers.service local-fs.target'), 'systemd.extra-unit.jarvis-test-check.service': unit(CHECK, 'After=gdm.service'),
         'systemd.unit-dropin.graphical.target': '[Unit]\nWants=jarvis-test-user.service jarvis-test-check.service\n'}
smbios = []
for i, (k, v) in enumerate(creds.items()):
    f = out / f'cred{i}'; f.write_text(f'io.systemd.credential.binary:{k}={b64(v)}'); smbios += ['-smbios', f'type=11,path={f}']

kvm = os.access('/dev/kvm', os.W_OK); print('fast mode (KVM):', kvm, flush=True)
q = subprocess.Popen(['qemu-system-x86_64', '-M', 'q35,smm=on,accel=' + ('kvm' if kvm else 'tcg'), '-cpu', 'host' if kvm else 'max', '-smp', '4', '-m', '6144' if by_hand or updating else '10240', '-display', 'none', '-vga', 'none', '-device', 'virtio-vga,xres=1920,yres=1080',
    '-global', 'driver=cfi.pflash01,property=secure,value=on', '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={OVMF}/OVMF_CODE_4M.secboot.fd', '-drive', f'if=pflash,format=raw,unit=1,file={vars1}',
    '-device', 'qemu-xhci', '-drive', f'if=none,id=usb,format=qcow2,file={layer},cache=unsafe', '-device', 'usb-storage,drive=usb,bootindex=1,removable=on',
    '-drive', f'if=none,id=win,format=raw,file={win}', '-device', 'nvme,drive=win,serial=PRETENDWINDOWS', '-nic', 'user,model=virtio-net-pci',
    '-serial', f'file:{out}/serial.log', '-qmp', f'unix:{out}/qmp.sock,server=on,wait=off', *smbios])

def join(p):
    for _ in range(100):
        try: s = socket.socket(socket.AF_UNIX); s.connect(str(p)); return s
        except OSError: time.sleep(.1)
    sys.exit('the test computer did not start')
qmp = join(out / 'qmp.sock'); qf = qmp.makefile('rw')
def ask(c, **a):
    try: qf.write(json.dumps({'execute': c, 'arguments': a}) + '\n'); qf.flush()
    except OSError: return None   # it has just switched itself off
    while True:
        try: l = qf.readline()
        except OSError: return None
        if not l: return None
        m = json.loads(l)
        if 'return' in m or 'error' in m: return m
qf.readline(); ask('qmp_capabilities')
picture = lambda n: ask('screendump', filename=str(out / f'{n}.png'), format='png')
def press(*ks):
    for k in ks: ask('send-key', keys=[{'type': 'qcode', 'data': x} for x in k.split('+')]); time.sleep(.6)
KEYS = {' ': 'spc', '-': 'minus', '.': 'dot'}
def type_it(s, enter='\n'):
    for c in s + enter:
        k = 'ret' if c == '\n' else 'tab' if c == '\t' else KEYS.get(c, c.lower()); ks = ([{'type': 'qcode', 'data': 'shift'}] if c.isupper() else []) + [{'type': 'qcode', 'data': k}]
        ask('send-key', keys=ks); time.sleep(.15)

# The blue key screen. Its countdown is the sign that it's up; after that each screen gets these keys.
KEY_STEPS = [['down'], ['down', 'ret'], ['ret'], ['down', 'ret'], ['down', 'ret'], ['down', 'ret'], ['ret']] if by_hand else []
before_key, person = 0, by_hand
LOGIN = 'Practice-Kettle-42'
log, tries, typed, seen, shot, start, limit = '', 0, 0, 0, 0, time.time(), 1000 if by_hand else 2600 if updating else 2000
while q.poll() is None and time.time() - start < limit:
    time.sleep(.5); log = (out / 'serial.log').read_text(errors='replace')   # a file, because a socket nobody is reading can stop for good
    if KEY_STEPS:
        if 'Booting in' in log:
            before_key = log.count('GRUB version')   # starts from before the key was known don't count
            for n, keys in enumerate(KEY_STEPS): picture(f'key-{n + 1}'); press(*keys); time.sleep(3)
            KEY_STEPS = []; print('trust key added on the key screen', flush=True)
        elif time.time() - start > 180: print('the key screen never came up'); break
        continue
    if person and 'the first-start screen is up' in log:
        person = False; picture('login-0'); press('ret'); time.sleep(4); picture('login-1'); type_it('Test Person', ''); time.sleep(4); picture('login-2'); press('alt+n'); time.sleep(4); picture('login-3')
        # two Tabs, because one lands on the show-password eye
        type_it(LOGIN, '\t\t'); type_it(LOGIN, ''); time.sleep(3); picture('login-4'); press('alt+n'); time.sleep(6); picture('login-5'); press('ret'); time.sleep(5); picture('login-6')
    # Typed on the ordinary keyboard, at the ordinary password screen, until the drive opens (at most six goes).
    # Bazzite restarts itself once after the very first start, so each start gets its own password.
    starts, opened = log.count('GRUB version') - before_key, log.count('unlocked with the keyboard')
    if starts > seen: seen, typed = starts, time.time()
    if starts > opened and tries < 8 and time.time() - typed > 35: tries += 1; picture(f'1-password-{tries}'); type_it(password); typed = time.time(); print('password typed', flush=True)
    if time.time() - shot > 30: shot = time.time(); n = int((shot - start) // 30); picture(f'at-{n * 30:04d}s')
    for n in re.findall(r'JARVIS-CHECK note picture ([\w-]+)', log):
        if not (out / f'{n}.png').exists(): picture(n)
    if 'JARVIS-CHECK finished' in log and not (out / '2-home.png').exists(): picture('2-home')
if q.poll() is None: picture('stuck'); q.kill()
q.wait(); log = (out / 'serial.log').read_text(errors='replace')

lines = [re.sub(r'\x1b\[[0-9;?]*[A-Za-z]', '', l).strip() for l in log.splitlines() if 'JARVIS-CHECK' in l]; bad = 0
def result(good, what):
    global bad; print(('  ok   ' if good else '  FAIL ') + what); bad += not good
print('\nJarvis OS start-up test' + (', every step by hand on a computer that has never seen it' if by_hand else ', installing an update' if updating else ''))
result('JARVIS-CHECK finished' in log, 'started, unlocked and finished its own checks')
for l in lines:
    t = l.split('JARVIS-CHECK ', 1)[1]
    if t.startswith('ok '): result(True, t[3:])
    elif t.startswith('FAIL '): result(False, t[5:])
    elif t.startswith('note '): print('  note ' + t[5:])
result(sha(win) == win_before, 'the pretend Windows drive is identical, byte for byte')
def firmware(f):
    j = out / (f.name + '.json'); subprocess.run(['virt-fw-vars', '-i', f, '--output-json', j], check=True); return {v['name']: v['data'] for v in json.loads(j.read_text())['variables']}
a, b = firmware(vars0), firmware(vars1)
named = [n for n in b if re.fullmatch(r'Boot[0-9A-F]{4}', n) and 'fedora' in bytes.fromhex(b[n]).decode('utf-16-le', 'ignore').lower()]
result(not named, "nothing was added to the firmware's start-up list")
result(all(a.get(n) is not None and a.get(n) == b.get(n) for n in ('PK', 'KEK', 'db', 'dbx')), 'the Secure Boot lists BitLocker watches did not change')
print('  note firmware notes that are new or different: ' + (', '.join(sorted(n for n in set(a) | set(b) if a.get(n) != b.get(n))) or 'none'))
sys.stdout.flush(); os._exit(1 if bad else 0)   # no tidying up of a connection that has already gone
