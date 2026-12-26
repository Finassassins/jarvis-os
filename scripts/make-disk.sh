#!/usr/bin/env bash
# Puts Jarvis OS onto a drive or a practice disk image. Runs inside the Jarvis OS container.
#   make-disk.sh --image /out/disk.img --size 24G [--no-encryption]     a practice disk (password read from standard input)
#   make-disk.sh --drive /dev/sdX --serial SERIAL                       a real drive: asks, and the user types the password
# The encryption key is made fresh on the drive itself every time. It is never copied from anywhere.
set -euo pipefail
image='' drive='' size=24G serial='' encrypt=1 src=${JARVIS_SOURCE:-}
while [ $# -gt 0 ]; do case $1 in --image) image=$2; shift 2;; --drive) drive=$2; shift 2;; --size) size=$2; shift 2;; --serial) serial=$2; shift 2;; --no-encryption) encrypt=0; shift;; *) echo "unknown: $1"; exit 2;; esac; done
stop() { echo "STOPPED: $*" >&2; exit 1; }
loops=(); cleanup() { set +e; umount -R /target 2>/dev/null; [ $encrypt = 1 ] && cryptsetup close jarvis-new 2>/dev/null; for l in "${loops[@]}"; do losetup -d "$l"; done; }; trap cleanup EXIT

if [ -n "$drive" ]; then
  [ $encrypt = 1 ] || stop "a real drive is always encrypted"
  [ -b "$drive" ] || stop "$drive is not a drive"
  [ "$(lsblk -dno TYPE "$drive")" = disk ] || stop "$drive is not a whole drive"
  real=$(lsblk -dno SERIAL "$drive" | tr -d ' '); [ -n "$serial" ] && [ "$real" = "$serial" ] || stop "the serial number doesn't match (this drive says '$real')"
  lsblk -no MOUNTPOINTS "$drive" | grep -q '[^[:space:]]' && stop "$drive is in use"
  lsblk -no FSTYPE "$drive" | grep -qi bitlocker && stop "$drive has a BitLocker (Windows) drive on it"
  lsblk -o NAME,SIZE,MODEL,SERIAL,LABEL "$drive"; echo
  read -rp "EVERYTHING on this drive will be wiped. Type WIPE $real to go ahead: " a; [ "$a" = "WIPE $real" ] || stop "not confirmed, nothing was changed"
  disk=$drive
else
  [ -n "$image" ] || stop "say --image or --drive"; [ ! -e "$image" ] || stop "$image already exists"
  truncate -s "$size" "$image"; disk=$image
fi
printf '%s\n' 'label: gpt' 'size=600MiB, type=uefi, name=JARVIS-EFI' 'size=2GiB, type=linux, name=JARVIS-BOOT' 'type=linux, name=JARVIS' | sfdisk --quiet --wipe always --wipe-partitions always "$disk"
part() {   # a real drive has its own sections; a disk image gets a loop device for each
  if [ -n "$drive" ]; then udevadm settle 2>/dev/null || true; lsblk -lnpo NAME,PARTN "$disk" | awk -v n="$1" '$2==n{print $1}'
  else local s n; read -r s n < <(sfdisk -J "$disk" | python3 -c "import json,sys; p=json.load(sys.stdin)['partitiontable']['partitions'][$1-1]; print(p['start'],p['size'])"); losetup -f --show -o $((s * 512)) --sizelimit $((n * 512)) "$disk"; fi
}
efi=$(part 1); boot=$(part 2); root=$(part 3); [ -n "$image" ] && loops=("$efi" "$boot" "$root")
kargs=(--karg vconsole.keymap=gb)
if [ $encrypt = 1 ]; then
  if [ -n "$drive" ]; then echo "Choose your encryption password. If it is ever forgotten there is no way back in."; cryptsetup luksFormat --type luks2 --verify-passphrase --batch-mode "$root"; cryptsetup open "$root" jarvis-new
  else IFS= read -r pass; printf %s "$pass" | cryptsetup luksFormat --type luks2 --batch-mode "$root" -; printf %s "$pass" | cryptsetup open "$root" jarvis-new -; fi
  kargs+=(--karg "rd.luks.name=$(cryptsetup luksUUID "$root")=jarvis" --karg rd.luks.options=discard); top=/dev/mapper/jarvis-new
else top=$root; fi
mkfs.vfat -F32 -n JARVIS-EFI "$efi" >/dev/null; mkfs.ext4 -qF -L jarvis-boot "$boot"; mkfs.btrfs -qf -L jarvis "$top"
mkdir -p /target; mount -o compress=zstd:1 "$top" /target; mkdir /target/boot; mount "$boot" /target/boot; mkdir /target/boot/efi; mount "$efi" /target/boot/efi
u() { blkid -s UUID -o value "$1"; }
for k in ${JARVIS_TEST_KARGS:-}; do kargs+=(--karg "$k"); done
BOOTC_SKIP_SELINUX_HOST_CHECK=1 bootc install to-filesystem --generic-image --skip-fetch-check ${src:+--source-imgref "$src"} ${JARVIS_UPDATES_FROM:+--target-imgref "$JARVIS_UPDATES_FROM"} \
  --root-mount-spec "UUID=$(u "$top")" --boot-mount-spec "UUID=$(u "$boot")" --karg rw --karg rootflags=compress=zstd:1 "${kargs[@]}" /target
# The trust key goes on the start-up section, so it can be added from the laptop's blue key screen with Secure Boot left on.
install -Dm644 /etc/pki/akmods/certs/akmods-ublue.der /target/boot/efi/JARVIS-TRUST-KEY.der
find /target/boot/efi -iname 'fb*.efi' | grep -q . && stop "a start-up file that changes the laptop's list got onto the drive"
echo "--- start-up files on the drive"; (cd /target/boot/efi && find . -type f | sort); sync; echo "Done."
