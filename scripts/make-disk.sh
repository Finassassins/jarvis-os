#!/usr/bin/env bash
# Puts Jarvis OS onto a drive or a practice disk image. Runs inside the Jarvis OS container.
#   make-disk.sh --image /out/disk.img --size 24G [--no-encryption]     a practice disk (password read from standard input)
#   make-disk.sh --drive /dev/sdX --serial SERIAL --bytes SIZE          a real USB drive: asks, and the user types the password
#        --used-drive UUID  the one used Mac drive its owner was shown (name and size) and said yes to; UUID is its Mac section's own
#        --again            the drive already has this installer's own four sections on it, because it was stopped halfway
#        --emulator-drive   the same, for a USB drive that an emulator is showing as a virtual one (only works inside an emulator)
# From a Mac: mac/installer runs this with JARVIS_SOURCE=docker://..., so Jarvis OS is fetched straight onto the drive (see from-a-mac.yml).
# The container needs --privileged --pid=host --ipc=host and the host's /dev and /run/udev, or opening the encrypted drive waits forever.
# The encryption key is made fresh on the drive itself every time. It is never copied from anywhere.
set -euo pipefail
. "$(dirname "$0")/ask.sh"
image='' drive='' size=24G serial='' bytes='' used='' again=0 virtual=0 encrypt=1 src=${JARVIS_SOURCE:-}
while [ $# -gt 0 ]; do case $1 in --image) image=$2; shift 2;; --drive) drive=$2; shift 2;; --size) size=$2; shift 2;; --serial) serial=$2; shift 2;; --bytes) bytes=$2; shift 2;; --used-drive) used=${2:?}; shift 2;; --again) again=1; shift;; --emulator-drive) virtual=1; shift;; --no-encryption) encrypt=0; shift;; *) echo "unknown: $1"; exit 2;; esac; done
stop() { echo "STOPPED: $*" >&2; exit 1; }
trap 'echo "STOPPED at line $LINENO: $BASH_COMMAND" >&2' ERR
loops=(); ticker=''; cleanup() { set +e; [ -n "$ticker" ] && kill "$ticker" 2>/dev/null; umount -R /target 2>/dev/null; [ $encrypt = 1 ] && cryptsetup close jarvis-new 2>/dev/null; for l in "${loops[@]}"; do losetup -d "$l"; done; }; trap cleanup EXIT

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
  python3 -c 'import os,sys; os.close(os.open(sys.argv[1], os.O_RDWR | os.O_EXCL))' "$drive" 2>/dev/null || stop "$drive is in use"
  if [ -n "$used" ]; then
    [[ $used =~ ^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$ ]] || stop "that isn't a section's UUID"
    python3 "$(dirname "$0")/look-at-drive.py" "$drive" --agreed "$used" || stop "$drive isn't the used drive that was agreed"; say_so="WIPE $real AND ITS FILES"
  elif [ $again = 1 ]; then python3 "$(dirname "$0")/look-at-drive.py" "$drive" --ours || stop "$drive isn't one this installer was stopped on"; say_so="WIPE $real AND ITS FILES"
  else python3 "$(dirname "$0")/look-at-drive.py" "$drive" || stop "$drive doesn't look like a new drive"; say_so="WIPE $real"; fi
  lsblk -lno MOUNTPOINTS "$drive" | grep -q '[^[:space:]]' && stop "$drive is in use"
  before=$(identity)
  lsblk -o NAME,SIZE,MODEL,SERIAL,LABEL "$drive"; echo
  ask_words "$say_so" "EVERYTHING on this drive will be wiped. Type $say_so to go ahead: " || stop "not confirmed, nothing was changed"
  ask_password || stop "no password was chosen, nothing was changed"   # every question comes before the wipe, so nothing can go wrong halfway
  [ "$(identity)" = "$before" ] || stop "the drives changed while you were answering, nothing was changed"
  disk=$drive
else
  [ -n "$image" ] || stop "say --image or --drive"; [ ! -e "$image" ] || stop "$image already exists"
  truncate -s "$size" "$image"; disk=$(losetup -fP --show "$image"); loops=("$disk")
fi
printf '%s\n' 'label: gpt' 'size=1MiB, type=21686148-6449-6E6F-744E-656564454649, name=JARVIS-OLD-PC' 'size=600MiB, type=uefi, name=JARVIS-EFI' 'size=2GiB, type=linux, name=JARVIS-BOOT' 'type=linux, name=JARVIS' | sfdisk --quiet --wipe always --wipe-partitions always "$disk"
part() { local f; udevadm settle 2>/dev/null || true; for f in "/sys/block/${disk##*/}"/*/partition; do if [ "$(cat "$f" 2>/dev/null)" = "$1" ]; then f=${f%/partition}; echo "/dev/${f##*/}"; fi; done; }
efi=$(part 2); boot=$(part 3); root=$(part 4)   # section 1 is 1MB that only very old computers use
for x in "$efi" "$boot" "$root"; do
  [ -b "$x" ] || stop "the new sections didn't appear on the drive"
  [ -d "/sys/block/${disk##*/}/${x##*/}" ] || stop "$x is not part of $disk"
done

kargs=(--karg vconsole.keymap=gb)
# How hard the password is to guess is set here, not measured: on a Mac this runs in slow motion, and measuring would pick a weak setting.
slow=(--pbkdf argon2id --pbkdf-memory 1048576 --pbkdf-parallel 4 --pbkdf-force-iterations 5)
if [ $encrypt = 1 ]; then
  [ -n "$drive" ] || { IFS= read -r pass || [ -n "$pass" ]; proof=$pass; }
  printf %s "$pass" | cryptsetup luksFormat --type luks2 "${slow[@]}" --batch-mode "$root" -
  printf %s "$proof" | cryptsetup open "$root" jarvis-new - || stop "the drive didn't open with your password"
  pass='' proof=''
  kargs+=(--karg "rd.luks.name=$(cryptsetup luksUUID "$root")=jarvis" --karg rd.luks.options=discard); top=/dev/mapper/jarvis-new
else top=$root; fi
echo '--- drive opened, formatting'
mkfs.vfat -F32 -n JARVIS-EFI "$efi" >/dev/null; mkfs.ext4 -qF -L jarvis-boot "$boot"; mkfs.btrfs -qf -L jarvis "$top"
mkdir -p /target; mount -o compress=zstd:1 "$top" /target; mkdir /target/boot; mount "$boot" /target/boot; mkdir /target/boot/efi; mount "$efi" /target/boot/efi
u() { blkid -s UUID -o value "$1"; }
for k in ${JARVIS_TEST_KARGS:-}; do kargs+=(--karg "$k"); done
echo '--- copying Jarvis OS'
written() { df -k --output=used /target | awk 'NR==2{printf "%.1f", $1/1e6}'; }
( began=$SECONDS; while sleep 30; do echo "    still going: $(written) GB written, $(((SECONDS - began) / 60)) minutes in"; done ) & ticker=$!
BOOTC_SKIP_SELINUX_HOST_CHECK=1 bootc install to-filesystem --generic-image --skip-fetch-check ${src:+--source-imgref "$src"} ${JARVIS_UPDATES_FROM:+--target-imgref "$JARVIS_UPDATES_FROM"} \
  --root-mount-spec "UUID=$(u "$top")" --boot-mount-spec "UUID=$(u "$boot")" --karg rw --karg rootflags=compress=zstd:1 "${kargs[@]}" /target
kill "$ticker" 2>/dev/null || true; echo "    all copied: $(written) GB"
# The trust key goes on the start-up section, so it can be added from the laptop's blue key screen with Secure Boot left on.
key=$(find /target/ostree/deploy/*/deploy/*.0/etc/pki/akmods/certs -name akmods-ublue.der | head -1); [ -s "$key" ] || stop "the trust key isn't in the system that was installed"
install -Dm644 "$key" /target/boot/efi/JARVIS-TRUST-KEY.der
grep -q trust-key /target/boot/grub2/grub.cfg || stop "the start-up menu is missing the trust key choice"
find /target/boot/efi -iname 'fb*.efi' | grep -q . && stop "a start-up file that changes the laptop's list got onto the drive"
echo "--- start-up files on the drive"; (cd /target/boot/efi && find . -type f | sort); sync; echo "Done."
