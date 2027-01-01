# app/

An online shop built by agents: FastAPI services in `services/`, React microfrontends in `web/`, specs in `specs/`.

Start Claude Code in this directory, then run `/build <idea or spec number>`. Started from the repo root, the agents, hooks and gates here do not load.

- `make check` runs every gate. Run it exactly like that from `app/`, so the hook can record the result.
- `./scripts/ship.sh` is the only way to push or merge.
- Specs belong to `planner`, tests to `test-author`, code to the dev agents.
- `.claude/`, `scripts/`, `Makefile` and this file are the harness. Agents cannot change them; the owner does, from the repo root. After a harness change, run `make test-harness`.
- Dockerfiles, compose files, workflows and everything outside `app/` are written by the owner. If the work needs one, say so and stop.
- Commits follow Conventional Commits.
- The repo is public. No secrets or personal data, not even in tests.
