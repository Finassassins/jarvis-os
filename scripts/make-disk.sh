#!/usr/bin/env bash
# Puts Jarvis OS onto a drive or a practice disk image. Runs inside the Jarvis OS container.
#   make-disk.sh --image /out/disk.img --size 24G [--no-encryption]     a practice disk (password read from standard input)
#   make-disk.sh --drive /dev/sdX --serial SERIAL --bytes SIZE          a real USB drive: asks, and the user types the password
#        --emulator-drive   the same, for a USB drive that an emulator is showing as a virtual one (only works inside an emulator)
# The container needs --privileged --pid=host --ipc=host and the host's /dev and /run/udev, or opening the encrypted drive waits forever.
# The encryption key is made fresh on the drive itself every time. It is never copied from anywhere.
set -euo pipefail
image='' drive='' size=24G serial='' bytes='' virtual=0 encrypt=1 src=${JARVIS_SOURCE:-}
while [ $# -gt 0 ]; do case $1 in --image) image=$2; shift 2;; --drive) drive=$2; shift 2;; --size) size=$2; shift 2;; --serial) serial=$2; shift 2;; --bytes) bytes=$2; shift 2;; --emulator-drive) virtual=1; shift;; --no-encryption) encrypt=0; shift;; *) echo "unknown: $1"; exit 2;; esac; done
stop() { echo "STOPPED: $*" >&2; exit 1; }
trap 'echo "STOPPED at line $LINENO: $BASH_COMMAND" >&2' ERR
loops=(); cleanup() { set +e; umount -R /target 2>/dev/null; [ $encrypt = 1 ] && cryptsetup close jarvis-new 2>/dev/null; for l in "${loops[@]}"; do losetup -d "$l"; done; }; trap cleanup EXIT

if [ -n "$drive" ]; then
  [ $encrypt = 1 ] || stop "a real drive is always encrypted"
  [ -b "$drive" ] || stop "$drive is not a drive"
  drive=$(readlink -f "$drive"); short=${drive##*/}
  about() { lsblk -bdno "$1" "$drive" | tr -d ' '; }
  # What makes this exact drive this exact drive. The last part changes every time any drive is plugged in.
  identity() { echo "$(about SERIAL)|$(about SIZE)|$(cat "/sys/class/block/$short/diskseq" 2>/dev/null)"; }
  [ "$(about TYPE)" = disk ] || stop "$drive is not a whole drive"
  if [ $virtual = 1 ]; then systemd-detect-virt -q --vm || stop "--emulator-drive only works inside an emulator"
  else case $short in nvme*) stop "$drive is inside the computer, not on USB";; esac; [ "$(about TRAN)" = usb ] || stop "$drive is not a USB drive"; fi
  real=$(about SERIAL); size_now=$(about SIZE)
  [ -n "$serial" ] && [ "$real" = "$serial" ] || stop "the serial number doesn't match (this drive says '$real')"
  [ -n "$bytes" ] && [ "$size_now" = "$bytes" ] || stop "the size doesn't match (this drive has $size_now bytes)"
  # Only a blank drive, or one formatted the way new ones are sold, is allowed. Anything else might be holding something.
  while IFS= read -r fs; do case $fs in ''|exfat|vfat) ;; *) stop "$drive already holds a '$fs' section, so it isn't a new drive";; esac; done < <(lsblk -lno FSTYPE "$drive")
  lsblk -lno LABEL "$drive" | grep -qiE 'AI Drive|Storage|Time Machine|Nomad' && stop "$drive has the name of one of the drives that must never be used"
  lsblk -lno MOUNTPOINTS "$drive" | grep -q '[^[:space:]]' && stop "$drive is in use"
  python3 -c 'import os,sys; os.close(os.open(sys.argv[1], os.O_RDWR | os.O_EXCL))' "$drive" 2>/dev/null || stop "$drive is in use"
  before=$(identity)
  lsblk -o NAME,SIZE,MODEL,SERIAL,LABEL "$drive"; echo
  read -rp "EVERYTHING on this drive will be wiped. Type WIPE $real to go ahead: " a; [ "$a" = "WIPE $real" ] || stop "not confirmed, nothing was changed"
  [ "$(identity)" = "$before" ] || stop "the drives changed while you were answering, nothing was changed"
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
if [ -n "$drive" ]; then partx -u "$disk" 2>/dev/null || true; sleep 2; fi
efi=$(part 1); boot=$(part 2); root=$(part 3)
for x in "$efi" "$boot" "$root"; do
  [ -b "$x" ] || stop "the new sections didn't appear on the drive"
  [ -z "$drive" ] || [ "$(lsblk -dno PKNAME "$x")" = "$short" ] || stop "$x is not part of $drive"
done
[ -n "$image" ] && loops=("$efi" "$boot" "$root")
kargs=(--karg vconsole.keymap=gb)
if [ $encrypt = 1 ]; then
  if [ -n "$drive" ]; then echo "Choose your encryption password. If it is ever forgotten there is no way back in."; cryptsetup luksFormat --type luks2 --verify-passphrase --batch-mode "$root"; cryptsetup open "$root" jarvis-new
  else IFS= read -r pass || [ -n "$pass" ]; printf %s "$pass" | cryptsetup luksFormat --type luks2 --batch-mode "$root" -; printf %s "$pass" | cryptsetup open "$root" jarvis-new -; fi
  kargs+=(--karg "rd.luks.name=$(cryptsetup luksUUID "$root")=jarvis" --karg rd.luks.options=discard); top=/dev/mapper/jarvis-new
else top=$root; fi
echo '--- drive opened, formatting'
mkfs.vfat -F32 -n JARVIS-EFI "$efi" >/dev/null; mkfs.ext4 -qF -L jarvis-boot "$boot"; mkfs.btrfs -qf -L jarvis "$top"
mkdir -p /target; mount -o compress=zstd:1 "$top" /target; mkdir /target/boot; mount "$boot" /target/boot; mkdir /target/boot/efi; mount "$efi" /target/boot/efi
u() { blkid -s UUID -o value "$1"; }
for k in ${JARVIS_TEST_KARGS:-}; do kargs+=(--karg "$k"); done
echo '--- copying Jarvis OS'
BOOTC_SKIP_SELINUX_HOST_CHECK=1 bootc install to-filesystem --generic-image --skip-fetch-check ${src:+--source-imgref "$src"} ${JARVIS_UPDATES_FROM:+--target-imgref "$JARVIS_UPDATES_FROM"} \
  --root-mount-spec "UUID=$(u "$top")" --boot-mount-spec "UUID=$(u "$boot")" --karg rw --karg rootflags=compress=zstd:1 "${kargs[@]}" /target
# The trust key goes on the start-up section, so it can be added from the laptop's blue key screen with Secure Boot left on.
install -Dm644 /etc/pki/akmods/certs/akmods-ublue.der /target/boot/efi/JARVIS-TRUST-KEY.der
find /target/boot/efi -iname 'fb*.efi' | grep -q . && stop "a start-up file that changes the laptop's list got onto the drive"
echo "--- start-up files on the drive"; (cd /target/boot/efi && find . -type f | sort); sync; echo "Done."
