#!/usr/bin/env bash
# Self-check for ship.sh: real git repos, fake gh. Run with `make test-harness`.
set -euo pipefail
ship=$(cd "$(dirname "$0")" && pwd)/ship.sh
tmp=$(mktemp -d "${TMPDIR:-/tmp}/ship.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export GIT_CONFIG_GLOBAL=$tmp/gitconfig SHIP_POLL_SECONDS=0
git config --file "$GIT_CONFIG_GLOBAL" user.name t
git config --file "$GIT_CONFIG_GLOBAL" user.email t@example.com
git config --file "$GIT_CONFIG_GLOBAL" init.defaultBranch main

mkdir "$tmp/bin"
cat > "$tmp/bin/gh" <<'GH'
#!/usr/bin/env bash
case "$1 $2" in
  "pr list") echo "${FAKE_PRS:-0}" ;;
  "pr ready") echo ready >> "$GH_LOG" ;;
  "pr create") echo created >> "$GH_LOG" ;;
  "pr comment") cat >> "$GH_LOG" ;;
  "pr view") echo "${FAKE_CHECKS:-0}" ;;
  "pr checks") exit "${FAKE_CI_EXIT:-0}" ;;
  "pr merge") git push --quiet origin "$3:main" ;;
  *) echo "unexpected gh $*" >&2; exit 9 ;;
esac
GH
chmod +x "$tmp/bin/gh"
export PATH=$tmp/bin:$PATH GH_LOG=$tmp/gh.log

setup() {
  rm -rf "$tmp/origin" "$tmp/repo"
  git init -q --bare "$tmp/origin"
  git init -q "$tmp/repo"
  cd "$tmp/repo"
  git remote add origin "$tmp/origin"
  mkdir -p app/scripts app/tests infra
  cp "$ship" app/scripts/
  echo .loop/ > app/.gitignore
  printf 'def test_a():\n    assert True\n\n\ndef test_b():\n    assert True\n' > app/tests/test_a.py
  git add . && git commit -qm init && git push -q origin main
  git switch -qc feat/x
  cd app
  echo 'x = 1' > code.py
  git add . && git commit -qm feat
}
pass() {
  mkdir -p .loop
  for gate in check reviewer-code reviewer-security; do echo PASS > ".loop/$gate.$(git rev-parse HEAD:./)"; done
}
commit() { git add -A .. && git commit -qm change; }
run() { ./scripts/ship.sh "feat: x" 001/1 2>&1; }
refuses() {
  if out=$(run); then echo "FAIL: shipped, expected refusal: $1"; exit 1; fi
  grep -q "$1" <<<"$out" || { echo "FAIL: expected '$1', got: $out"; exit 1; }
}

setup; pass; run | grep -q "SHIPPED 001/1" || { echo "FAIL: happy path"; exit 1; }
[ "$(git show origin/main:app/code.py)" = "x = 1" ] || { echo "FAIL: not merged"; exit 1; }
setup; pass; echo y > new.py; refuses "uncommitted changes"
setup; refuses "no check result"
setup; pass; rm .loop/reviewer-security.*; refuses "no reviewer-security result"
setup; pass; echo FAIL > ".loop/reviewer-code.$(git rev-parse HEAD:./)"; refuses "reviewer-code result is FAIL"
setup; pass; echo 'x = 2' > code.py; commit; refuses "no check result"
setup; echo x > ../infra/x; commit; pass; refuses "outside app/"
setup; echo '# x' >> scripts/ship.sh; commit; pass; refuses "harness changed"
setup; echo x > Dockerfile; commit; pass; refuses "written by hand"
setup; git rm -q tests/test_a.py; commit; pass; refuses "test files deleted"
setup; printf 'def test_a():\n    assert True\n' > tests/test_a.py; commit; pass; refuses "tests were removed"
setup; printf '\n\n@pytest.mark.skip\ndef test_c():\n    pass\n' >> tests/test_a.py; commit; pass; refuses "suppressed check"

setup; mkdir web; echo x > web/a.css; commit; pass; refuses "no reviewer-design result"
echo PASS > ".loop/reviewer-design.$(git rev-parse HEAD:./)"; run | grep -q SHIPPED || { echo "FAIL: web change"; exit 1; }
setup; mkdir web; echo '/* impeccable-disable */' > web/a.css; commit; pass; refuses "suppressed check"
setup; mkdir -p .claude/skills/new; echo x > .claude/skills/new/SKILL.md; commit; pass
run | grep -q SHIPPED || { echo "FAIL: new skill"; exit 1; }
git switch -qc feat/y; echo y > .claude/skills/new/SKILL.md; commit; pass; refuses "harness changed"

