#!/usr/bin/env bash
# The only route to GitHub and main.
# With --open: verify the static gates and `make check`, push, and open the PR for review.
# Without: do the same, post the agents' reviews on the PR, and squash-merge it if every gate passed.
# With --sync: switch to a branch, creating it from main if needed, and rebase it on main.
# Runs outside the sandbox, so it must never execute application code.
# Usage: ./scripts/ship.sh [--open] "<conventional commit title>" <spec>/<task>   (task is "none" for a PR without a spec)
#        ./scripts/ship.sh --sync <branch>
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "ship: $*" >&2; exit 1; }

# The sandbox keeps the harness read-only, so agents cannot switch or rebase across a harness change themselves.
update_branch() {
  git merge-base --is-ancestor origin/main HEAD && return
  git rebase --quiet origin/main >/dev/null 2>&1 || { git rebase --abort 2>/dev/null || true; die "the branch conflicts with main and was left as it was"; }
  echo "rebased on main"
}

if [ "${1:-}" = --sync ]; then
  [ $# -eq 2 ] && git check-ref-format --branch "$2" >/dev/null 2>&1 && [ "$2" != main ] || die "usage: ship.sh --sync <branch>"
  [ -z "$(git status --porcelain .)" ] || die "app/ has uncommitted changes"
  git fetch --quiet origin main
  if git show-ref --quiet --verify "refs/heads/$2"; then git switch --quiet "$2"; else git switch --quiet --no-track -c "$2" origin/main; fi
  update_branch
  echo "on $2"
  exit
fi

open=
if [ "${1:-}" = --open ]; then open=1; shift; fi
[ $# -eq 2 ] || die 'usage: ship.sh [--open] "<title>" <spec>/<task>'
title=$1 task=$2
[[ $task =~ ^([0-9]{3}/[0-9]+|none)$ ]] || die "task must look like 001/2, or be none"
branch=$(git symbolic-ref --short HEAD) || die "not on a branch"
[ "$branch" != main ] || die "on main, work on a feature branch"
[ -z "$(git status --porcelain .)" ] || die "app/ has uncommitted changes"

git fetch --quiet origin main
update_branch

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
require() {
  local result
  result=$(cat ".loop/$1.$tree" 2>/dev/null) || die "no $1 result for the current code"
  [ "$result" = PASS ] || die "$1 result is $result. The PR stays open."
}
require check
gates=(reviewer-code reviewer-security)
if grep -q "^${app}web/" <<<"$changed"; then gates+=(reviewer-design); fi

sha=$(git rev-parse HEAD)
body="Spec: $task

\`make check\` passed. Agents review this PR in the comments and merge it when every gate passes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)"
git push --quiet --force-with-lease -u origin "$branch"
if [ "$(gh pr list --head "$branch" --json number --jq length)" = 0 ]; then
  gh pr create --base main --head "$branch" --title "$title" --body "$body"
else
  gh pr ready "$branch" >/dev/null  # A parked draft is back in review.
fi

# Also posts reviews of earlier versions of this branch that were never posted, such as a FAIL that went straight to a fix.
root=$(git rev-parse --show-toplevel)
for review in .loop/reviewer-*.md; do
  [ -f "$review" ] && [ "$(head -n 1 "$review")" = "<!-- $branch -->" ] || continue
  gate=${review#.loop/}
  # Public comment: hide local paths, and break @names so that no GitHub user is notified.
  { echo "### ${gate%%.*}"; echo; sed -e "s|$root/||g" -e "s|$HOME|~|g" -e $'s/@/@\\u200b/g' "$review" | head -c 60000; } |
    gh pr comment "$branch" --body-file - >/dev/null
  mv "$review" "${review%.md}.posted"
done
if [ -n "$open" ]; then echo "OPENED $task"; exit; fi
for gate in "${gates[@]}"; do require "$gate"; done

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
