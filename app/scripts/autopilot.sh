#!/usr/bin/env bash
# Build the whole roadmap unattended: one fresh Claude session per feature, until everything is merged.
# Works in its own clone, .autopilot/, so the owner's checkout is never touched.
# Usage: ./scripts/autopilot.sh     Stop with Ctrl-C; running it again resumes.
set -euo pipefail

MAX_IDLE=3        # sessions in a row that merge nothing
MAX_ERRORS=100    # failed sessions in a row, such as usage limits; about a day at the default wait
SESSION_SECONDS=21600

log() { echo "$(date '+%F %T') $*" | tee -a .loop/autopilot.log; }

enter_clone() {
  local root clone exclude new=
  root=$(git rev-parse --show-toplevel)
  clone=$root/.autopilot
  if [ ! -d "$clone/.git" ]; then
    git clone --quiet "$(git remote get-url origin)" "$clone"
    new=1
    exclude=$(git rev-parse --path-format=absolute --git-path info/exclude)
    grep -qx '/.autopilot/' "$exclude" 2>/dev/null || echo '/.autopilot/' >> "$exclude"
  fi
  # The clone does not inherit repo-local identity, and the global email may be private.
  git -C "$clone" config user.name "$(git config user.name)"
  git -C "$clone" config user.email "$(git config user.email)"
  cd "$clone/app"
  if [ -n "$new" ]; then trust_help; exit 2; fi
}

# Claude ignores the project's allow list until the owner has trusted the folder.
trust_help() {
  echo "autopilot: trust its folder once, then start autopilot again:" >&2
  echo "  cd '$PWD' && claude      # accept the trust prompt, then /exit" >&2
}

lock() {
  mkdir -p .loop
  if [ -f .loop/autopilot.pid ] && kill -0 "$(cat .loop/autopilot.pid)" 2>/dev/null; then
    echo "autopilot: already running" >&2
    exit 1
  fi
  echo $$ > .loop/autopilot.pid
  trap 'rm -f .loop/autopilot.pid' EXIT
}

# Keep what an interrupted session left behind, then start from current main.
reset_to_main() {
  if [ -n "$(git status --porcelain)" ]; then
    [ "$(git branch --show-current)" != main ] || git switch --quiet -c "feat/recovered-$(date +%s)"
    git add -A
    git commit --quiet -m "chore: save unfinished work"
  fi
  git switch --quiet main
  git pull --quiet --ff-only origin main
}

session() {
  perl -e 'alarm shift; exec @ARGV or die "exec: $!"' "$SESSION_SECONDS" \
    claude -p "$1" --permission-mode acceptEdits </dev/null >.loop/last-session.txt 2>&1
}

untrusted() { grep -q 'this workspace has not been trusted' .loop/last-session.txt; }

main() {
  cd "$(dirname "$0")/.."
  enter_clone
  lock
  local idle=0 errors=0 before prompt
  while true; do
    if ! reset_to_main; then
      log "cannot update main, retrying"
      errors=$((errors + 1))
      [ "$errors" -lt "$MAX_ERRORS" ] || { log "STOPPED: main could not be updated"; exit 1; }
      sleep "${AUTOPILOT_WAIT:-900}"
      continue
    fi
    before=$(git rev-parse HEAD)
    prompt=/build
    if [ "$idle" = 0 ] && [ -n "$(./scripts/prs.sh list)" ]; then prompt=/review-prs; fi
    log "start $prompt"
    if ! session "$prompt"; then
      if untrusted; then trust_help; log "STOPPED: folder is not trusted"; exit 2; fi
      errors=$((errors + 1))
      log "session failed ($errors): $(tail -n 1 .loop/last-session.txt)"
      [ "$errors" -lt "$MAX_ERRORS" ] || { log "STOPPED: too many failed sessions"; exit 1; }
      sleep "${AUTOPILOT_WAIT:-900}"
      continue
    fi
    if untrusted; then trust_help; log "STOPPED: folder is not trusted"; exit 2; fi
    errors=0
    cat .loop/last-session.txt >> .loop/autopilot.log
    if [ "$prompt" = /build ] && grep -qx 'ROADMAP DONE' .loop/last-session.txt; then log "DONE: every feature is merged"; exit 0; fi
    git fetch --quiet origin main
    if [ "$(git rev-parse origin/main)" != "$before" ]; then
      idle=0
      log "merged: $(git log --format=%s "$before..origin/main" | tr '\n' ';')"
    else
      idle=$((idle + 1))
      log "nothing merged ($idle of $MAX_IDLE)"
      [ "$idle" -lt "$MAX_IDLE" ] || { log "STOPPED: $MAX_IDLE sessions in a row merged nothing. See .autopilot/app/.loop/autopilot.log"; exit 1; }
    fi
  done
}

main "$@"; exit
