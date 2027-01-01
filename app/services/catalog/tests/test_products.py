from pathlib import Path
from typing import Any

import pytest
from conftest import PRODUCTS, Start, all_products, rewrite_text
from fastapi.testclient import TestClient


def listing(client: TestClient, **params: str | int) -> dict[str, Any]:
    response = client.get(PRODUCTS, params=params)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def matching_ids(client: TestClient, **params: str | int) -> list[str]:
    """Ids on all pages, checking that `total` agrees with them."""
    first = listing(client, **params)
    items = list(first["items"])
    for page in (2, 3):
        items += listing(client, **params, page=page)["items"]
    assert first["total"] == len(items)
    return [item["id"] for item in items]


def has_words(product: dict[str, Any], query: str) -> bool:
    name, description = product["name"].lower(), product["description"].lower()
    return all(word in name or word in description for word in query.lower().split())


def test_ac3_first_page_has_the_first_12_products_by_name(client: TestClient) -> None:
    body = listing(client)
    assert (body["total"], body["page"], body["page_size"]) == (30, 1, 12)
    assert len(body["items"]) == 12
    for item in body["items"]:
        assert {"id", "name", "price_cents", "category"} <= set(item)
        assert set(item["category"]) == {"id", "name"}
    names = [p["name"] for p in all_products(client)]
    assert names in (sorted(names), sorted(names, key=str.casefold))
    assert [i["name"] for i in body["items"]] == names[:12]


def test_ac3_pages_hold_every_product_once_and_the_last_has_6(
    client: TestClient,
) -> None:
    pages = [listing(client, page=n) for n in (1, 2, 3)]
    assert [len(p["items"]) for p in pages] == [12, 12, 6]
    assert [p["page"] for p in pages] == [1, 2, 3]
    assert len({i["id"] for p in pages for i in p["items"]}) == 30


def test_ac3_page_size_cannot_be_changed(client: TestClient) -> None:
    body = listing(client, page_size=30)
    assert (len(body["items"]), body["page_size"]) == (12, 12)


def test_ac3_equal_names_are_ordered_by_id(start: Start, database: Path) -> None:
    with start() as client:
        products = all_products(client)
    # Give the larger id the name first, so that storage order alone is less likely to pass.
    low, high = sorted(products[:2], key=lambda p: str(p["id"]))
    for product in (high, low):
        rewrite_text(database, product["name"], "0 Same Name")

    with start() as client:
        items = listing(client)["items"]
    assert [i["id"] for i in items[:2]] == [low["id"], high["id"]]


@pytest.mark.parametrize("page", [4, 1000])
def test_ac4_page_past_the_end_is_empty_with_true_total(
    client: TestClient, page: int
) -> None:
    body = listing(client, page=page)
    assert body == {"items": [], "total": 30, "page": page, "page_size": 12}


def test_ac5_every_word_must_be_in_name_or_description(client: TestClient) -> None:
    products = all_products(client)
    for product in products:
        # Part of a name word plus a description word, in changed case.
        query = f"{product['name'].split()[0][:4].upper()}  {product['description'].split()[-1]}"
        expected = [p["id"] for p in products if has_words(p, query)]
        assert product["id"] in expected
        assert matching_ids(client, q=query) == expected, query


def test_ac5_one_missing_word_excludes_the_product(client: TestClient) -> None:
    name = all_products(client)[0]["name"]
    assert matching_ids(client, q=f"{name} zzzzqqq") == []


@pytest.mark.parametrize("query", ["%", "_", "a%", "a_", "%%"])
def test_ac5_percent_and_underscore_match_only_themselves(
    client: TestClient, query: str
) -> None:
    expected = [p["id"] for p in all_products(client) if has_words(p, query)]
    assert matching_ids(client, q=query) == expected


@pytest.mark.parametrize("query", ["", "     "])
def test_ac5_blank_q_means_no_search(client: TestClient, query: str) -> None:
    assert listing(client, q=query)["total"] == 30


