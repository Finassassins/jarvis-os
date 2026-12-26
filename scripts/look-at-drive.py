#!/usr/bin/env python3
"""Is this drive new? Reads the drive itself, never the computer's notes about it, because inside a container those can be blank
and make a full drive look empty. Anything it can't read or doesn't recognise counts as NOT new.
usage: look-at-drive.py /dev/sdX   (ends with 0 only if the drive is blank, or formatted and nearly empty like a new one)"""
import os, re, subprocess, sys, tempfile
dev = os.path.realpath(sys.argv[1]); short = os.path.basename(dev)
NEVER = re.compile(r'ai drive|storage|time machine|nomad|backup', re.I)
MOST_FILES, MOST_BYTES = 200, 1_500_000_000   # what makers put on a new drive: a few help files and an app

def no(why): print(f'NOT NEW: {why}'); sys.exit(1)
def blank(path):
    """All zeros at the start, at the end and at 200 places between?"""
    fd = os.open(path, os.O_RDONLY)
    try:
        size = os.lseek(fd, 0, os.SEEK_END); spots = [(0, 8 << 20), (max(0, size - (2 << 20)), 2 << 20)] + [(size * i // 200 // 4096 * 4096, 65536) for i in range(200)]
        for at, n in spots:
            if any(os.pread(fd, n, at)): return False
        return size > 0
    finally: os.close(fd)
def probe(path):
    r = subprocess.run(['blkid', '-p', '-o', 'export', path], capture_output=True, text=True)
    if r.returncode not in (0, 2): no(f'{path} could not be read properly')
    return dict(l.split('=', 1) for l in r.stdout.splitlines() if '=' in l)
def inside(path, kind):
    """Look at the files, read-only."""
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
    if whole.get('PTTYPE') and not kind:
        if not parts: no('it has a table of sections, but the sections cannot be seen')
        table = subprocess.run(['partx', '--show', '-g', '-r', '-o', 'NAME', dev], capture_output=True, text=True)   # names straight from the drive's own table
        if table.returncode: no('its table of sections could not be read')
        for name in table.stdout.replace('\\x20', ' ').splitlines():
            if NEVER.search(name): no(f'it holds a section named "{name}"')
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
