# catalog

Read-only product catalog of the shop. Port 8001.

## Run

```sh
uv run uvicorn catalog.main:app --port 8001
```

Tables and seed data are created at startup when there are no products. Changed seed data does not update an existing database; delete the local file instead. Start one instance first on an empty database.

## Environment

| Variable | Meaning | Default |
|---|---|---|
| `DATABASE_URL` | SQLAlchemy database URL | `sqlite:///catalog.db` |

## API

All under `/api/catalog`: `/products`, `/products/{id}`, `/categories`, `/images/{id}.svg`. Pictures are committed in `src/catalog/pictures/`. See `specs/001-browse-catalog.md`.
