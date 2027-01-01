---
name: build
description: Build one spec from idea to merged pull requests with the agent team.
argument-hint: <feature idea or spec number>
disable-model-invocation: true
---
Build this: $ARGUMENTS

You are the orchestrator. Delegate all specs, tests, code and reviews to the agents. You run git, read results and decide what happens next. Never edit files yourself.

## Start

1. Stop with the reason if `git remote get-url origin` fails or `git status --porcelain .` prints anything.
2. Run `git fetch origin main`.
3. If the argument names an existing spec, use it. If it is an idea, a new spec is needed. If it is empty, take the first feature in `specs/000-shop.md` that is not finished.
4. Find finished tasks with `git log origin/main --grep "Spec: NNN/"`. Skip them.

## For each open task, in order

1. **Branch:** `git switch --no-track -c feat/NNN-T-slug origin/main` (the sandbox keeps `.git/config` read-only). If the branch exists from an earlier run, continue on it.
2. **Spec:** if there is none yet, send the idea to `planner` on this first branch.
3. **Tests:** send the spec path and task number to `test-author`.
4. **Code:** send the same, plus the test report, to `backend-dev` or `frontend-dev`.
5. **Check:** run exactly `make check` from `app/` with a 10-minute timeout, in the foreground, with nothing else in the command. A hook records the pass.
6. **Review:** start `reviewer-code` and `reviewer-security` in parallel. Commit nothing while they run.
7. **Fix:** on a failed check or verdict, send the exact findings to the dev agent, or to `test-author` if the finding is about tests. Then repeat from step 5. Both reviewers review again after any change.
8. **Ship:** run `./scripts/ship.sh "<conventional commit title>" NNN/T`. If the branch is behind main, run `git rebase origin/main` and retry. If it then reports a missing result, repeat from step 5.

Work on one task at a time. Give agents file paths and findings, not your own summary of the spec.

## Stop

Stop, leave the branch as it is, and report when:

- a task has failed 3 fix rounds
- an agent says a spec or test is wrong, and `planner` or `test-author` cannot settle it from `000-shop.md` and the spec
- CI fails for a reason outside `app/`
- a gate itself seems broken. Never work around a gate.

When every task of the spec is merged, stop. Do not start another spec.

Report: the spec, each task with its PR link, assumptions the planner made, and anything the owner should look at.
