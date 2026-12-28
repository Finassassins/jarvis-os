#!/bin/bash
# The whole job on a pretend drive (a disk image), exactly as it will go on the real one. The pretend drive is made here and thrown away after.
set -u; cd "$(dirname "$0")" || exit 1
free=$(df -k / | awk 'NR==2{print int($4/1048576)}'); [ "$free" -ge 24 ] || { echo "STOPPED: practising needs 24 GB free, and there is $free GB. Tell Claude."; exit 1; }
t=$(mktemp -d /tmp/jarvis-practice.XXXXXX) || exit 1; n=''
end() { [ -n "$n" ] && hdiutil detach "$n" -force >/dev/null 2>&1; case $t in /tmp/jarvis-practice.*) rm -rf "$t";; esac; }; trap end EXIT; trap 'exit 1' INT TERM HUP
echo "PRACTICE ONLY. No real drive is touched. It takes about 45 minutes; leave this window open."; echo "Making a pretend drive..."
mkfile -n 30g "$t/pretend.dmg"; n=$(hdiutil attach -nomount -imagekey diskimage-class=CRawDiskImage "$t/pretend.dmg" 2>/dev/null | awk 'NR==1{print $1}'); n=${n#/dev/}; [[ $n =~ ^disk[0-9]+$ ]] || { n=''; echo "STOPPED: the pretend drive didn't appear"; exit 1; }
[ "$(diskutil info -plist "$n" | plutil -extract BusProtocol raw -)" = "Disk Image" ] && diskutil eraseDisk APFS "PRETEND" "$n" >/dev/null || { echo "STOPPED: that isn't the pretend drive"; exit 1; }
start=$(date +%s); JARVIS_PRETEND=$n caffeinate -i "./Put Jarvis OS on the SSD.command"; r=$?
{ echo "Practice, $(date '+%a %d %b %Y %H:%M'), macOS $(sw_vers -productVersion), $(( ($(date +%s) - start) / 60 )) minutes: $([ $r = 0 ] && echo "IT WORKED" || echo "stopped ($r)")"; diskutil list "$n"; [ -f /tmp/jarvis-last.log ] && tail -40 /tmp/jarvis-last.log; } > "Practice result.txt"; rm -f /tmp/jarvis-last.log
echo; [ $r = 0 ] && echo "THE PRACTICE WORKED. Tell Claude: the practice is done." || echo "It stopped. Tell Claude: the practice stopped."
