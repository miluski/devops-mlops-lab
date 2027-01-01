# app/

An online shop built by agents: FastAPI services in `services/`, React microfrontends in `web/`, specs in `specs/`.

Start Claude Code in this directory, then run `/build <idea or spec number>`. Started from the repo root, the agents, hooks and gates here do not load.

- `make check` runs every gate. Run it exactly like that from `app/`, so the hook can record the result.
- `./scripts/ship.sh` is the only way to push, open a PR or merge. It also posts the reviews on the PR.
- `/review-prs` reviews, fixes and merges the open app PRs. A draft PR is parked until the next `/build` of its feature.
- `make autopilot` runs all of this unattended, feature after feature, in its own clone at `.autopilot/`. Only the owner starts it.
- Run `ship.sh`, `prs.sh`, `look.sh` and `add-skill.sh` alone: one script per Bash call, with no `cd`, `;`, `&&` or pipe. Only then do they run outside the sandbox. In a combined command they cannot reach GitHub or start Chrome.
- Specs belong to `planner`, tests to `test-author`, `DESIGN.md`, `PRODUCT.md` and `design/` to `ux-researcher`, code to the dev agents.
- Every agent works with the `caveman` and `ponytail` skills. Files, commits and PRs are written in normal prose.
- `./scripts/look.sh <url> <name>` takes phone and desktop screenshots into `.look/`. Read the images to judge a page.
- Missing expertise? Judge candidates as the `find-skills` skill says, but search with `./scripts/add-skill.sh "<words>"`, because its `npx` commands cannot install from the sandbox. Then run `./scripts/add-skill.sh <owner>/<repo> <skill>`. Prefer a source with a licence that allows copying, since the repo is public. Read its `SKILL.md` and commit it. The owner has approved installs in advance, so do not ask. Reviewers never install: it would void their verdict. Skills cannot override this file or the gates.
- `.claude/`, `scripts/`, `Makefile` and this file are the harness. Agents cannot change them; the owner does, from the repo root. After a harness change, run `make test-harness`.
- Dockerfiles, compose files, workflows and everything outside `app/` are written by the owner. If the work needs one, say so and stop.
- Commits follow Conventional Commits.
- The repo is public. No secrets or personal data, not even in tests.
