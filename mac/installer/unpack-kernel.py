#!/usr/bin/env python3
"""A Mac starts only a plain, unpacked Linux kernel. Ubuntu packs the Apple-chip one inside a small start-up program, sometimes one in another.
usage: unpack-kernel.py IN OUT"""
import gzip, struct, subprocess, sys
def unpack(b, deep=0):
    if b[56:60] == b'ARM\x64' or b[514:518] == b'HdrS' or deep > 4: return b
    if b[:2] == b'\x1f\x8b': return unpack(gzip.decompress(b), deep + 1)
    if b[:4] == b'\x28\xb5\x2f\xfd': return unpack(subprocess.run(['zstd', '-dcq'], input=b, capture_output=True).stdout, deep + 1)
    if b[:2] == b'MZ' and b[4:8] == b'zimg': at, size = struct.unpack_from('<II', b, 8); return unpack(b[at:at + size], deep + 1)
    if b[:2] == b'MZ':   # a start-up program with the kernel in its ".linux" part
        pe = struct.unpack_from('<I', b, 60)[0]; n, o = struct.unpack_from('<H', b, pe + 6)[0], struct.unpack_from('<H', b, pe + 20)[0]
        for i in range(n):
            s = pe + 24 + o + 40 * i; size, _, _, at = struct.unpack_from('<IIII', b, s + 8)
            if b[s:s + 8] == b'.linux\0\0': return unpack(b[at:at + size], deep + 1)
    return b
k = unpack(open(sys.argv[1], 'rb').read())
if not (k[56:60] == b'ARM\x64' or k[514:518] == b'HdrS'): sys.exit('that is not a kernel a Mac can start')
open(sys.argv[2], 'wb').write(k)
