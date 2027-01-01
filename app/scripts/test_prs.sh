#!/usr/bin/env bash
# Self-check for prs.sh: fake gh that applies the real jq filter. Run with `make test-harness`.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/prs.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/repo/app/scripts"
cp "$here/prs.sh" "$tmp/repo/app/scripts/"
cat > "$tmp/bin/gh" <<'GH'
#!/usr/bin/env bash
[ "$1 $2" = "pr list" ] || exit 9
jq -r "${*: -1}" "$PRS"
GH
chmod +x "$tmp/bin/gh"
export PATH=$tmp/bin:$PATH PRS=$tmp/prs.json
pr() { printf '{"number":%s,"title":"feat: x","headRefName":"b%s","isDraft":%s,"isCrossRepository":%s,"body":"%s","files":[{"path":"app/web/a.ts"},{"path":"%s"}]}' "$@"; }
{
  echo "["
  pr 1 1 false false "Spec: 001/2" app/services/a.py; echo ,
  pr 2 2 true false "" app/x.py; echo ,
  pr 3 3 false true "" app/x.py; echo ,
  pr 4 4 false false "" infra/x.yaml; echo ,
  pr 5 5 false false "" app/scripts/ship.sh; echo ,
  pr 6 6 false false "" app/.claude/agents/x.md; echo ,
  pr 7 7 false false "no task" app/.claude/skills/new/SKILL.md
  echo "]"
} > "$PRS"
cd "$tmp/repo/app"
[ "$(./scripts/prs.sh list)" = "$(printf '1\tb1\t001/2\tfeat: x\n7\tb7\tnone\tfeat: x')" ] || { echo "FAIL: list"; ./scripts/prs.sh list; exit 1; }

git init -q .. && git config user.name t && git config user.email t@example.com && git config commit.gpgsign false
git add .. && git commit -qm x && git branch -M main && git init -q --bare "$tmp/origin" && git remote add origin "$tmp/origin"
git push -q origin main main:b1
./scripts/prs.sh checkout 1 | grep -q "on b1" || { echo "FAIL: checkout"; exit 1; }
git switch -q main
if out=$(./scripts/prs.sh checkout 3 2>&1); then echo "FAIL: checked out a fork"; exit 1; fi
grep -q "may handle" <<<"$out"
echo "prs ok"
