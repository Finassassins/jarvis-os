#!/usr/bin/env bash
# Proves the private-files check really does stop the build, using made-up examples.
set -u; here=$(cd "$(dirname "$0")/.." && pwd); fail=0
try() { local want=$1 name=$2 text=$3 d; d=$(mktemp -d); printf '%s\n' "$text" > "$d/$name"; bash "$here/scripts/secret-scan.sh" "$d" >/dev/null 2>&1; got=$?; if { [ "$want" = stop ] && [ $got = 0 ]; } || { [ "$want" = pass ] && [ $got != 0 ]; }; then echo "WRONG: $name / $text"; fail=1; fi; rm -rf "$d"; }
try pass hello.js "const a = 1;"
try stop link.json "{}"; try stop Secrets.swift "x"; try stop chat-history.txt "x"; try stop my.key "x"
try stop a.txt "sk-ant-""api03-abcdefgh"; try stop a.txt "host 192.168"".1.20"; try stop a.txt "ring 07700"" 900123"; try stop a.txt "IP1"" 2AB"; try stop a.txt "someone@""gmail.com"
try stop a.txt "111111-222222-333333-444444-555555-666666-777777-888888"; try stop a.txt "-----BEGIN ""PRIVATE KEY-----"; try stop a.txt "/Users""/someone/x"
[ $fail = 0 ] && echo "The private-files check catches all 12 examples."; exit $fail
