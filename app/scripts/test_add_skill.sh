#!/usr/bin/env bash
# Self-check for add-skill.sh against a local repo. Run with `make test-harness`.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/addskill.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
repo=$tmp/src/o/r
mkdir -p "$repo" "$tmp/app/scripts" "$tmp/app/.claude/skills"
cp "$here/add-skill.sh" "$tmp/app/scripts/"
skill() { mkdir -p "$repo/skills/$1"; printf -- '---\nname: %s\n%s\n---\n%s\n' "$1" "$2" "${3:-hooks: are fine in the body}" > "$repo/skills/$1/SKILL.md"; }
skill good "description: x"
skill hooked "hooks:"
skill folder "description: x"; sed -i.bak "s/^name: folder/name: listed-name/" "$repo/skills/folder/SKILL.md"; rm "$repo/skills/folder/SKILL.md.bak"
skill inline "description: x" 'Status: !`git status`'
skill linked "description: x"; ln -s /etc/hosts "$repo/skills/linked/hosts"
echo MIT > "$repo/LICENSE"
git init -q "$repo"
git -C "$repo" add .
git -C "$repo" -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false commit -qm x
cd "$tmp/app"
export SKILL_BASE_URL=$tmp/src
add() { ./scripts/add-skill.sh "$@" 2>&1; }
refuses() { if out=$(add o/r "$1"); then echo "FAIL: installed $1"; exit 1; fi; grep -q "$2" <<<"$out" || { echo "FAIL: $out"; exit 1; }; [ "$1" = good ] || [ ! -e ".claude/skills/$1" ]; }
add o/r good >/dev/null
[ -f .claude/skills/good/LICENSE ] && grep -q "$(git -C "$repo" rev-parse HEAD)" .claude/skills/good/SOURCE
add o/r listed-name >/dev/null; [ -f .claude/skills/listed-name/SKILL.md ]
refuses good "already installed"
refuses hooked "installs hooks"
refuses inline "runs commands"
refuses linked "symlinks"
refuses missing "no skill named"
refuses ../x "invalid skill name"
echo "add-skill ok"
