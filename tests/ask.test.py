#!/usr/bin/env python3
"""Asks the installer's questions through a pretend Terminal that behaves like a real one: when a program asks where the cursor is or what kind of
Terminal it is, the reply arrives as if it had been typed. That is what stopped Finley's practice on 28 Dec 2026, and in front of a password it would
have locked him out. Needs bash and python3 only."""
import os, pathlib, pty, select, sys, tempfile, time
ask = pathlib.Path(__file__).resolve().parent.parent / 'scripts/ask.sh'
REPLIES = b'\x1b[26;11R\x1b[30;120R\x1b[30;1R\x1b[?1;2c\x1bP1+r6E616D65=787465726D\x1b\\'   # the first three are from his Mac
W = 'WIPE PRETEND-1 AND ITS FILES'; Q1, Q2, Q3 = 'Choose your drive password: ', 'Type it again: ', 'Once more, to prove you know it: '
def run(script, steps, junk=True):
    """steps: (wait for this question, type this). junk: replies are already waiting before the first question, and land between the others."""
    out = pathlib.Path(tempfile.mkdtemp()) / 'said'; pid, fd = pty.fork()
    if pid == 0: os.environ.update(OUT=str(out), ASK=str(ask)); os.execvp('bash', ['bash', '-c', script])
    seen, end = '', time.time() + 40; steps = list(steps)
    if junk: os.write(fd, REPLIES)
    while time.time() < end:
        if select.select([fd], [], [], .2)[0]:
            try: d = os.read(fd, 4096)
            except OSError: break
            if not d: break
            seen += d.decode(errors='replace')
        if steps and steps[0][0] in seen:
            what, typed = steps.pop(0); seen = seen.split(what, 1)[1]; time.sleep(.15); os.write(fd, typed if isinstance(typed, bytes) else typed.encode() + b'\r')
            if junk: time.sleep(.05); os.write(fd, REPLIES)   # and again straight after an answer, before the next question
    else: os.kill(pid, 9)
    os.waitpid(pid, 0); os.close(fd); return (out.read_text() if out.exists() else ''), seen, steps
bad = 0
def ok(what, good, more=''):
    global bad; print(('  ok   ' if good else '  FAIL ') + what + ('' if good else f' {more!r}')); bad += not good
WORDS = '. "$ASK"; ask_words "' + W + '" "Type the words: " && printf yes > "$OUT"'
PASS = '. "$ASK"; ask_password && printf "%s|%s" "$pass" "$proof" > "$OUT"'
OLD = 'sleep 1; read -rp "Type the words: " a; printf %s "$a" > "$OUT"'; OLDPW = 'sleep 1; read -rsp "' + Q1 + '" a; printf %s "$a" > "$OUT"'
r = run(OLD, [('Type the words: ', W)]); ok('the old way of asking really does go wrong here (wipe words)', r[0] and r[0] != W and r[0].endswith(W), r)
r = run(OLDPW, [(Q1, 'my good password')]); ok('the old way would have set a password with hidden characters in it', r[0] and r[0] != 'my good password' and '\x1b' in r[0], r)
r = run(WORDS, [('Type the words: ', W)]); ok('wipe words: replies waiting in front are thrown away', r[0] == 'yes', r)
r = run(WORDS, [('Type the words: ', REPLIES + W.encode() + b'\r'), ('Type the words: ', W)], junk=False); ok('wipe words: a reply that lands in the middle is noticed, and asked again', r[0] == 'yes' and not r[2], r)
r = run(WORDS, [('Type the words: ', W.lower()), ('Type the words: ', W + ' please'), ('Type the words: ', 'yes'), ('Type the words: ', W)]); ok('wipe words: nothing but the exact words will do, and it stops after three', r[0] == '' and len(r[2]) == 1, r)
p = "Correct horse #7 battery"
r = run(PASS, [(Q1, p), (Q2, p), (Q3, p)]); ok('password: with replies in front of all three questions, it is exactly what was typed', r[0] == f'{p}|{p}', r)
for i, q in enumerate((Q1, Q2, Q3)):
    s = [(x, p) for x in (Q1, Q2, Q3)]; s.insert(i, (q, REPLIES + p.encode() + b'\r')); r = run(PASS, s, junk=False); ok(f'password: a reply in the middle of question {i + 1} is noticed, and asked again', r[0] == f'{p}|{p}' and not r[2], r)
r = run(PASS, [(Q1, p), (Q2, p + 'x'), (Q1, p), (Q2, p), (Q3, p[:-1]), (Q1, p), (Q2, p), (Q3, p)]); ok('password: a slip in the second or third go starts again', r[0] == f'{p}|{p}' and not r[2], r)
r = run(PASS, [(Q1, 'short'), (Q1, 'pound £ sign here'), (Q1, ' space first'), (Q1, p), (Q2, p), (Q3, p)]); ok('password: too short, £ and edge spaces are refused', r[0] == f'{p}|{p}' and not r[2], r)
r = run(PASS, [(Q1, p)] ); ok('password: it is never shown', p not in r[1], r[1])
print('The questions behave.' if not bad else 'NOT RIGHT'); sys.exit(bool(bad))
