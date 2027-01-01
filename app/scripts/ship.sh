#!/usr/bin/env bash
# The only route to main: verify every gate, then push, open a PR and squash-merge it.
# Runs outside the sandbox, so it must never execute application code.
# Usage: ./scripts/ship.sh "<conventional commit title>" <spec>/<task>
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "ship: $*" >&2; exit 1; }

[ $# -eq 2 ] || die 'usage: ship.sh "<title>" <spec>/<task>'
title=$1 task=$2
[[ $task =~ ^[0-9]{3}/[0-9]+$ ]] || die "task must look like 001/2"
branch=$(git symbolic-ref --short HEAD) || die "not on a branch"
[ "$branch" != main ] || die "on main, work on a feature branch"
[ -z "$(git status --porcelain .)" ] || die "app/ has uncommitted changes"

git fetch --quiet origin main
git merge-base --is-ancestor origin/main HEAD || die "branch is behind main, rebase on origin/main first"

app=$(git rev-parse --show-prefix)
changed=$(git -c core.quotePath=false diff --no-renames --name-only origin/main HEAD)
[ -n "$changed" ] || die "nothing to ship"
if bad=$(grep -v "^$app" <<<"$changed"); then die "changes outside $app: $bad"; fi
while read -r file; do
  # A skill folder that main does not have yet is an install, not a change to the gates.
  if [[ $file =~ ^"$app".claude/skills/([^/]+)/ ]] && ! git cat-file -e "origin/main:$app.claude/skills/${BASH_REMATCH[1]}" 2>/dev/null; then continue; fi
  die "harness changed: $file"
done < <(grep -E "^$app(\.claude/|scripts/|Makefile$|CLAUDE\.md$)" <<<"$changed")
if bad=$(grep -iE '(^|/)(dockerfile[^/]*|[^/]*\.dockerfile|containerfile[^/]*|\.dockerignore|(docker-)?compose[^/]*\.ya?ml|\.github/.*)$' <<<"$changed"); then
  die "platform files are written by hand: $bad"
fi

deleted=$(git -c core.quotePath=false diff -M --diff-filter=D --name-only origin/main HEAD)
if bad=$(grep -E '(^|/)(tests|__tests__|e2e)/|(^|/)test_[^/]*\.py$|\.(test|spec)\.[jt]sx?$' <<<"$deleted"); then
  die "test files deleted: $bad"
fi
code=$(git diff -M -U0 origin/main HEAD -- '*.py' '*.toml' '*.ts' '*.tsx' '*.js' '*.jsx' '*.mjs' '*.css' '*.html' ':(exclude).claude')
suppress='pytest\.(mark\.)?(skip|xfail|importorskip)|unittest\.skip|\b(it|test|describe)\.(skip|only|todo)|# *noqa|type: *ignore|# *nosec|pragma: *no cover|ignore_errors|eslint-disable|@ts-(ignore|expect-error|nocheck)|(v8|c8|istanbul) ignore|gitleaks:allow|impeccable-disable'
if bad=$(grep -E '^\+' <<<"$code" | grep -E "$suppress"); then die "skipped test or suppressed check: $bad"; fi
count() { grep -cE "^$1[[:space:]]*((async )?def test_|(it|test)(\.each)?\()" <<<"$code" || true; }
[ "$(count '-')" -le "$(count '[+]')" ] || die "tests were removed"

tree=$(git rev-parse HEAD:./)
gates=(check reviewer-code reviewer-security)
if grep -q "^${app}web/" <<<"$changed"; then gates+=(reviewer-design); fi
for gate in "${gates[@]}"; do
  result=$(cat ".loop/$gate.$tree" 2>/dev/null) || die "no $gate result for the current code"
  [ "$result" = PASS ] || die "$gate result is $result"
done

sha=$(git rev-parse HEAD)
body="Spec: $task

Gates passed on tree $tree: ${gates[*]}.

🤖 Generated with [Claude Code](https://claude.com/claude-code)"
git push --quiet --force-with-lease -u origin "$branch"
if [ "$(gh pr list --head "$branch" --json number --jq length)" = 0 ]; then
  gh pr create --base main --head "$branch" --title "$title" --body "$body"
fi

if [ -n "$(git ls-tree -r --full-tree --name-only origin/main -- .github/workflows/)" ]; then
  for _ in {1..12}; do
    checks=$(gh pr view "$branch" --json statusCheckRollup --jq '.statusCheckRollup | length')
    [ "$checks" = 0 ] || break
    sleep "${SHIP_POLL_SECONDS:-5}"
  done
  [ "$checks" != 0 ] || die "workflows exist, but no check started on the PR. The PR is left open."
  gh pr checks "$branch" --watch --fail-fast || die "CI failed. The PR is left open."
fi

gh pr merge "$branch" --squash --match-head-commit "$sha" --subject "$title" --body "Spec: $task"
git switch --quiet main
git pull --quiet --ff-only origin main
git branch --quiet -D "$branch"
echo "SHIPPED $task"
