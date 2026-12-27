#!/usr/bin/env bash
# Everything that turns Bazzite into Jarvis OS. Stops at the first thing that goes wrong.
set -euo pipefail
say() { printf '\n== %s\n' "$*"; }

say "ASUS tools, and the first-start screen where the user makes their own log-in"
. /usr/lib/os-release
curl -fsSL "https://copr.fedorainfracloud.org/coprs/lukenukem/asus-linux/repo/fedora-${VERSION_ID}/lukenukem-asus-linux-fedora-${VERSION_ID}.repo" -o /etc/yum.repos.d/asus-linux.repo
grep -q '^gpgcheck=1' /etc/yum.repos.d/asus-linux.repo
dnf5 -y install --setopt=install_weak_deps=False asusctl-6.3.8 gnome-initial-setup   # only the version that was tested
rm -f /etc/yum.repos.d/asus-linux.repo

say "Web browser (Fedora's own Firefox)"
# Its one missing part is a small plug-in for video calls, which clashes with Bazzite's newer copy of the same thing. So Firefox is
# checked against Fedora's signature here, and put in without that one part. Anything else missing stops the build.
dnf5 -y install --setopt=install_weak_deps=False mozilla-filesystem
mkdir -p /tmp/ff; dnf5 -y download --destdir=/tmp/ff --arch=x86_64 firefox firefox-langpacks
for f in /tmp/ff/*.rpm; do rpmkeys --checksig "$f" | grep -q 'digests signatures OK$'; done
missing=$(rpm -i --test /tmp/ff/*.rpm 2>&1 | grep 'is needed by' | grep -v 'mozilla-openh264' || true); [ -z "$missing" ] || { echo "$missing"; exit 1; }
rpm -i --nodeps /tmp/ff/*.rpm

say "Our own files"
cp -a /ctx/files/. /
chmod 0755 /usr/libexec/jarvis-os/*

say "Electron, which draws the home screen (checked against its known fingerprint)"
ELECTRON=45.8.2
curl -fsSL "https://github.com/electron/electron/releases/download/v${ELECTRON}/electron-v${ELECTRON}-linux-x64.zip" -o /tmp/electron.zip
echo "$(cat /ctx/build/electron.sha256)  /tmp/electron.zip" | sha256sum -c -
mkdir -p /usr/lib/jarvis-os/electron /usr/lib/jarvis-os/home
python3 -c 'import zipfile,sys; zipfile.ZipFile("/tmp/electron.zip").extractall("/usr/lib/jarvis-os/electron")'
chmod 0755 /usr/lib/jarvis-os/electron/{electron,chrome_crashpad_handler}
rm -f /usr/lib/jarvis-os/electron/chrome-sandbox   # the kernel's own sandbox is used instead, so nothing needs root
cp -a /ctx/home-app/. /usr/lib/jarvis-os/home/
cp -a /ctx/link /usr/lib/jarvis-os/link
rm -rf /usr/lib/jarvis-os/home/test
find /usr/lib/jarvis-os -type d -exec chmod 0755 {} +
find /usr/lib/jarvis-os/home /usr/lib/jarvis-os/link -type f -exec chmod 0644 {} +

say "Guard: never mount or write to the laptop's own drive"
systemctl disable ublue-os-media-automount.service
systemctl mask ublue-os-media-automount.service
rm -f /usr/share/ublue-os/just/86-bazzite-windows.just /usr/bin/boot-windows
sed -i '/86-bazzite-windows/d' /usr/share/ublue-os/justfile 2>/dev/null || true

say "Guard: never change the laptop's firmware or its start-up list"
systemctl mask fwupd.service fwupd-refresh.service fwupd-refresh.timer systemd-boot-update.service bootloader-update.service
# On first start, shim's "fallback" program would add an entry to the laptop's own start-up list. Without it,
# shim simply starts the file beside it, so GRUB and the key manager are put there instead.
for shim in /usr/lib/efi/shim/*/EFI; do
  rm -f "$shim"/BOOT/fb*.efi "$shim"/fedora/BOOT*.CSV
  cp "$shim/fedora/mmx64.efi" "$shim/BOOT/mmx64.efi"
