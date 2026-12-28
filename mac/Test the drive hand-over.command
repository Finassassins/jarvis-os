#!/bin/bash
# Can this Mac give a whole drive to the Jarvis OS installer? Tried with a 64 MB pretend drive (a disk image) made here and thrown away after.
# It can't touch a real drive: it only goes ahead with a "Disk Image" of exactly this size, made from its own file.
set -u; cd "$(dirname "$0")" || exit 1; here=$PWD; out="$here/Hand-over test result.txt"; SIZE=67108864 dev=''
t=$(mktemp -d /tmp/jarvis-hand-over.XXXXXX) || exit 1; : > "$out" || exit 1
say() { echo "$*" | tee -a "$out"; }; end() { [ -n "$dev" ] && hdiutil detach "$dev" >/dev/null 2>&1; case $t in /tmp/jarvis-hand-over.*) rm -rf "$t";; esac; }; trap end EXIT
bad() { say "NOT WORKING: $*"; say "Tell Claude: the hand-over test is done."; exit 1; }
say "Drive hand-over test, $(date '+%a %d %b %Y %H:%M'). Pretend drive only."
v=$(sw_vers -productVersion); say "macOS $v, $(uname -m), $(sysctl -n hw.memsize | awk '{print int($1/2^30)}') GB memory"
[ "${v%%.*}" -ge 14 ] || bad "this needs macOS 14 or later"
free=$(df -k / | awk 'NR==2{print int($4/1048576)}'); say "Free space: $free GB"; [ "$free" -ge 3 ] || bad "less than 3 GB free"
xcode-select -p >/dev/null 2>&1 || bad "Apple's code tools (Xcode) aren't set up"
echo "Getting ready, about a minute..."
swiftc -O -o "$t/hand-over" "$here/hand-over/hand-over.swift" 2>"$t/err" && codesign -s - --entitlements "$here/hand-over/entitlements.plist" "$t/hand-over" 2>>"$t/err" || { grep error: "$t/err" | head -5 >> "$out"; bad "the hand-over program couldn't be made"; }
gunzip -c "$here/hand-over/kernel-$(uname -m).gz" > "$t/kernel" && cp "$here/hand-over/start-$(uname -m).gz" "$t/start" || bad "the small Linux is missing"
mkfile -n $SIZE "$t/pretend.dmg" 2>/dev/null || dd if=/dev/zero of="$t/pretend.dmg" bs=1048576 count=64 2>/dev/null
printf 'THIS IS THE PRETEND ONE!' | dd of="$t/pretend.dmg" conv=notrunc 2>/dev/null
dev=$(hdiutil attach -nomount -imagekey diskimage-class=CRawDiskImage "$t/pretend.dmg" | awk 'NR==1{print $1}'); n=${dev#/dev/}
[[ $n =~ ^disk[0-9]+$ ]] || bad "the pretend drive didn't appear"
get() { diskutil info -plist "$dev" | plutil -extract "$1" raw - 2>/dev/null; }
[ "$(get BusProtocol)" = "Disk Image" ] && [ "$(get Size)" = $SIZE ] || bad "that isn't the pretend drive, so nothing was done"
hdiutil info | grep -q "$t/pretend.dmg" || bad "that isn't the pretend drive, so nothing was done"
say "Pretend drive: $n, 64 MB"
run() { "$@" "$t/hand-over" --drive "/dev/r$n" --bytes "${B:-$SIZE}" --serial PRETEND-1 --kernel "$t/kernel" --start "$t/start" --say "console=hvc0 quiet panic=-1 rdinit=/init" </dev/null 2>&1; }
B=12345 run env | grep -q 'STOPPED: the drive is' && say "ok   a drive of the wrong size is refused" || bad "a wrong size wasn't refused"
run ${AS_ADMIN:+sudo} > "$t/log" & p=$!; (for _ in $(seq 120); do sleep 1; kill -0 $p 2>/dev/null || exit; done; kill $p) >/dev/null 2>&1 & disown; wait $p
tr -d '\r' < "$t/log" | grep -E '^(GUEST|STOPPED)' >> "$out"
g() { tr -d '\r' < "$t/log" | sed -n "s/^GUEST $1=//p"; }
[ -n "$(g sum)" ] || { tail -15 "$t/log" >> "$out"; bad "the small Linux didn't finish"; }
ok() { if [ "$2" = "$3" ]; then say "ok   $1"; else say "BAD  $1 (wanted $3, got $2)"; f=1; fi; }; f=0
ok "it was given one drive and no other" "$(g drives)" 1; ok "it was the right one, by name" "$(g serial)" PRETEND-1; ok "the size matches" "$(g bytes)" $SIZE
ok "it could read what the Mac wrote" "$(g found)" "THIS IS THE PRETEND ONE!"
ok "the Mac reads back exactly what it wrote, all 64 MB" "$(dd if="/dev/r$n" bs=1048576 2>/dev/null | shasum -a 256 | cut -c1-64)" "$(g sum)"
hdiutil detach "$dev" >/dev/null 2>&1 && dev='' && say "ok   the pretend drive is put away"
[ $f = 0 ] || bad "see the lines marked BAD"
say "IT WORKS. This Mac can hand a whole drive over."; say "Tell Claude: the hand-over test is done."; echo; echo "You can close this window."
