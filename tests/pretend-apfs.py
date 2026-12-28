"""Writes the start of a real-looking Mac (APFS) section, with Apple's own checksum. usage: pretend-apfs.py /dev/loopXpN"""
import struct, sys
def check(b):   # Apple's own checksum
    a = c = 0
    for (w,) in struct.iter_unpack('<I', b): a = (a + w) % 0xffffffff; c = (c + a) % 0xffffffff
    x = 0xffffffff - (a + c) % 0xffffffff; return struct.pack('<II', x, 0xffffffff - (a + x) % 0xffffffff)
b = (struct.pack('<QQHHHH', 1, 1, 1, 0x8000, 0, 0) + b'NXSB' + struct.pack('<IQ', 4096, 25600) + bytes(24) + bytes(range(1, 17))).ljust(4088, b'\0')
open(sys.argv[1], 'r+b').write(check(b) + b)
