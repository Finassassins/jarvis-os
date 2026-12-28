#!/usr/bin/env python3
"""Runs a program in a pretend Terminal and types what a person would. usage: type-it.py PROGRAM  (reads "seconds|wait for this|type this" lines from
standard input; an empty last part types nothing). Everything is printed as it comes, with the time in minutes. Stops if a line doesn't come in time."""
import os, pty, select, sys, time
steps = [l.rstrip('\n').split('|') for l in sys.stdin if l.strip()]; pid, fd = pty.fork()
if pid == 0: os.execvp(sys.argv[1], sys.argv[1:])
start = since = time.time(); seen, line, said = '', '', 0
def out(l): print(f'{(time.time() - start) / 60:5.1f}  {l}', flush=True)
while True:
    if select.select([fd], [], [], 1)[0]:
        try: d = os.read(fd, 4096).decode(errors='replace')
        except OSError: d = ''
        if not d: break
        seen = (seen + d)[-6000:]; line += d.replace('\r', '\n'); *whole, line = line.split('\n')
        for l in whole:
            if l.strip(): out(l[:230])
    if steps and steps[0][1] in seen:
        _, what, typed = steps.pop(0); seen = seen.split(what, 1)[1]; since = time.time(); out(f'<<< saw "{what}"' + (', typing' if typed else ''))
        if typed: time.sleep(1); os.write(fd, typed.encode() + b'\r')
    elif steps and time.time() - since > float(steps[0][0]): out(line); out(f'GAVE UP waiting for "{steps[0][1]}"'); os.kill(pid, 15); sys.exit(3)
    if time.time() - said > 120: said = time.time(); out(f'... still going{": " + line[-150:] if line.strip() else ""}')
if line.strip(): out(line)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]) or (4 if steps else 0))
