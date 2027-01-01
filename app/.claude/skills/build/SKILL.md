---
name: build
description: Build one spec from idea to merged pull requests with the agent team.
argument-hint: <feature idea or spec number>
disable-model-invocation: true
---
Build this: $ARGUMENTS

Load the `caveman` and `ponytail` skills first.

You are the orchestrator. Delegate all specs, tests, code and reviews to the agents. You run git, read results and decide what happens next. Never edit files yourself.

Nobody is watching. Never ask a question or wait for the owner: decide, record the decision, and go on. Start agents in the foreground and wait for their results, because ending your turn ends the run.

## Start

1. Stop with the reason if `git remote get-url origin` fails or `git status --porcelain .` prints anything.
2. Run `git fetch origin main`.
3. If the argument names an existing spec, use it. If it is an idea, a new spec is needed. If it is empty, take the first feature in `specs/000-shop.md` that is not finished. A feature is finished when its spec is on main and every task in it is merged. If all are finished, end with the line `ROADMAP DONE` and nothing after it.
4. Find finished tasks with `git log origin/main --grep "Spec: NNN/"`. Skip them.

## For each open task, in order

1. **Branch:** `./scripts/ship.sh --sync feat/NNN-T-slug`. It creates the branch from main, or continues one from an earlier run and brings it up to date. Never switch or rebase with git yourself: the sandbox blocks it when the harness has changed. If its PR is a parked draft, first send the review findings to `planner` to split or simplify the task, and keep the new tasks in the spec.
2. **Spec:** if there is none yet, send the idea to `planner` on this first branch. Then send the spec to `spec-griller` and its questions back to `planner`, until it passes or 3 rounds are done. Never start these two together: each needs the other's finished result. After round 3, continue with the open points in your report.
3. **Design:** for a frontend task, if `DESIGN.md` is missing or does not cover a screen in the task, send the spec to `ux-researcher`.
4. **Tests:** send the spec path and task number to `test-author`.
5. **Code:** send the same, plus the test report, to `backend-dev` or `frontend-dev`.
6. **Check:** run exactly `make check` from `app/` with a 10-minute timeout, in the foreground, with nothing else in the command. A hook records the pass.
7. **Open the PR:** `./scripts/ship.sh --open "<conventional commit title>" NNN/T`. Repeat it after every fix, so the PR shows the current code.
8. **Review:** start `reviewer-code` and `reviewer-security` in parallel, plus `reviewer-design` if `web/` changed. Give `reviewer-design` only the spec path, the task number and how to start the app, never the developer's reasoning. In later rounds, add its own earlier blocking findings, word for word. Commit nothing while they run.
9. **Merge or fix:** always run this, also when a verdict is FAIL, and before any fix: `./scripts/ship.sh "<same title>" NNN/T`. It posts the reviews on the PR and merges when every gate passed. If it refuses because of a verdict or CI, send the exact findings to the dev agent, or to `test-author` if the finding is about tests. Then repeat from step 6. All reviewers review again after any change. It also rebases the branch when main has moved. If it then reports a missing result, repeat from step 6. If it reports a conflict, merge `origin/main` into the branch, resolve it through the dev agent, and repeat from step 6.

Work on one task at a time. Give agents file paths and findings, not your own summary of the spec.

## Stop

Stop, turn an open PR into a draft with `./scripts/prs.sh park <number>`, and report when:

- a task has failed 3 fix rounds
- an agent says a spec or test is wrong, and `planner` or `test-author` cannot settle it from `000-shop.md` and the spec
- CI fails for a reason outside `app/`
- a gate itself seems broken. Never work around a gate.

When every task of the spec is merged, stop. Do not start another spec.

Report: the spec, each task with its PR link, the planner's decisions, `OWNER:` questions, skills that agents installed, the weakest part of each new screen, and anything the owner should look at.
