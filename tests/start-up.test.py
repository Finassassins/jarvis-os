#!/usr/bin/env python3
"""The start-up chooser, on a made-up start-up list. It must only ever write BootNext and BootOrder, and never drop or add a line."""
import importlib.machinery, importlib.util, os, pathlib, struct, sys, tempfile
sys.dont_write_bytecode = True   # nothing left behind in the folder that goes into the system
here = pathlib.Path(__file__).parent; G = '-8be4df61-93ca-11d2-aa0d-00e098032b8c'
def load(d):
    os.environ.update(JARVIS_EFIVARS=str(d), JARVIS_START_KEEP=str(d / 'keep/order')); l = importlib.machinery.SourceFileLoader('s', str(here.parent / 'files/usr/libexec/jarvis-os/start-up')); m = importlib.util.module_from_spec(importlib.util.spec_from_loader('s', l)); l.exec_module(m); return m
def make(current=3, order=(0, 3, 7)):
    d = pathlib.Path(tempfile.mkdtemp()); v = lambda n, b: (d / (n + G)).write_bytes(struct.pack('<I', 7) + b); e = lambda name, path: struct.pack('<IH', 1, 46 + 2 * len(path)) + (name + '\0').encode('utf-16-le') + bytes(42) + struct.pack('<BBH', 4, 4, 4 + 2 * len(path)) + path.encode('utf-16-le') + b'\x7f\xff\x04\0'
    v('Boot0000', e('Windows Boot Manager', '\\EFI\\Microsoft\\Boot\\bootmgfw.efi\0')); v('Boot0003', e('UEFI: Samsung PSSD T7, Partition 2', '')); v('Boot0007', e('UEFI: something else', '')); v('BootOrder', struct.pack(f'<{len(order)}H', *order))
    if current is not None: v('BootCurrent', struct.pack('<H', current))
    return d
def go(d, what):
    m = load(d)
    try: m.main(what); return True
    except SystemExit as x: return str(x)
def got(d, n): b = (d / (n + G)).read_bytes(); return list(struct.unpack(f'<{(len(b) - 4) // 2}H', b[4:]))
names = lambda d: sorted(p.name[:-len(G)] for p in d.iterdir() if p.is_file())
d = make(); was = names(d)
assert go(d, 'next') is True and got(d, 'BootNext') == [3] and got(d, 'BootOrder') == [0, 3, 7]
assert go(d, 'windows') is True and got(d, 'BootNext') == [0]; assert names(d) == sorted(was + ['BootNext'])
assert go(d, 'first') is True and got(d, 'BootOrder') == [3, 0, 7]; assert go(d, 'first') is True; assert go(d, 'undo') is True and got(d, 'BootOrder') == [0, 3, 7]; assert names(d) == sorted(was + ['BootNext'])
d = make(order=(0, 7)); assert go(d, 'first') is True and got(d, 'BootOrder') == [3, 0, 7]; assert go(d, 'undo') is True and got(d, 'BootOrder') == [0, 7, 3]   # not in the list before: last now, and nothing lost
for bad in (make(current=None), make(current=0), make(current=9)):   # it doesn't say, it says Windows, or it says a line that isn't there
    for w in ('next', 'windows', 'first', 'undo'): assert go(bad, w) is not True
    assert got(bad, 'BootOrder') == [0, 3, 7] and 'BootNext' not in names(bad)
assert go(make(), 'format') is not True; print('start-up chooser: all good')
