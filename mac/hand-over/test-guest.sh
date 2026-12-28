#!/bin/busybox sh
# The whole of the small Linux used by the test. It looks at the one drive it was given, writes all over it, and says what it wrote.
/bin/busybox mkdir -p /proc /sys /dev /tmp; /bin/busybox --install -s /bin; export PATH=/bin
mount -t proc p /proc; mount -t sysfs s /sys; mount -t devtmpfs d /dev 2>/dev/null; exec </dev/hvc0 >/dev/hvc0 2>&1
n=0; for b in /sys/block/vd* /sys/block/sd* /sys/block/nvme*; do [ -e "$b" ] && n=$((n+1)); done
echo; echo "GUEST drives=$n"; d=vda; [ -b /dev/$d ] || { echo "GUEST no drive"; poweroff -f; }
echo "GUEST serial=$(cat /sys/block/$d/serial)"; echo "GUEST bytes=$(($(cat /sys/block/$d/size) * 512))"
echo "GUEST found=$(dd if=/dev/$d bs=512 count=1 2>/dev/null | head -c 24)"
m=$(($(cat /sys/block/$d/size) / 2048)); dd if=/dev/urandom of=/dev/$d bs=1M count=$m conv=fsync 2>/dev/null && echo "GUEST wrote=${m}MB"
echo 3 > /proc/sys/vm/drop_caches; echo "GUEST sum=$(sha256sum < /dev/$d | cut -c1-64)"; sync; sleep 1; poweroff -f
