#!/usr/bin/env bash
# Stops the build if anything private is in the project: by file name, by known key shapes, and by personal details.
# usage: secret-scan.sh [folder]
set -uo pipefail
dir=${1:-.}; cd "$dir" || exit 2; bad=0
hit() { echo "STOP: $1"; bad=1; }
while IFS= read -r f; do hit "private-looking file: $f"; done < <(find . -path ./.git -prune -o \( -name '.jarvis*' -o -name 'Secrets.swift' -o -name 'link.json' -o -name 'links.json' -o -name '.env*' -o -name '*.key' -o -name '*.pem' -o -name '*.p12' -o -name 'id_rsa*' -o -name 'id_ed25519*' -o -name '.credentials*' -o -iname '*token*' -o -iname '*history*' -o -name '*.jsonl' -o -iname '*recovery*key*' \) -print)
look() { local l; while IFS= read -r l; do hit "$1 in $l"; done < <(grep -rIlE --exclude-dir=.git --exclude=secret-scan.sh --exclude=secret-scan.test.sh "$2" . 2>/dev/null); }
look "a key or token"      'sk-ant-[A-Za-z0-9_-]{8}|gh[pousr]_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|xox[abp]-[0-9A-Za-z]|[0-9]{8,10}:AA[A-Za-z0-9_-]{30}'
look "a BitLocker key"     '([0-9]{6}-){7}[0-9]{6}'
look "a home network address" '(192\.168|10\.[0-9]{1,3})\.[0-9]{1,3}\.[0-9]{1,3}'
look "a phone number"      '(^|[^0-9.])0(7[0-9]{3}|1[0-9]{3}) ?[0-9]{3} ?[0-9]{3}([^0-9]|$)'
look "a postcode"          '(^|[^A-Za-z0-9])(IP|CO|CB|NR)[0-9]{1,2} [0-9][A-Z]{2}([^A-Za-z0-9]|$)'
look "an email address"    '[A-Za-z0-9._%+-]+@(gmail|icloud|hotmail|outlook|yahoo)\.'
look "a private Claude link" 'claude\.ai/(artifact|chat|share)/'
look "a folder on the Mac" '/Users/[a-z]'
if command -v gitleaks >/dev/null; then gitleaks detect --no-git --no-banner --redact -s . >/tmp/gitleaks.out 2>&1 || { cat /tmp/gitleaks.out; hit "gitleaks found something"; }; elif [ "${CI:-}" ]; then hit "gitleaks is missing, so the check is not complete"; fi
[ $bad = 0 ] && echo "Clean: nothing private found."; exit $bad
