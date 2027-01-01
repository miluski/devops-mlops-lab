from collections import Counter
from pathlib import Path
from typing import Any

from conftest import PRODUCTS, Start, all_products, rewrite_text
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.engine import Engine


def assert_full_seed(client: TestClient) -> None:
    assert client.get(PRODUCTS).json()["total"] == 30
    products = all_products(client)
    assert len({p["id"] for p in products}) == 30
    categories = client.get("/api/catalog/categories").json()["items"]
    assert sorted(c["name"].lower() for c in categories) == [
        "calendars",
        "cards",
        "notebooks",
        "prints",
        "wrapping paper",
    ]
    per_category = Counter(p["category"]["id"] for p in products)
    assert set(per_category) == {c["id"] for c in categories}
    assert min(per_category.values()) >= 4
    for product in products:
        assert product["name"].strip() and product["name"].isascii()
        assert product["description"].strip() and product["description"].isascii()
        assert type(product["price_cents"]) is int and product["price_cents"] > 0


def test_ac1_empty_database_is_seeded_at_start(client: TestClient) -> None:
    assert_full_seed(client)


def test_ac2_restart_keeps_changed_products(start: Start, database: Path) -> None:
    with start() as client:
        first = all_products(client)[0]
    rewrite_text(database, first["name"], "0 Edited By Hand")

    with start() as client:
        assert (
            client.get(f"{PRODUCTS}/{first['id']}").json()["name"] == "0 Edited By Hand"
        )
        assert client.get(PRODUCTS).json()["total"] == 30


def test_ac2_restart_adds_no_products(start: Start, database: Path) -> None:
    with start() as client:
        first = all_products(client)[0]
    rewrite_text(database, first["name"], None)

    with start() as client:
        assert client.get(PRODUCTS).json()["total"] == 29
        assert client.get(f"{PRODUCTS}/{first['id']}").status_code == 404


class Interrupted(Exception):
    pass


def start_failing_after_insert(start: Start, number: int) -> bool:
    """Start, raising right after the given INSERT statement. False if there are fewer."""
    seen = 0

    def interrupt(_conn: Any, _cursor: Any, statement: str, *_rest: Any) -> None:
        nonlocal seen
        if statement.lstrip().upper().startswith("INSERT"):
            seen += 1
            if seen == number:
                raise Interrupted

    event.listen(Engine, "after_cursor_execute", interrupt)
    try:
        with start():
            pass
    except Exception:
        if seen < number:
            raise
        return True
    finally:
        event.remove(Engine, "after_cursor_execute", interrupt)
    assert seen < number, "the start swallowed a failed insert"
    return False


def test_ac28_start_after_interrupted_seed_gives_the_full_seed(
    start: Start, database: Path
) -> None:
    number = 1
    # Interrupt at every insert in turn, so each partway point is covered.
    while True:
        database.unlink(missing_ok=True)
        if not start_failing_after_insert(start, number):
            break
        with start() as client:
            assert_full_seed(client)
        number += 1
    assert number > 1, "no INSERT seen through SQLAlchemy, so nothing was interrupted"
