#!/usr/bin/env bash
# Copy one skill from any GitHub repo into .claude/skills, pinned to the commit it came from.
# Runs outside the sandbox, which keeps .claude/skills read-only. It copies files and never runs them.
# Usage: ./scripts/add-skill.sh "<words>"                  search skills.sh
#        ./scripts/add-skill.sh <owner>/<repo> <skill>   install
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "add-skill: $*" >&2; exit 1; }

if [ $# -eq 1 ]; then
  curl -fsS --get --data-urlencode "q=$1" -d limit=10 https://skills.sh/api/search |
    python3 -c 'import json, sys
for s in json.load(sys.stdin)["skills"]: print(s["source"], s["skillId"], s["installs"], "installs")'
  exit
fi
[ $# -eq 2 ] || die 'usage: add-skill.sh "<words>" | <owner>/<repo> <skill>'
[[ $1 =~ ^[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._-]+$ ]] || die "source must be <owner>/<repo>"
[[ $2 =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "invalid skill name"
target=.claude/skills/$2
[ ! -e "$target" ] || die "$2 is already installed"

tmp=$(mktemp -d "${TMPDIR:-/tmp}/skill.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
GIT_TERMINAL_PROMPT=0 git clone --quiet --depth 1 "${SKILL_BASE_URL:-https://github.com}/$1" "$tmp/repo"

found=
for dir in "$tmp/repo/.claude/skills/$2" "$tmp/repo/skills/$2"; do
  if [ -z "$found" ] && [ -f "$dir/SKILL.md" ]; then found=$dir; fi
done
if [ -z "$found" ]; then
  match=$(find "$tmp/repo" -path "*/$2/SKILL.md" -type f | sort | sed -n 1p)
  # The market lists skills by declared name, which can differ from the folder name.
  [ -n "$match" ] || match=$(grep -rlE --include=SKILL.md "^name:[[:space:]]*[\"']?$2[\"']?[[:space:]]*$" "$tmp/repo" | sort | sed -n 1p || true)
  [ -n "$match" ] || die "no skill named $2 in $1"
  found=$(dirname "$match")
fi

[ -z "$(find "$found" -type l)" ] || die "refused: $2 contains symlinks"
# Skill hooks and inline commands run on load, outside the agents' control.
if awk '/^---[[:space:]]*$/ { n++; next } n == 1' "$found/SKILL.md" | grep -qE "^[\"']?hooks[\"']?[[:space:]]*:"; then
  die "refused: $2 installs hooks, which run outside the sandbox"
fi
if grep -qE '(^|[[:space:]])!`|^```!' "$found/SKILL.md"; then die "refused: $2 runs commands when it loads"; fi

cp -R "$found" "$target"
for file in "$tmp"/repo/{LICENSE,NOTICE}*; do
  if [ -f "$file" ] && [ ! -L "$file" ]; then cp "$file" "$target/"; fi
done
echo "https://github.com/$1 $(git -C "$tmp/repo" rev-parse HEAD)" > "$target/SOURCE"
if ! compgen -G "$target/LICENSE*" >/dev/null; then echo "note: $1 has no LICENSE file at its root" >&2; fi
echo "installed $2 from $(cat "$target/SOURCE")"
