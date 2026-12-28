#!/usr/bin/env python3
"""Draws the code map of Jarvis OS for Finley's brain notes. usage: python3 scripts/code-map.py > "Jarvis OS.md"   (run it again after changing code)"""
import datetime, pathlib, re, subprocess
root = pathlib.Path(__file__).resolve().parent.parent
files = [f for f in subprocess.run(['git', 'ls-files'], cwd=root, capture_output=True, text=True).stdout.splitlines() if not f.endswith(('.woff2', '.png', '.gitignore')) and 'LICENCE' not in f]
text = {f: (root / f).read_text(errors='replace') for f in files}
SAYS = { 'scripts/code-map-words.md': 'the hand-written top part of this map',   # for files with no first line that explains them
 'Containerfile': 'the recipe: takes Bazzite, runs build/build.sh and image-check', 'README.md': 'what the public project says about itself',
 '.github/workflows/build.yml': 'GitHub: builds, tests and saves every version. "[rehearse]" in the message tests without saving', 'build/build.sh': 'everything done to Bazzite to make it Jarvis OS',
 'build/electron.sha256': 'fingerprint of the app engine it fetches', 'home/index.html': 'the home screen page: every button and panel', 'home/home.css': 'how the home screen looks', 'home/home.js': 'the home screen: tiles, dock, chat panel, assistants, voice button',
 'home/main.js': 'opens the home screen window and passes messages between the page and the laptop', 'home/preload.js': 'the short list of things the page may ask the laptop to do', 'home/package.json': 'names the app, runs the tests', 'link/package.json': "names the Mac's app",
 'files/etc/dconf/db/distro.d/90-jarvis-os': 'desktop settings: dark, UK, no pop-ups', 'files/etc/firefox/policies/policies.json': 'Firefox settings', 'files/etc/firewalld/zones/jarvis.xml': 'the firewall: nothing let in',
 'files/usr/lib/bootupd/grub2-static/configs.d/42_jarvis.cfg': 'the start-up menu line "Add the Jarvis OS trust key"', 'files/usr/lib/udev/rules.d/61-jarvis-guard-drive.rules': "runs guard-drive on every drive inside the laptop, so Windows' drive is locked",
 'files/usr/share/gnome-shell/extensions/home@jarvis-os/extension.js': 'keeps the home screen full size, without the Linux desktop bits', 'files/usr/share/polkit-1/rules.d/50-jarvis-os-update.rules': 'lets the logged-in person start a checked update, and nothing else'}
def says(f):
    if f in SAYS: return SAYS[f]
    for l in text[f].splitlines()[:5]:
        m = re.match(r'\s*(?:#(?!!)|//|"""|/\*\*?|--)\s*(.{15,})', l)
        if m: return m[1].split('. ')[0].rstrip('."*/ ')[:190]
    return ''
def uses(f):
    out = set()
    for m in re.finditer(r"require\('(\.[^']+)'\)|(?:src|href)=\"([\w./-]+)\"", text[f]):
        p = (pathlib.PurePosixPath(f).parent / (m[1] or m[2])).as_posix().replace('/./', '/')
        out |= {g for g in files if g != f and g in (p, p + '.js')}
    for g in files:
        n = pathlib.PurePosixPath(g).name
        if g != f and '/' in g and len(n) > 7 and n not in ('package.json', 'Containerfile') and re.search(r'(?<![\w-])' + re.escape(n) + r'(?![\w-])', text[f]): out.add(g)
    return out
use = {f: uses(f) for f in files}; use['home/talk.js'] |= {'home/ears.js', 'home/mouth.js'}; use['home/voice.js'].add('home/mic.js')   # started by name
def where(f):
    out = []
    for i, l in enumerate(text[f].splitlines(), 1):
        for r in (r'^\s*(?:async\s+)?function\s+(\w+)', r'^\s*class\s+(\w+)', r'^(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>', r'^  (?:async\s+)?([a-z]\w+)\s*\([^)]*\)\s*\{', r'^  (V\.\w+)\s*=', r'^def\s+(\w+)', r'^(\w+)\(\)\s*\{', r'^\s*func\s+(\w+)', r"^\s*ipcMain\.(?:handle|on)\('([\w-]+)'"):
            m = re.match(r, l)
            if m and m[1] not in ('if', 'for', 'while', 'switch', 'catch', 'return'): out.append(f'{m[1]} {i}'); break
    return out
p = print
p('# Code map: Jarvis OS\n')
p(f'Drawn by "scripts/code-map.py" in the project on {datetime.date.today():%-d %b %Y}. "Local AI/Jarvis/code-map.py" does NOT redraw this one. After changing code, the Jarvis OS chat runs its own script and puts the new map here.')
p('Search this for the thing you want to change, then open only that file. "Used by" shows what else could break.\n')
p('The code is not on the Mac as loose files. It is public at github.com/Finassassins/jarvis-os, with a copy in "Local AI/Jarvis OS/Jarvis OS project.zip". Change it only in the Jarvis OS chat, which uploads it. Never put anything private in it.\n')
p((root / 'scripts/code-map-words.md').read_text())
p('## Files\n')
for f in files:
    by = sorted(g for g in files if f in use[g]); d = says(f)
    p(f'- **{f}** ({max(1, round(len(text[f].encode()) / 1024))}k)' + (f' {d}' if d else '') + (f' | used by {", ".join(by)}' if by else ''))
p('\n## Where things are (name, then line)\n')
for f in files:
    w = where(f)
    if len(w) > 2 and '/test/' not in f: p(f'- **{f}**: {", ".join(w)}')