# the PR opens before review, and reviews are posted even when they fail
setup; pass; rm .loop/reviewer-*; : > "$GH_LOG"
./scripts/ship.sh --open "feat: x" 001/1 2>&1 | grep -q "OPENED 001/1" || { echo "FAIL: open"; exit 1; }
grep -q created "$GH_LOG" || { echo "FAIL: no PR"; exit 1; }
[ "$(git rev-parse origin/main)" != "$(git rev-parse HEAD)" ] || { echo "FAIL: --open merged"; exit 1; }
tree=$(git rev-parse HEAD:./)
echo FAIL > ".loop/reviewer-code.$tree"; echo PASS > ".loop/reviewer-security.$tree"
printf '%s\n' "<!-- feat/x -->" "BLOCKING $(git rev-parse --show-toplevel)/app/code.py:1: bug, see @someone" > ".loop/reviewer-code.$tree.md"
refuses "reviewer-code result is FAIL"
grep -q "^BLOCKING app/code.py:1: bug" "$GH_LOG" || { echo "FAIL: review not posted"; exit 1; }
if grep -q "@someone" "$GH_LOG"; then echo "FAIL: comment notifies a user"; exit 1; fi
refuses "reviewer-code result is FAIL"
[ "$(grep -c BLOCKING "$GH_LOG")" = 1 ] || { echo "FAIL: posted twice"; exit 1; }
# a FAIL that went straight to a fix is posted when the fix is pushed; other branches' reviews are not
printf '%s\n' "<!-- feat/x -->" "EARLIER" > .loop/reviewer-design.old.md
printf '%s\n' "<!-- feat/other -->" "FOREIGN" > .loop/reviewer-design.other.md
echo 'x = 3' > code.py; commit; echo PASS > ".loop/check.$(git rev-parse HEAD:./)"
./scripts/ship.sh --open "feat: x" 001/1 >/dev/null 2>&1
grep -q EARLIER "$GH_LOG" || { echo "FAIL: earlier review not posted"; exit 1; }
if grep -q FOREIGN "$GH_LOG"; then echo "FAIL: posted another branch's review"; exit 1; fi
setup; rm -rf .loop; if out=$(./scripts/ship.sh --open "feat: x" 001/1 2>&1); then echo "FAIL: opened unchecked"; exit 1; fi

setup; pass; : > "$GH_LOG"; FAKE_PRS=1 run | grep -q SHIPPED || { echo "FAIL: parked PR"; exit 1; }
grep -q ready "$GH_LOG" || { echo "FAIL: draft not reopened"; exit 1; }

# main moves on: platform-only commits keep verdicts valid after a rebase
setup; pass; git switch -q main; echo x > ../infra/x; commit; git push -q origin main; git switch -q feat/x
run | grep -q SHIPPED || { echo "FAIL: rebase over platform change"; exit 1; }

# main changes the harness or app: the branch is rebased, and the old results no longer count
on_main() { git switch -q main; eval "$1"; commit; git push -q origin main; git switch -q feat/x; }
setup; pass; on_main "echo '# new' >> scripts/ship.sh"; refuses "no check result"
git merge-base --is-ancestor origin/main HEAD || { echo "FAIL: not rebased"; exit 1; }
setup; on_main "echo 'x = 9' > code.py"; pass; before=$(git rev-parse HEAD); refuses "conflicts with main"
[ "$(git rev-parse HEAD)" = "$before" ] && [ -z "$(git status --porcelain)" ] || { echo "FAIL: conflict left a mess"; exit 1; }

setup; on_main "echo '# new' >> scripts/ship.sh"; git switch -q main
./scripts/ship.sh --sync feat/x | grep -q "on feat/x" && grep -q "# new" scripts/ship.sh && [ -f code.py ] || { echo "FAIL: sync"; exit 1; }
./scripts/ship.sh --sync feat/new >/dev/null && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "FAIL: sync new branch"; exit 1; }
if ./scripts/ship.sh --sync main 2>/dev/null; then echo "FAIL: synced main"; exit 1; fi

with_workflow() {
  setup; git switch -q main; mkdir -p ../.github/workflows; echo x > ../.github/workflows/ci.yml
  commit; git push -q origin main; git switch -q feat/x; git rebase -q main; pass
}
with_workflow; refuses "no check started"
with_workflow; FAKE_CHECKS=1 FAKE_CI_EXIT=1 refuses "CI failed"
with_workflow; FAKE_CHECKS=1 run | grep -q SHIPPED || { echo "FAIL: green CI"; exit 1; }
echo "ship ok"
