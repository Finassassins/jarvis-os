#!/usr/bin/env python3
"""Is this drive new? Reads the drive itself, never the computer's notes about it, because inside a container those can be blank
and make a full drive look empty. Anything it can't read or doesn't recognise counts as NOT new.
usage: look-at-drive.py /dev/sdX   (ends with 0 only if the drive is blank, or formatted and nearly empty like a new one)
       look-at-drive.py /dev/sdX --ours     only a drive that this installer was stopped halfway on
       look-at-drive.py /dev/sdX --agreed SECTION-UUID   one used Mac drive that its owner has been shown and has said yes to. It has to be
       1 TB or smaller, with one Mac section that has exactly this UUID and fills the drive, no other name that is always refused, and nothing anywhere else on it."""
import os, re, struct, subprocess, sys, tempfile
dev = os.path.realpath(sys.argv[1]); short = os.path.basename(dev)
NEVER = re.compile(r'ai drive|storage|time machine|nomad|library|backup', re.I)
MOST_FILES, MOST_BYTES = 200, 1_500_000_000   # what makers put on a new drive: a few help files and an app

def no(why): print(f'NOT NEW: {why}'); sys.exit(1)
def agreed(uuid):
    if whole.get('PTTYPE') != 'gpt' or whole.get('TYPE'): no('it is not laid out like the drive that was agreed')
    size = int(open(f'/sys/block/{short}/size').read()) * 512
    if size > 1_100_000_000_000: no(f'it is {size / 1e12:.1f} TB, bigger than the drive that was agreed')
    table = subprocess.run(['partx', '-g', '-o', 'NAME', dev], capture_output=True, text=True); names = table.stdout.splitlines()
    if table.returncode or not parts: no('its table of sections could not be read')
    found = None
    for p in parts:
        i = probe(f'/dev/{p}'); names += [i.get('LABEL', ''), i.get('PART_ENTRY_NAME', '')]
        if i.get('PART_ENTRY_UUID', '').lower() == uuid.lower(): found = (p, i.get('TYPE', ''), int(open(f'/sys/block/{short}/{p}/size').read()) * 512)
    for n in names:
        if NEVER.search(n) and n.strip().lower() != 'ai drive': no(f'it holds a section named "{n}"')
    if not found: no('it does not hold the section that was agreed')
    if found[1] != 'apfs': no(f'the agreed section is {found[1] or "not recognised"}, not a Mac one')
    if found[2] < size * 0.9: no('the agreed section does not fill the drive, so there may be something else on it')
    nothing_outside(True)
    for p in parts:   # a Mac adds one small start-up section. It has to be as empty as on a new drive
        if p == found[0]: continue
        path = f'/dev/{p}'; t = probe(path).get('TYPE', '')
        if t in ('exfat', 'vfat'): inside(path, t)
        elif t or not blank(path): no(f'{path} is not part of what was agreed, and it is not empty')
    print(f'{dev}: the used Mac drive that was agreed ({size / 1e9:.0f} GB). Everything on it will be lost.')
def ours():
    """Stopped halfway: exactly the four sections make-disk.sh makes, by name and in order, and nothing outside them."""
    size = int(open(f'/sys/block/{short}/size').read()) * 512
    if whole.get('PTTYPE') != 'gpt' or whole.get('TYPE') or size > 1_100_000_000_000: no('it is not laid out like one this installer made')
    t = subprocess.run(['partx', '-g', '-o', 'NAME', dev], capture_output=True, text=True); names = [n.strip() for n in t.stdout.splitlines()]
    if t.returncode or names != ['JARVIS-OLD-PC', 'JARVIS-EFI', 'JARVIS-BOOT', 'JARVIS'] or len(parts) != 4: no('its sections are not the ones this installer makes')
    for p in parts:
        k = probe(f'/dev/{p}').get('TYPE', '')
        if k not in ('', 'vfat', 'ext4', 'crypto_LUKS'): no(f'it holds a {k} section')
    print(f'{dev}: this installer was stopped halfway on it. It will be started again from nothing.')
def blank(path, start=0, end=None):
    """All zeros? Every byte is read, however long it takes: a sample can step over a few lost photos."""
    fd = os.open(path, os.O_RDONLY)
    try:
        size = os.lseek(fd, 0, os.SEEK_END); end = size if end is None else min(end, size)
        if size <= 0: return False
        if end - start > 50e9: print(f'Reading {(end - start) / 1e9:.0f} GB to be sure it is empty. This can take half an hour or more.', flush=True)
        at = start
        while at < end:
            got = os.pread(fd, min(4 << 20, end - at), at)
            if not got or got.count(0) != len(got): return False
            at += len(got)
        return True
    finally: os.close(fd)