done
for grub in /usr/lib/efi/grub2/*/EFI; do mkdir -p "$grub/BOOT"; cp "$grub/fedora/grubx64.efi" "$grub/BOOT/grubx64.efi"; done

say "Services we want, and ones we don't"
systemctl enable asusd.service 2>/dev/null || true   # started by the ASUS hardware itself on most versions
systemctl enable jarvis-guard-firmware.service jarvis-laptop-settings.service
systemctl mask vboxservice.service vmtoolsd.service vgauthd.service sshd.service sshd.socket
systemctl disable ModemManager.service || true

say "Updates: refuse any copy of this project that hasn't been checked"
P=/etc/containers/policy.json
mkdir -p /usr/share/jarvis-os
cp "$P" /usr/share/jarvis-os/policy-after-checking.json
jq '.transports.docker["ghcr.io/finassassins"] = [{"type":"reject"}]' "$P" > /tmp/policy.json
install -m 0644 /tmp/policy.json "$P"
systemctl mask uupd.service uupd-manual.service uupd.timer bootc-fetch-apply-updates.timer rpm-ostreed-automatic.timer   # Bazzite's own updaters

say "Firewall: nothing gets in unless we ask for it"
sed -i 's/^DefaultZone=.*/DefaultZone=jarvis/' /etc/firewalld/firewalld.conf

say "First start: only WiFi, name and password (language, keyboard and time are already UK)"
printf '[pages]\nskip=language;keyboard;timezone;privacy;goa;software;parental-controls;welcome\n' > /usr/share/gnome-initial-setup/vendor.conf

say "Look and name"
rm -f /etc/xdg/autostart/bazzite-announcement.desktop /etc/skel/.config/autostart/{bazzite-portal,steam}.desktop
echo 'LANG=en_GB.UTF-8' > /etc/locale.conf
ln -sf ../usr/share/zoneinfo/Europe/London /etc/localtime
for f in /etc/xdg/mimeapps.list /usr/share/applications/mimeapps.list; do   # Firefox opens web pages
  [ -f "$f" ] || printf '[Default Applications]\n' > "$f"
  for t in x-scheme-handler/http x-scheme-handler/https text/html application/xhtml+xml; do sed -i "\#^$t=#d" "$f"; sed -i "/^\[Default Applications\]/a $t=org.mozilla.firefox.desktop" "$f"; done
done
glib-compile-schemas --strict /usr/share/glib-2.0/schemas
dconf update
printf 'JARVIS_OS_VERSION="%s"\n' "${JARVIS_VERSION}" > /usr/lib/jarvis-os/version
sed -i -e 's/^PRETTY_NAME=.*/PRETTY_NAME="Jarvis OS (built on Bazzite)"/' -e 's/^NAME=.*/NAME="Jarvis OS"/' -e 's/^DEFAULT_HOSTNAME=.*/DEFAULT_HOSTNAME="jarvis-os"/' /usr/lib/os-release

say "Our logo on the password screen (it lives in the start-up image, so that is rebuilt)"
kver=$(ls /usr/lib/modules); [ "$(wc -w <<<"$kver")" = 1 ]
mkdir -p /var/roothome   # /root points here, and the tool complains without it
DRACUT_NO_XATTR=1 dracut --force --no-hostonly --reproducible --kver "$kver" "/usr/lib/modules/$kver/initramfs.img" >/tmp/dracut.log 2>&1 || { cat /tmp/dracut.log; exit 1; }
if grep -E "ERROR|FAILED" /tmp/dracut.log; then exit 1; fi
rmdir /var/roothome 2>/dev/null || true
chmod 0600 "/usr/lib/modules/$kver/initramfs.img"

dnf5 clean all >/dev/null
rm -rf /var/cache/* /var/log/* /var/lib/dnf /run/dnf 2>/dev/null || true
