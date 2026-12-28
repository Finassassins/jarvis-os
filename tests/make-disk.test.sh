#!/usr/bin/env bash
# Proves make-disk.sh refuses every wrong drive. The drives are small disk images that are really formatted and really read.
# Only two things are pretend: what kind of plug the drive has (a disk image has none), and the program that wipes, which here
# just writes "WIPED" in a file. Run as root, inside the Jarvis OS container: make-disk.test.sh [must-mount]
set -u; here=$(cd "$(dirname "$0")/.." && pwd); t=$(mktemp -d); L=''; fail=0; n=0; must=${1:-}; realsf=$(command -v sfdisk)
trap '[ -n "$L" ] && losetup -d "$L"; rm -rf "$t"' EXIT
cat > "$t/lsblk" <<'S'
#!/usr/bin/env bash
case "$*" in *SERIAL,LABEL*) echo "(the drive)";; *MOUNTPOINTS*) echo "${M-}";; *TYPE*) echo "${Y-disk}";; *TRAN*) echo "${T-usb}";; *SERIAL*) [ -e "$DIR/asked" ] && [ "${SWAP-}" ] && echo OTHER || echo "${S-ABC123}";; *SIZE*) echo "${B-1000}";; *) echo "unexpected: $*" >&2; exit 3;; esac
S
printf '#!/bin/sh\necho WIPED >> "$DIR/wiped"; exit 9\n' > "$t/sfdisk"; printf '#!/bin/sh\nexit ${VM-1}\n' > "$t/systemd-detect-virt"; chmod +x "$t"/{lsblk,sfdisk,systemd-detect-virt}; export DIR=$t
drive() {   # a fresh drive: drive SIZE [sections as sfdisk lines]
  [ -n "$L" ] && losetup -d "$L"; rm -f "$t/d"; truncate -s "$1" "$t/d"; shift; [ $# -gt 0 ] && printf '%s\n' 'label: gpt' "$@" | "$realsf" -q "$t/d"; L=$(losetup -fP --show "$t/d"); [ $# -gt 0 ] && partx -u "$L" 2>/dev/null; sleep .3; go=(bash "$here/scripts/make-disk.sh" --drive "$L" --serial ABC123 --bytes 1000); }
try() { local must_say=${SAY-} want=$1 what=$2 ans=$3 got=refused why; shift 3; rm -f "$t/wiped" "$t/asked"; ({ sleep 1.2; touch "$t/asked"; printf "%s\n" "$ans" "a good password" "a good password" "a good password"; } | env PATH="$t:$PATH" "$@" >"$t/out" 2>&1); n=$((n+1)); [ -e "$t/wiped" ] && got=wiped; why=$(grep -hE '^(NOT NEW|STOPPED:)' "$t/out" | head -1); if [ "$got" = "$want" ] && [[ "$why" == *"$must_say"* ]]; then echo "  ok   $what${why:+ -> $why}"; else echo "  WRONG $what ($got)"; cat "$t/out"; fail=1; fi; }
y='WIPE ABC123'
drive 64M;                     try wiped   "a completely blank new USB drive goes ahead" "$y" "${go[@]}"
try refused "answering anything but WIPE and the serial" yes "${go[@]}"
try refused "a drive inside the computer" "$y" T=nvme "${go[@]}"; try refused "a SATA drive" "$y" T=sata "${go[@]}"; try refused "a drive whose plug can't be told" "$y" T= "${go[@]}"
try refused "wrong serial number" "$y" S=ZZZ "${go[@]}"; try refused "wrong size" "$y" B=999 "${go[@]}"; try refused "no size given" "$y" bash "$here/scripts/make-disk.sh" --drive "$L" --serial ABC123
try refused "one section of a drive" "$y" Y=part "${go[@]}"; try refused "swapped while the question is on screen" "$y" SWAP=1 "${go[@]}"
try refused "the emulator option on a real computer" "$y" T= "${go[@]}" --emulator-drive; try wiped "the emulator option inside an emulator" "$y" VM=0 T= "${go[@]}" --emulator-drive
try refused "turning encryption off on a real drive" "$y" "${go[@]}" --no-encryption
drive 64M; mkfs.ext4 -qF -L "AI Drive" "$L"; SAY='holds ext4' try refused "ext4 named AI Drive, no sections" "$y" "${go[@]}"
mkdir "$t/m"; mount "$L" "$t/m" && { SAY='is in use' try refused "a drive in use" "$y" "${go[@]}"; umount "$t/m"; }
drive 64M; dd if=/dev/urandom of="$L" bs=1M status=none 2>/dev/null; SAY='not recognised' try refused "unrecognisable data (could be encrypted)" "$y" "${go[@]}"
drive 64M; printf x | dd of="$L" bs=1 seek=$((32<<20)) conv=notrunc status=none; dd if=/dev/urandom of="$L" bs=1M seek=20 count=20 conv=notrunc status=none; SAY='not recognised' try refused "blank at the start, data in the middle" "$y" "${go[@]}"
one='type=linux'
drive 400M "$one"; mkfs.ext4 -qF "${L}p1"; SAY='ext4 section' try refused "an ext4 section" "$y" "${go[@]}"
drive 400M "$one"; mkfs.btrfs -qf "${L}p1"; SAY='btrfs section' try refused "a btrfs section" "$y" "${go[@]}"
drive 400M "$one"; printf p | cryptsetup luksFormat -q --pbkdf pbkdf2 --pbkdf-force-iterations 1000 "${L}p1" -; SAY='crypto_LUKS section' try refused "a Linux-encrypted section" "$y" "${go[@]}"
drive 400M "$one"; dd if=/dev/urandom of="${L}p1" bs=1M count=50 status=none; SAY='not recognised' try refused "a section nothing recognises" "$y" "${go[@]}"
drive 400M 'size=100MiB, type=linux' "$one"; mkfs.ext4 -qF "${L}p2"; SAY='ext4 section' try refused "first section empty, second one full" "$y" "${go[@]}"
drive 400M "$one, name=\"Time Machine\""; SAY='named "Time Machine"' try refused "an empty section named Time Machine" "$y" "${go[@]}"
drive 400M "$one, name=\"LIBRARY\""; SAY='named "LIBRARY"' try refused "an empty section named LIBRARY (part of the 5TB drive)" "$y" "${go[@]}"
drive 200M 'size=50MiB, type=linux'; dd if=/dev/urandom of="$L" bs=1M seek=60 count=100 conv=notrunc status=none; SAY='outside its sections' try refused "data after the last section" "$y" "${go[@]}"
drive 200M 'size=50MiB, type=linux'; printf x | dd of="$L" bs=1 seek=150000003 conv=notrunc status=none; SAY='outside its sections' try refused "a single stray byte outside the sections" "$y" "${go[@]}"
drive 3G 'size=50MiB, type=linux'; printf x | dd of="$L" bs=1 seek=2000000003 conv=notrunc status=none; SAY='outside its sections' try refused "a single stray byte in a very big gap" "$y" "${go[@]}"
drive 200M 'size=50MiB, type=linux'; try wiped "one small empty section and nothing else goes ahead" "$y" "${go[@]}"
if command -v mkfs.ntfs >/dev/null; then drive 400M "$one"; mkfs.ntfs -qQF "${L}p1" >/dev/null; SAY='ntfs section' try refused "a Windows (NTFS) section" "$y" "${go[@]}"; else echo "  skip NTFS (no tool to make one)"; [ -z "$must" ] || fail=1; fi
drive 400M "$one"; printf '\353\130\220-FVE-FS-' | dd of="${L}p1" conv=notrunc status=none; SAY='not recognised' try refused "a BitLocker section" "$y" "${go[@]}"
drive 400M "$one"; mkfs.vfat -F32 -n NEW "${L}p1" >/dev/null
if mount -t vfat "${L}p1" "$t/m" 2>/dev/null; then
  mkdir "$t/m/Maker"; echo hi > "$t/m/Maker/guide.pdf"; umount "$t/m"; try wiped "a new FAT drive with the maker's files goes ahead" "$y" "${go[@]}"
  mount -t vfat "${L}p1" "$t/m"; for i in $(seq 300); do echo x > "$t/m/photo$i.jpg"; done; umount "$t/m"; SAY='has 301 files' try refused "a FAT drive with 300 photos" "$y" "${go[@]}"
  drive 400M "$one"; mkfs.exfat -L Storage "${L}p1" >/dev/null 2>&1; SAY='named "Storage"' try refused "an exFAT drive named Storage" "$y" "${go[@]}"
  drive 400M "$one"; mkfs.exfat -L Samsung "${L}p1" >/dev/null 2>&1; try wiped "a new empty exFAT drive goes ahead" "$y" "${go[@]}"
  drive 400M "$one"; mkfs.vfat -F32 "${L}p1" 102400 >/dev/null; printf x | dd of="${L}p1" bs=1 seek=300000001 conv=notrunc status=none; SAY='after the end of its vfat' try refused "a FAT format smaller than its section, with a byte hidden after it" "$y" "${go[@]}"
  drive 400M; mkfs.exfat "$L" >/dev/null 2>&1; truncate -s 500M "$t/d"; losetup -c "$L"; SAY='' try wiped "an empty exFAT drive with blank space after it goes ahead" "$y" "${go[@]}"
  printf x | dd of="$L" bs=1 seek=450000001 conv=notrunc status=none; SAY='after the end of its exfat' try refused "an exFAT drive with a byte hidden after it" "$y" "${go[@]}"
else try refused "a FAT drive that can't be opened to check" "$y" "${go[@]}"; echo "  skip the FAT and exFAT file checks (this computer can't open them)"; [ -z "$must" ] || fail=1; fi
# The one used Mac drive that has been agreed. The Mac section is a real one as far as the tools can tell.
U=11111111-2222-3333-4444-555555555555; mac() { python3 "$here/tests/pretend-apfs.py" "$1"; }
g=("${go[@]}"); used() { g=("${go[@]}" --used-drive "$U"); }; yy='WIPE ABC123 AND ITS FILES'; big="type=linux, uuid=$U"
drive 400M 'size=20MiB, type=uefi' "$big"; mac "${L}p2"; used; try wiped "the agreed used Mac drive goes ahead" "$yy" "${g[@]}"
SAY='not confirmed' try refused "the agreed drive, but typing only the ordinary words" "$y" "${g[@]}"
SAY='apfs section' try refused "the same drive without having been agreed" "$y" "${go[@]}"
SAY='does not hold the section' try refused "a different section's UUID" "$yy" "${go[@]}" --used-drive 99999999-2222-3333-4444-555555555555
SAY="isn't a section's UUID" try refused "something that isn't a UUID" "$yy" "${go[@]}" --used-drive yes; SAY="serial number doesn't match" try refused "the agreed drive with the wrong serial" "$yy" S=ZZZ "${g[@]}"
try refused "the agreed drive, but inside the computer" "$yy" T=nvme "${g[@]}"; SAY='drives changed' try refused "the agreed drive, swapped while the question is on screen" "$yy" SWAP=1 "${g[@]}"
drive 400M "size=300MiB, $big, name=\"AI Drive\"" "$one, name=\"LIBRARY\""; mac "${L}p1"; used; SAY='named "LIBRARY"' try refused "agreed, but it also holds LIBRARY" "$yy" "${g[@]}"
drive 400M "$big, name=\"Time Machine\""; mac "${L}p1"; used; SAY='named "Time Machine"' try refused "agreed, but it is named Time Machine" "$yy" "${g[@]}"
drive 400M "size=200MiB, $big" "$one"; mac "${L}p1"; used; SAY='does not fill the drive' try refused "agreed, but something else is on it too" "$yy" "${g[@]}"
drive 400M "start=40960, $big"; mac "${L}p1"; printf x | dd of="$L" bs=1 seek=9000000 conv=notrunc status=none; used; SAY='outside its sections' try refused "agreed, but there is data outside its section" "$yy" "${g[@]}"
drive 400M 'size=20MiB, type=linux' "$big"; mac "${L}p2"; printf x | dd of="${L}p1" bs=1 seek=9000000 conv=notrunc status=none; used; SAY='not part of what was agreed' try refused "agreed, but its small section has something in it" "$yy" "${g[@]}"
drive 400M "$big"; mkfs.ext4 -qF "${L}p1"; used; SAY='not a Mac one' try refused "agreed, but it isn't a Mac section" "$yy" "${g[@]}"
drive 5T "$big"; mac "${L}p1"; used; SAY='bigger than the drive' try refused "agreed, but it is a 5 TB drive" "$yy" "${g[@]}"
drive 400M "$big, name=\"AI Drive\""; mac "${L}p1"; used; try wiped "the agreed drive when its section is named AI Drive" "$yy" "${g[@]}"
# Stopped halfway and started again.
four() { drive 3G 'size=1MiB, type=21686148-6449-6E6F-744E-656564454649, name=JARVIS-OLD-PC' 'size=600MiB, type=uefi, name=JARVIS-EFI' 'size=2GiB, type=linux, name=JARVIS-BOOT' "type=linux, name=\"${1:-JARVIS}\""; }
four; try wiped "stopped halfway, started again" "$yy" "${go[@]}" --again; SAY='not confirmed' try refused "started again, but only the ordinary words" "$y" "${go[@]}" --again
four Storage; SAY='not the ones this installer makes' try refused "started again on a drive with another section name" "$yy" "${go[@]}" --again
four; mkfs.btrfs -qf "${L}p4"; SAY='holds a btrfs' try refused "started again, but somebody's files are in one section" "$yy" "${go[@]}" --again
drive 400M "$big"; mac "${L}p1"; SAY='not the ones' try refused "started again on a Mac drive" "$yy" "${go[@]}" --again
[ $fail = 0 ] && echo "All $n drive checks behave."; exit $fail
