#!/usr/bin/env bash
# Every question the installer asks goes through here. A real Terminal answers questions of its own ("where is the cursor?") as if it were typing.
# Those answers once ended up in front of what Finley typed. In a password that would lock him out for good. So: whatever is waiting is thrown
# away just before each question, an answer with hidden characters in it is asked for again, and a password is typed three separate times.
fresh() { [ -t 0 ] || return 0; sleep 0.4; python3 -c 'import termios; termios.tcflush(0, termios.TCIFLUSH)' || return 1; }
hidden() { local LC_ALL=C; [[ $1 == *[[:cntrl:]]* ]]; }
AGAIN="Something the Terminal sent got mixed in with your typing. That's not your fault. Please type it again."
# ask_words WORDS QUESTION: goes on only if exactly these words are typed. Nothing else is ever good enough. Three wrong tries and it stops.
ask_words() {
  local a wrong=0 n
  for ((n = 0; n < 20; n++)); do
    fresh || return 1; IFS= read -rp "$2" a || return 1
    if hidden "$a"; then echo; echo "$AGAIN"; continue; fi
    [ "$a" = "$1" ] && return 0
    wrong=$((wrong + 1)); [ $wrong -lt 3 ] || return 1; echo "That isn't exactly it, so nothing has changed. Capital letters and spaces matter."
  done; return 1
}
# one QUESTION: reads a password into $typed, not shown. 1 = nothing more to read
one() {
  while :; do
    fresh || return 1; typed=''; IFS= read -rsp "$1" typed || return 1; echo
    if hidden "$typed"; then echo "$AGAIN"; continue; fi
    return 0
  done
}
fine() {   # only what can surely be typed the same way on the laptop's start-up screen
  local LC_ALL=C
  [ ${#1} -ge 8 ] || { echo "That's too short. Use at least 8 characters."; return 1; }
  [[ $1 =~ ^[\ -~]+$ ]] || { echo "Use only plain letters, numbers and signs. £, € and accents may not type the same on the start-up screen."; return 1; }
  [[ $1 != ' '* && $1 != *' ' ]] || { echo "It can't start or end with a space."; return 1; }
}
# ask_password: sets $pass (what the drive is locked with) and $proof (typed separately; the drive is opened with this one).
ask_password() {
  local second
  echo; echo "Now choose the password for the drive. You'll type it every time you start Jarvis OS."
  echo "If it is ever forgotten there is no way back in. Nothing shows while you type."
  while :; do
    one "Choose your drive password: " || return 1; pass=$typed; fine "$pass" || continue
    one "Type it again: " || return 1; second=$typed
    [ "$second" = "$pass" ] || { echo "Those two were different. Start again."; continue; }
    one "Once more, to prove you know it: " || return 1; proof=$typed
    [ "$proof" = "$pass" ] || { echo "That one was different. Start again."; continue; }
    typed='' second=''; echo "All three match."; return 0
  done
}
