#!/bin/bash
# Puts Jarvis OS on the one drive Finley has agreed to in the Jarvis OS chat. It wipes that drive. It goes ahead only if:
#  - the drive is on USB, with exactly this serial number and size, and it is the only outside drive plugged in
#  - he types the wipe words himself, when the installer shows him the drive
set -u; cd "$(dirname "$0")" || exit 1; here=$PWD
# shellcheck disable=SC1091
. "$here/hand-over/versions" || exit 1   # only on his Mac, never in the public project. SERIAL, SIZE, SECTION, KIND: the one agreed drive. COPY, WITH: which Jarvis OS and which installer, by fingerprint. HELPER, SUM: the small Linux
[ -n "${SERIAL:-}" ] && [ -n "${SIZE:-}" ] || exit 1
t=$(mktemp -d /tmp/jarvis-install.XXXXXX) || exit 1; trap 'case $t in /tmp/jarvis-install.*) rm -rf "$t";; esac' EXIT
bad() { echo; echo "STOPPED: $*"; echo "Tell Claude what it says above."; exit 1; }
[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || bad "this needs macOS 14 or later"
[ "$(df -k / | awk 'NR==2{print int($4/1048576)}')" -ge 10 ] || bad "the Mac needs 10 GB free"
xcode-select -p >/dev/null 2>&1 || bad "Apple's code tools (Xcode) aren't set up"
echo "Getting ready..."
swiftc -O -o "$t/hand-over" "$here/hand-over/hand-over.swift" 2>"$t/err" && codesign -s - --entitlements "$here/hand-over/entitlements.plist" "$t/hand-over" 2>>"$t/err" || { grep error: "$t/err" | head; bad "the hand-over program couldn't be made"; }
info() { diskutil info -plist "$1" | plutil -extract "$2" raw - 2>/dev/null; }
if [ -n "${JARVIS_PRETEND:-}" ]; then   # only for practising: a disk image, never a real drive
  n=$JARVIS_PRETEND SERIAL=PRETEND-1 SIZE=$(info "$n" Size) KIND="PRETEND DRIVE"; [ "$(info "$n" BusProtocol)" = "Disk Image" ] || bad "$n isn't a pretend drive"; check=() words="jarvis.practice"
else
  all=$(diskutil list external physical | sed -nE 's#^/dev/(disk[0-9]+) .*#\1#p'); [ -n "$all" ] || bad "no outside drive is plugged in"
  [ "$(wc -l <<<"$all")" -eq 1 ] || bad "more than one outside drive is plugged in. Eject the others in Finder, unplug them, and run this again"
  n=$all; [ "$("$t/hand-over" --who "$n")" = "$SERIAL" ] || bad "the drive plugged in isn't the one that was agreed ($KIND, serial $SERIAL)"
  [ "$(info "$n" Internal)" = false ] && [ "$(info "$n" Size)" = "$SIZE" ] || bad "the drive's size isn't what was agreed"; check=(--usb-serial "$SERIAL") words=''
fi
used=$(for p in $(diskutil list "$n" | grep -oE "${n}s[0-9]+$"); do [ "$(info "$p" Content)" = Apple_APFS ] && info "$p" DiskUUID; done); kinds=$(diskutil list "$n" | sed -nE "s/^ +([1-9][0-9]*): +(.*) [0-9.]+ [KMGT]?B +${n}s[0-9]+\$/\1 \2/p" | sed -E 's/ JARVIS-EFI//; s/ +/ /g; s/ $//' | tr '\n' ',')
# The Mac can't see these sections' names. The installer reads them itself and refuses unless all four are exactly its own.
[ -z "$used" ] && [ "$kinds" = "1 Bios Boot Partition,2 EFI,3 Linux Filesystem,4 Linux Filesystem," ] && { used=again; echo "This drive looks like it was stopped halfway last time. If so, it will be started again."; }
[[ $used =~ ^([0-9A-F-]{36}|again)$ ]] || bad "the drive's main section couldn't be found"
[ -n "${JARVIS_PRETEND:-}" ] || [ "$used" = again ] || [ "$used" = "${SECTION:-}" ] || bad "what's on the drive isn't what was agreed"
echo; echo "    $KIND"; echo "    Serial: $SERIAL"; echo "    Size:   $SIZE bytes"; echo
diskutil list "$n"; diskutil apfs list 2>/dev/null | grep -A60 "$n" | sed -nE 's/^.*Name: +(.*) \(.*/    It holds: \1/p' | head -5
q="Has Claude shown you this drive in the chat, and did you say yes there? (yes/no) "; [ -z "${JARVIS_PRETEND:-}" ] || q="This is only practice. Pretend Claude has shown you the drive: did you say yes there? (yes/no) "
echo; while read -rst 1 -n 1000; do :; done; read -rp "$q" a; [ "$a" = yes ] || bad "nothing was changed"
f="$HOME/Library/Caches/jarvis-os-helper"; mkdir -p "$f"; h="$f/helper-$(uname -m).tar"
[ "$(shasum -a 256 "$h" 2>/dev/null | cut -c1-64)" = "$SUM" ] || { echo "Fetching the small Linux..."; curl -fL --progress-bar -o "$h" "$HELPER" && [ "$(shasum -a 256 "$h" | cut -c1-64)" = "$SUM" ] || bad "the small Linux couldn't be fetched, or isn't the right one"; }
tar -xf "$h" -C "$t" && gunzip "$t/kernel.gz" "$t/system.img.gz" && dd if=/dev/zero of="$t/system.img" bs=1 count=1 seek=12884901887 conv=notrunc 2>/dev/null || bad "the small Linux couldn't be opened"
diskutil unmountDisk "$n" || bad "the drive is in use. Close anything using it and run this again"
echo "Your Mac will ask for your Mac password. Nothing shows while you type it."
sudo "$t/hand-over" --drive "/dev/r$n" --bytes "$SIZE" --serial "$SERIAL" ${check[@]+"${check[@]}"} --kernel "$t/kernel" --system "$t/system.img" --internet --memory 6144 \
  --say "console=hvc0 root=/dev/vdb rw quiet systemd.show_status=false systemd.tty.term.hvc0=dumb systemd.tty.rows.hvc0=30 systemd.tty.columns.hvc0=100 systemd.tty.term.console=dumb systemd.tty.rows.console=30 systemd.tty.columns.console=100 jarvis.used=$used jarvis.copy=$COPY jarvis.with=$WITH $words" | tee "$t/log"
tr -d '\r' < "$t/log" > /tmp/jarvis-last.log   # what was on the screen; passwords never are
tr -d '\r' < "$t/log" | grep -q '^JARVIS-RESULT: done$' || bad "it didn't finish"
[ -n "${JARVIS_PRETEND:-}" ] || { rm -rf "$f"; diskutil eject "$n"; }; echo; echo "JARVIS OS IS ON THE DRIVE."
[ -n "${JARVIS_PRETEND:-}" ] || echo "If the Mac says it can't read it, press Eject. Tell Claude: it's on."
