#!/usr/bin/env bash
# Proves make-disk.sh refuses every wrong drive. Uses a small pretend drive and a pretend lsblk; nothing real can be wiped,
# because the program that wipes is swapped for one that only writes "WIPED" in a file.
set -u; here=$(cd "$(dirname "$0")/.." && pwd); t=$(mktemp -d); truncate -s 8M "$t/d"; L=$(losetup -f --show "$t/d") || exit 2; trap 'losetup -d "$L"; rm -rf "$t"' EXIT; fail=0; n=0
cat > "$t/lsblk" <<'S'
#!/usr/bin/env bash
case "$*" in *SERIAL,LABEL*) echo "(the drive)";; *FSTYPE*) printf '%s\n' "${F-exfat}";; *LABEL*) echo "${N-}";; *MOUNTPOINTS*) echo "${M-}";; *TYPE*) echo "${Y-disk}";; *TRAN*) echo "${T-usb}";; *SERIAL*) [ -e "$DIR/asked" ] && [ "${SWAP-}" ] && echo OTHER || echo "${S-ABC123}";; *SIZE*) echo "${B-1000}";; esac
S
printf '#!/bin/sh\necho WIPED >> "$DIR/wiped"; exit 9\n' > "$t/sfdisk"; printf '#!/bin/sh\nexit ${VM-1}\n' > "$t/systemd-detect-virt"; chmod +x "$t"/{lsblk,sfdisk,systemd-detect-virt}; export DIR=$t
try() { local want=$1 what=$2 ans=$3; shift 3; rm -f "$t/wiped" "$t/asked"; ({ sleep .4; touch "$t/asked"; echo "$ans"; } | env PATH="$t:$PATH" "$@" >"$t/out" 2>&1); n=$((n+1)); local got=refused; [ -e "$t/wiped" ] && got=wiped; [ "$got" = "$want" ] && echo "  ok   $what$( [ $got = refused ] && grep -h STOPPED "$t/out" | sed "s/STOPPED:/ ->/" )" || { echo "  WRONG $what ($got)"; cat "$t/out"; fail=1; }; }
go=(bash "$here/scripts/make-disk.sh" --drive "$L" --serial ABC123 --bytes 1000); y='WIPE ABC123'
try wiped   "the right new USB drive goes ahead" "$y" "${go[@]}"
try wiped   "a completely blank one too" "$y" F= "${go[@]}"
try refused "answering anything but WIPE and the serial" "yes" "${go[@]}"
try refused "a drive inside the computer" "$y" T=nvme "${go[@]}"
try refused "a SATA drive" "$y" T=sata "${go[@]}"
try refused "wrong serial number" "$y" S=ZZZ "${go[@]}"
try refused "wrong size" "$y" B=999 "${go[@]}"
for f in ntfs BitLocker apfs hfsplus ext4 btrfs crypto_LUKS xfs; do try refused "a drive holding $f" "$y" F=$f "${go[@]}"; done
for l in "AI Drive" "Storage" "Time Machine"; do try refused "a drive named $l" "$y" "N=$l" "${go[@]}"; done
try refused "a drive in use" "$y" M=/run/media/x "${go[@]}"
try refused "one section of a drive" "$y" Y=part "${go[@]}"
try refused "drives swapped while the question is on screen" "$y" SWAP=1 "${go[@]}"
try refused "the emulator option on a real computer" "$y" T= "${go[@]}" --emulator-drive
try wiped   "the emulator option inside an emulator" "$y" VM=0 T= "${go[@]}" --emulator-drive
try refused "turning encryption off on a real drive" "$y" "${go[@]}" --no-encryption
try refused "no size given" "$y" bash "$here/scripts/make-disk.sh" --drive "$L" --serial ABC123
[ $fail = 0 ] && echo "All $n drive checks behave."; exit $fail
