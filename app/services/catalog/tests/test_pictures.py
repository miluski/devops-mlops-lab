"""AC11: product pictures, checked against the drawing rules in `DESIGN.md`.

What each picture depicts, its size class and its bounds are judged on rendered images.
"""

import re
import xml.etree.ElementTree as ET
from collections.abc import Iterator
from pathlib import Path

import pytest
from conftest import PRODUCTS, all_products
from fastapi.testclient import TestClient

IMAGES = "/api/catalog/images"
APP = Path(__file__).parents[3]
FINAL = sorted((APP / "design" / "pictures").glob("*.svg"))
SVG = "{http://www.w3.org/2000/svg}"
INK = "#1f1b3a"
PALETTE = {
    "#1f1b3a",
    "#3a3748",
    "#2a2836",
    "#fbf3e0",
    "#f6e8cc",
    "#e9dcc0",
    "#d9ccb0",
    "#d8392b",
    "#a62a22",
    "#b4452f",
    "#8a3122",
    "#ef7a34",
    "#c9592a",
    "#f4c22f",
    "#d3a01c",
    "#f2a0b5",
    "#d98199",
    "#1f6b4a",
    "#16503a",
    "#5fa35a",
    "#477f45",
    "#2a4bb0",
    "#1f3884",
    "#a9cdf3",
    "#7fabdd",
    "#b98a5a",
    "#9c7146",
    "#8b6239",
    "#cda173",
}
SHAPES = {"path", "rect", "circle", "ellipse", "line", "polyline", "polygon"}
FORBIDDEN = {
    "text",
    "style",
    "script",
    "image",
    "foreignObject",
    "linearGradient",
    "radialGradient",
    "filter",
    "pattern",
}


@pytest.fixture
def pictures(client: TestClient) -> dict[str, tuple[str, bytes]]:
    """Product id to (product name, picture as served from its `image_url`)."""
    served = {}
    for product in all_products(client):
        assert "image_url" in product, "product has no image_url"
        response = client.get(product["image_url"])
        assert response.status_code == 200, product["id"]
        assert response.headers["content-type"].split(";")[0] == "image/svg+xml"
        served[product["id"]] = (product["name"], response.content)
    assert len(served) == 30
    return served


def test_ac11_image_url_is_derived_from_the_id_in_list_and_detail(
    client: TestClient,
) -> None:
    for item in client.get(PRODUCTS).json()["items"]:
        expected = f"{IMAGES}/{item['id']}.svg"
        assert item.get("image_url") == expected
        assert client.get(f"{PRODUCTS}/{item['id']}").json()["image_url"] == expected


def test_ac11_every_image_url_returns_an_svg(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    for product_id, (_, content) in pictures.items():
        assert ET.fromstring(content).tag == f"{SVG}svg", product_id


def test_ac11_unknown_picture_returns_404(client: TestClient) -> None:
    known = client.get(PRODUCTS).json()["items"][0]["id"]
    assert client.get(f"{IMAGES}/{known}.svg").status_code == 200
    response = client.get(f"{IMAGES}/no-such-product.svg")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_ac11_no_two_pictures_are_the_same(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    drawings = set()
    for _, content in pictures.values():
        root = ET.fromstring(content)
        # Titles differ anyway, so compare only what is drawn.
        for title in root.findall(f"{SVG}title"):
            root.remove(title)
        drawings.add(re.sub(rb">\s+<", b"><", ET.tostring(root)).strip())
    assert len(drawings) == 30


def test_ac11_no_picture_has_a_script_or_an_outside_link(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    for product_id, (_, content) in pictures.items():
        assert b"<!DOCTYPE" not in content, product_id
        assert b"<?xml-stylesheet" not in content, product_id
        for element in ET.fromstring(content).iter():
            assert element.tag.split("}")[-1] not in {
                "script",
                "style",
                "image",
                "foreignObject",
            }, product_id
            for name, value in element.attrib.items():
                name = name.split("}")[-1].lower()
                assert not name.startswith("on"), (product_id, name)
                assert name not in {"href", "src", "style"}, (product_id, name)
                assert not re.search(r"url\(|//|javascript:", value, re.IGNORECASE), (
                    product_id
                )


def test_ac11_each_picture_has_the_frame_and_title_of_design_md(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    for product_id, (name, content) in pictures.items():
        root = ET.fromstring(content)
        assert len(content) <= 20 * 1024, product_id
        assert root.get("viewBox") == "0 0 400 400", product_id
        assert root.get("width") is None and root.get("height") is None, product_id
        assert len(root) > 1, product_id
        assert root[0].tag == f"{SVG}title", product_id
        assert root[0].text == name, product_id
        for element in root.iter():
            assert element.tag.split("}")[-1] not in FORBIDDEN, product_id
            assert not {"id", "filter", "mask"} & set(element.attrib), product_id


Paint = dict[str, str]


def shapes(element: ET.Element, inherited: Paint) -> Iterator[tuple[str, Paint]]:
    """Every shape with the paint it gets from itself and its groups."""
    paint = inherited | element.attrib
    for name in ("opacity", "fill-opacity", "stroke-opacity"):
        if name in element.attrib:
            assert float(element.attrib[name]) == 0.22, "only the shadow is see-through"
            paint["shadow"] = "yes"
    tag = element.tag.split("}")[-1]
    if tag in SHAPES:
        yield tag, paint
    for child in element:
        yield from shapes(child, paint)


def test_ac11_pictures_use_flat_design_colors_and_cast_a_shadow(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    for product_id, (_, content) in pictures.items():
        drawn = list(shapes(ET.fromstring(content), {}))
        for tag, paint in drawn:
            # An unset fill would paint SVG's default black.
            fill = paint.get("fill", "#000000").lower()
            stroke = paint.get("stroke", "none").lower()
            used = {fill, stroke} - {"none"}
            if tag == "line":
                used = {stroke} - {"none"}
            assert used <= ({INK} if "shadow" in paint else PALETTE), (product_id, used)
            if stroke != "none":
                assert float(paint.get("stroke-width", "1")) >= 4, product_id
        assert any("shadow" in paint for _, paint in drawn), product_id


def test_ac11_pictures_have_a_transparent_background(
    pictures: dict[str, tuple[str, bytes]],
) -> None:
    for product_id, (_, content) in pictures.items():
        for element in ET.fromstring(content).iter(f"{SVG}rect"):
            size = (element.get("width"), element.get("height"))
            assert size not in {("400", "400"), ("100%", "100%")}, product_id


def test_ac11_the_six_final_pictures_are_served_unchanged(client: TestClient) -> None:
    assert len(FINAL) == 6
    for final in FINAL:
        response = client.get(f"{IMAGES}/{final.name}")
        assert response.status_code == 200, final.name
        assert response.content == final.read_bytes(), final.name
