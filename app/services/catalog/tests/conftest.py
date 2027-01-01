import sqlite3
import sys
from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager, contextmanager
from importlib import import_module
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

Start = Callable[[], AbstractContextManager[TestClient]]
PRODUCTS = "/api/catalog/products"


@pytest.fixture
def database(tmp_path: Path) -> Path:
    return tmp_path / "catalog.db"


@pytest.fixture
def start(database: Path, monkeypatch: pytest.MonkeyPatch) -> Start:
    """Start the service `catalog.main:app` on this test's database, like a new process."""
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{database}")

    @contextmanager
    def run() -> Iterator[TestClient]:
        for name in [
            m for m in sys.modules if m == "catalog" or m.startswith("catalog.")
        ]:
            del sys.modules[name]
        with TestClient(import_module("catalog.main").app) as client:
            yield client

    return run


@pytest.fixture
def client(start: Start) -> Iterator[TestClient]:
    with start() as running:
        yield running


def all_products(client: TestClient) -> list[dict[str, Any]]:
    """Every product with its description, in list order."""
    items: list[dict[str, Any]] = []
    for page in (1, 2, 3):
        items += client.get(PRODUCTS, params={"page": page}).json()["items"]
    return [client.get(f"{PRODUCTS}/{item['id']}").json() for item in items]


def rewrite_text(database: Path, old: str, new: str | None) -> None:
    """Change (or, with None, delete) stored rows holding `old`, without knowing the schema."""
    connection = sqlite3.connect(database)
    with connection:
        tables = connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table'"
        ).fetchall()
        for (table,) in tables:
            for column in connection.execute(
                f'PRAGMA table_info("{table}")'
            ).fetchall():
                where = f'WHERE "{column[1]}" = ?'
                if new is None:
                    connection.execute(f'DELETE FROM "{table}" {where}', (old,))
                else:
                    connection.execute(
                        f'UPDATE "{table}" SET "{column[1]}" = ? {where}', (new, old)
                    )
    connection.close()