def test_ac6_all_filters_apply_together(client: TestClient) -> None:
    products = all_products(client)
    for category in {p["category"]["id"] for p in products}:
        prices = sorted(
            p["price_cents"] for p in products if p["category"]["id"] == category
        )
        low, high = prices[1], prices[-2]
        for query in ("a", "e"):
            expected = [
                p["id"]
                for p in products
                if p["category"]["id"] == category
                and low <= p["price_cents"] <= high
                and has_words(p, query)
            ]
            found = matching_ids(
                client, category=category, min_price=low, max_price=high, q=query
            )
            assert found == expected, (category, low, high, query)


def test_ac6_each_filter_works_alone(client: TestClient) -> None:
    products = all_products(client)
    category = products[0]["category"]["id"]
    middle = sorted(p["price_cents"] for p in products)[15]
    assert matching_ids(client, category=category) == [
        p["id"] for p in products if p["category"]["id"] == category
    ]
    assert matching_ids(client, min_price=middle) == [
        p["id"] for p in products if p["price_cents"] >= middle
    ]
    assert matching_ids(client, max_price=middle) == [
        p["id"] for p in products if p["price_cents"] <= middle
    ]


def test_ac6_product_priced_exactly_at_both_limits_is_included(
    client: TestClient,
) -> None:
    product = all_products(client)[0]
    price = product["price_cents"]
    assert product["id"] in matching_ids(client, min_price=price, max_price=price)


@pytest.mark.parametrize(
    "params",
    [
        {"q": "zzzzqqq"},
        {"category": "no-such-category"},
        {"min_price": 1000000, "max_price": 0},
    ],
)
def test_ac7_no_match_is_an_empty_result(
    client: TestClient, params: dict[str, str | int]
) -> None:
    body = listing(client, **params)
    assert (body["items"], body["total"]) == ([], 0)


@pytest.mark.parametrize(
    ("param", "value"),
    [
        ("page", "0"),
        ("page", "1001"),
        ("page", "abc"),
        ("min_price", "-1"),
        ("min_price", "1000001"),
        ("min_price", "12.5"),
        ("max_price", "-1"),
        ("max_price", "1000001"),
        ("max_price", "abc"),
        ("q", "a" * 101),
        ("q", f"  {'a' * 101}  "),
    ],
)
def test_ac8_parameter_outside_its_rule_is_422_and_named(
    client: TestClient, param: str, value: str
) -> None:
    response = client.get(PRODUCTS, params={param: value})
    assert response.status_code == 422
    assert any(param in error["loc"] for error in response.json()["detail"])


@pytest.mark.parametrize(
    "params",
    [
        {"q": f"     {'a' * 100}     "},
        {"q": " " * 101},
        {"page": 1000},
        {"min_price": 0, "max_price": 0},
        {"min_price": 1000000, "max_price": 1000000},
    ],
)
def test_ac8_values_at_the_limits_are_accepted(
    client: TestClient, params: dict[str, str | int]
) -> None:
    assert client.get(PRODUCTS, params=params).status_code == 200


def test_ac9_known_id_returns_the_product_with_description(client: TestClient) -> None:
    item = listing(client)["items"][3]
    response = client.get(f"{PRODUCTS}/{item['id']}")
    assert response.status_code == 200
    product = response.json()
    assert product.pop("description").strip()
    assert product == item


def test_ac9_unknown_id_returns_404(client: TestClient) -> None:
    known = listing(client)["items"][0]["id"]
    assert client.get(f"{PRODUCTS}/{known}").status_code == 200
    response = client.get(f"{PRODUCTS}/no-such-product")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_ac10_categories_are_the_5_in_name_order(client: TestClient) -> None:
    response = client.get("/api/catalog/categories")
    assert response.status_code == 200
    items = response.json()["items"]
    assert len({c["id"] for c in items}) == 5
    assert all(set(c) == {"id", "name"} for c in items)
    names = [c["name"] for c in items]
    assert names in (sorted(names), sorted(names, key=str.casefold))
