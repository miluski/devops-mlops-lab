#!/usr/bin/env bash
# Screenshot a page at phone and desktop size into .look/<name>/. Local pages are also scanned for AI-slop patterns.
# Runs outside the sandbox because Chrome cannot start inside it.
# Usage: ./scripts/look.sh <url> <name>
set -euo pipefail
cd "$(dirname "$0")/.."

[ $# -eq 2 ] || { echo 'usage: look.sh <url> <name>' >&2; exit 1; }
[[ $1 =~ ^https?://[^[:space:]]+$ ]] || { echo "look: only http(s) URLs" >&2; exit 1; }
[[ $2 =~ ^[a-z0-9-]+$ ]] || { echo "look: name may use a-z, 0-9 and -" >&2; exit 1; }
impeccable=.claude/skills/impeccable/scripts/impeccable

mkdir -p ".look/$2"
"$impeccable" shot "$1" --viewport 390x844,1440x900 --full --out ".look/$2"
if [[ $1 =~ ^http://(localhost|127\.0\.0\.1)[:/] ]]; then "$impeccable" detect --no-config "$1"; fi