def ends(path, kind):
    """Where a FAT or exFAT format says it stops, in bytes. Anything after that would never show up as a file."""
    with open(path, 'rb') as f: b = f.read(512)
    if kind == 'exfat': return struct.unpack_from('<Q', b, 72)[0] << b[108]
    return struct.unpack_from('<H', b, 11)[0] * (struct.unpack_from('<H', b, 19)[0] or struct.unpack_from('<I', b, 32)[0])
def nothing_outside(gpt):
    for a, b in outside(parts, gpt):
        if not blank(dev, a, b): no(f'there is data outside its sections, around {a / 1e6:.0f} MB in')
def outside(parts, gpt):
    """The stretches of the drive that no section covers, leaving out the table itself."""
    num = lambda f: int(open(f'/sys/block/{short}/{f}').read()); block, size = num('queue/logical_block_size'), num('size') * 512
    table = 2 * block + 16384 if gpt else block; at, last, out = table, size - (block + 16384 if gpt else 0), []
    for a, n in sorted((num(f'{p}/start') * 512, num(f'{p}/size') * 512) for p in parts):
        if a > at: out.append((at, a))
        at = max(at, a + n)
    return out + ([(at, last)] if last > at else [])
def probe(path):
    r = subprocess.run(['blkid', '-p', '-o', 'export', path], capture_output=True, text=True)
    if r.returncode not in (0, 2): no(f'{path} could not be read properly')
    return dict(l.split('=', 1) for l in r.stdout.splitlines() if '=' in l)
def inside(path, kind):
    """Look at the files, read-only."""
    if not blank(path, ends(path, kind)): no(f'there is data on {path} after the end of its {kind} format')
    with tempfile.TemporaryDirectory() as d:
        if subprocess.run(['mount', '-o', 'ro', '-t', kind, path, d], capture_output=True).returncode: no(f'{path} is {kind} but could not be opened to check for files')
        try:
            names, count, total = sorted(os.listdir(d)), 0, 0
            def oops(e): no(f'part of {path} could not be read')
            for top, dirs, files in os.walk(d, onerror=oops):
                for f in files: count += 1; total += os.lstat(os.path.join(top, f)).st_size
        finally: subprocess.run(['umount', d], check=True)
    if count > MOST_FILES or total > MOST_BYTES: no(f'{path} has {count} files on it ({total / 1e9:.1f} GB)')
    print(f'{path}: {kind}, {count} files, {total / 1e6:.0f} MB' + (': ' + ', '.join(names[:25]) if names else ''))

try:
    whole = probe(dev)
    for k in ('LABEL', 'PART_ENTRY_NAME'):
        if NEVER.search(whole.get(k, '')): no(f'it is named "{whole[k]}"')
    parts = sorted(e.name for e in os.scandir(f'/sys/block/{short}') if os.path.exists(f'{e.path}/partition'))
    kind = whole.get('TYPE', '')
    if sys.argv[2:3] == ['--ours']: ours(); sys.exit(0)
    if sys.argv[2:3] == ['--agreed']: agreed(sys.argv[3]); sys.exit(0)
    if whole.get('PTTYPE') and not kind:
        if not parts: no('it has a table of sections, but the sections cannot be seen')
        table = subprocess.run(['partx', '-g', '-o', 'NAME', dev], capture_output=True, text=True)   # names straight from the drive's own table
        if table.returncode: no('its table of sections could not be read')
        for name in table.stdout.splitlines():
            if NEVER.search(name): no(f'it holds a section named "{name}"')
        nothing_outside(whole['PTTYPE'] == 'gpt')
        for p in parts:
            path = f'/dev/{p}'; i = probe(path); t = i.get('TYPE', '')
            for name in (i.get('LABEL', ''), i.get('PART_ENTRY_NAME', '')):
                if NEVER.search(name): no(f'it holds a section named "{name}"')
            if t in ('exfat', 'vfat'): inside(path, t)
            elif t: no(f'it already holds a {t} section')
            elif blank(path): print(f'{path}: empty')
            else: no(f'{path} holds something that is not recognised (it may be encrypted)')
    elif kind in ('exfat', 'vfat'): inside(dev, kind)
    elif kind: no(f'it already holds {kind}')
    elif blank(dev): print(f'{dev}: completely blank')
    else: no('it holds something that is not recognised (it may be encrypted)')
except OSError as e: no(f'it could not be read: {e}')
