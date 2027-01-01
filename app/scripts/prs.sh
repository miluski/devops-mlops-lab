#!/usr/bin/env bash
# Open PRs the agents may review, fix and merge. Runs outside the sandbox for the GitHub login.
# The repo is public: only PRs from this repo, by its owner, limited to app/ and not touching the gates, are listed.
# Usage: ./scripts/prs.sh list | checkout <number> | park <number>
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "prs: $*" >&2; exit 1; }

list() {
  gh pr list --author @me --base main --limit 50 --json number,title,headRefName,isDraft,isCrossRepository,body,files --jq '
    .[] | select((.isDraft or .isCrossRepository) | not)
    | select(all(.files[].path; startswith("app/")
        and (test("^app/(scripts/|Makefile$|CLAUDE\\.md$)") | not)
        and ((startswith("app/.claude/") | not) or startswith("app/.claude/skills/"))))
    | [.number, .headRefName, ((.body | capture("Spec: (?<t>[0-9]{3}/[0-9]+)").t) // "none"), .title] | @tsv'
}

case "${1:-}" in
  list) list ;;
  checkout)
    [[ ${2:-} =~ ^[0-9]+$ ]] || die "usage: prs.sh checkout <number>"
    [ -z "$(git status --porcelain .)" ] || die "app/ has uncommitted changes"
    branch=$(list | awk -F '\t' -v n="$2" '$1 == n { print $2 }')
    [ -n "$branch" ] || die "PR $2 is not one the agents may handle"
    git fetch --quiet origin main "$branch"
    if git show-ref --quiet --verify "refs/heads/$branch"; then
      git switch --quiet "$branch"
      git merge --quiet --ff-only "origin/$branch"
    else
      git switch --quiet --no-track -c "$branch" "origin/$branch"
    fi
    echo "on $branch"
    ;;
  park)
    [[ ${2:-} =~ ^[0-9]+$ ]] || die "usage: prs.sh park <number>"
    gh pr ready "$2" --undo
    ;;
  *) die "usage: prs.sh list | checkout <number> | park <number>" ;;
esac
