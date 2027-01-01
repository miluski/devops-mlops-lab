---
name: python-service
description: Layout and conventions for a FastAPI service in app/services. Use when creating or changing a backend service.
---
# Python service

```text
services/<name>/
  pyproject.toml   uv project, requires-python >=3.13, src layout with a build system
  uv.lock          committed
  README.md        what it does, how to run it, port, every environment variable
  src/<name>/      main.py (app), api.py (routes), domain.py (rules), db.py (storage), settings.py
  tests/
```

- Create with `uv init --package --python 3.13 services/<name>`, add packages with `uv add`. Dev group: pytest, pytest-cov, mypy, ruff, httpx2 (for `TestClient`).
- Commit `uv.lock`. `make check` installs with `--locked`.
- Keep business rules in `domain.py`, free of FastAPI and SQLAlchemy imports. Split files only when they get hard to read.
- Validate input with Pydantic models. Use `Annotated[T, Depends(...)]` for dependencies.
- Money is an integer number of cents. Times are timezone-aware UTC.
- Configuration comes from environment variables through `settings.py`. Secrets have no default value.
- Each service owns its data. Storage is SQLAlchemy on `DATABASE_URL`, with SQLite as the local default. Services talk over HTTP, never through each other's tables.
- Calls to other services have a timeout and a defined behavior when the other side is down.
- Log to stdout. Never log tokens, passwords or personal data.
- Lists are paginated with a maximum page size.
