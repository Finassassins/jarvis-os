#!/usr/bin/env python3
"""Runs a program in a pretend Terminal and types what a person would. usage: type-it.py PROGRAM  (reads "seconds|wait for this|type this" lines from
standard input; an empty last part types nothing, and <stop> ends it there). It behaves like a real
Terminal: it replies to "where is the cursor?" and "what are you?" as if typing, and sends stray replies again right after every answer. Everything is printed as it comes, with the time in minutes. Stops if a line doesn't come in time."""
import os, pty, re, select, sys, time
ASKS = [(re.compile(rb"\x1b\[\??6n"), b"\x1b[30;120R"), (re.compile(rb"\x1b\[[>=]?0?c"), b"\x1b[?1;2c"), (re.compile(rb"\x1bP\+q[0-9A-Fa-f;]*\x1b\\"), b"\x1bP1+r6E616D65=787465726D\x1b\\")]; STRAY = b"\x1b[26;11R\x1b[30;120R"; asked = 0
steps = [l.rstrip('\n').split('|') for l in sys.stdin if l.strip()]; pid, fd = pty.fork()
if pid == 0: os.execvp(sys.argv[1], sys.argv[1:])
start = since = time.time(); seen, line, said = '', '', 0
def out(l): print(f'{(time.time() - start) / 60:5.1f}  {l}', flush=True)
while True:
    if select.select([fd], [], [], 1)[0]:
        try: raw = os.read(fd, 4096)
        except OSError: raw = b''
        for q, reply in ASKS:
            for _ in q.findall(raw): asked += 1; os.write(fd, reply)
        d = raw.decode(errors='replace')
        if not d: break
        seen = (seen + d)[-6000:]; line += d.replace('\r', '\n'); *whole, line = line.split('\n')
        for l in whole:
            if l.strip(): out(l[:230])
    if steps and steps[0][1] in seen:
        _, what, typed = steps.pop(0); seen = seen.split(what, 1)[1]; since = time.time(); out(f'<<< saw "{what}"' + (', typing' if typed else ''))
        if typed == '<stop>': out('stopped here, as planned'); os.kill(pid, 15); sys.exit(0)
        if typed: time.sleep(1); os.write(fd, typed.encode() + b'\r'); time.sleep(.1); os.write(fd, STRAY)
    elif steps and time.time() - since > float(steps[0][0]): out(line); out(f'GAVE UP waiting for "{steps[0][1]}"'); os.kill(pid, 15); sys.exit(3)
    if time.time() - said > 120: said = time.time(); out(f'... still going{": " + line[-150:] if line.strip() else ""}')
if line.strip(): out(line)
out(f'The Terminal was asked {asked} questions of its own')
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]) or (4 if steps else 0))
