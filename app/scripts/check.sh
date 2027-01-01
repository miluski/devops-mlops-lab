#!/usr/bin/env bash
# All quality gates. Strictness is passed on the command line so a service cannot relax it in its own config.
set -euo pipefail
shopt -s nullglob
cd "$(dirname "$0")/.."

for dir in services/*/; do
  echo "== $dir"
  (
    cd "$dir"
    uv sync --locked --quiet
    uv run ruff format --isolated --check .
    uv run ruff check --isolated --target-version py313 --select E,F,I,B,UP,S --ignore E501 \
      --per-file-ignores 'tests/**:S' .
    uv run mypy --strict src tests
    uv run pytest -q --cov=src --cov-branch --cov-config=/dev/null --cov-fail-under=80
  )
done

for dir in web/*/; do
  echo "== $dir"
  (
    cd "$dir"
    pnpm install --frozen-lockfile --silent
    pnpm exec eslint . --max-warnings 0
    pnpm exec tsc -b --noEmit
    pnpm exec vitest run
    ../../.claude/skills/impeccable/scripts/impeccable detect --no-config src
    pnpm run build
  )
done

echo "== secrets"
range=HEAD
if git rev-parse --verify --quiet origin/main >/dev/null; then range=origin/main..HEAD; fi
git log -1 "$range" >/dev/null  # gitleaks exits 0 when the range is invalid
gitleaks git --no-banner --redact --log-opts="$range" .

echo "CHECK PASSED"
