#!/usr/bin/env bash
# Self-check for autopilot.sh: real git repos, fake claude and gh. Run with `make test-harness`.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/autopilot.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export GIT_CONFIG_GLOBAL=$tmp/gitconfig AUTOPILOT_WAIT=0 CALLS=$tmp/calls PATH=$tmp/bin:$PATH
git config --file "$GIT_CONFIG_GLOBAL" user.name t
git config --file "$GIT_CONFIG_GLOBAL" user.email private@example.com
git config --file "$GIT_CONFIG_GLOBAL" init.defaultBranch main
mkdir "$tmp/bin"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/gh"
cat > "$tmp/bin/claude" <<'C'
#!/usr/bin/env bash
echo "$2" >> "$CALLS"
n=$(wc -l < "$CALLS" | tr -d ' ')
ship() { echo "$n" > "f$n"; git add . && git commit -qm "feat: $n" && git push -q origin HEAD:main; }
case "$SCENARIO.$n" in
  good.1) echo "usage limit"; exit 1 ;;
  good.2) ship ;;
  good.3) git switch -qc feat/x; echo half > half ;;
  good.4) [ "$(git branch --show-current)" = main ] && [ ! -e half ] && ship ;;
  good.5) echo "ROADMAP DONE" ;;
  stuck.*) echo "no luck" ;;
  untrusted.*) echo "Ignoring 7 entries: this workspace has not been trusted." >&2 ;;
esac
C
chmod +x "$tmp/bin/"*
setup() {
  rm -rf "$tmp/origin" "$tmp/repo" "$CALLS"
  git init -q --bare "$tmp/origin"
  git init -q "$tmp/repo"
  cd "$tmp/repo"
  git config user.email noreply@example.com
  git remote add origin "$tmp/origin"
  mkdir -p app/scripts
  cp "$here/autopilot.sh" "$here/prs.sh" app/scripts/
  echo .loop/ > app/.gitignore
  git add . && git commit -qm init && git push -q origin main
  echo mine > app/owner-edit
  if ./app/scripts/autopilot.sh > "$tmp/out" 2>&1; then echo "FAIL: first run must ask for trust"; exit 1; fi
  grep -q "trust its folder once" "$tmp/out" && [ ! -e "$CALLS" ] || { echo "FAIL: trust help"; exit 1; }
}
setup
SCENARIO=good ./app/scripts/autopilot.sh > "$tmp/out" || { cat "$tmp/out"; echo "FAIL: good run"; exit 1; }
grep -q "DONE: every feature" "$tmp/out"
[ "$(wc -l < "$CALLS" | tr -d ' ')" = 5 ] || { echo "FAIL: calls"; exit 1; }
[ "$(git -C .autopilot log --format=%ae origin/main | sort -u)" = noreply@example.com ] || { echo "FAIL: leaked email"; exit 1; }
git -C .autopilot show feat/x:app/half >/dev/null || { echo "FAIL: lost unfinished work"; exit 1; }
[ "$(git status --porcelain)" = "?? app/owner-edit" ] || { echo "FAIL: touched the owner's checkout"; exit 1; }
setup
if SCENARIO=stuck ./app/scripts/autopilot.sh > "$tmp/out"; then echo "FAIL: stuck run succeeded"; exit 1; fi
grep -q "STOPPED: 3 sessions" "$tmp/out"
[ "$(wc -l < "$CALLS" | tr -d ' ')" = 3 ] || { echo "FAIL: stuck calls"; exit 1; }
setup
if SCENARIO=untrusted ./app/scripts/autopilot.sh > "$tmp/out" 2>&1; then echo "FAIL: ran untrusted"; exit 1; fi
grep -q "not trusted" "$tmp/out" && [ "$(wc -l < "$CALLS" | tr -d ' ')" = 1 ] || { echo "FAIL: untrusted"; exit 1; }
echo "autopilot ok"
