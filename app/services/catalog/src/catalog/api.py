from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from catalog.db import Category, Product, get_session

PAGE_SIZE = 12
PICTURES = Path(__file__).parent / "pictures"

router = APIRouter(prefix="/api/catalog")

Db = Annotated[Session, Depends(get_session)]
Price = Annotated[int | None, Query(ge=0, le=1_000_000)]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    price_cents: int
    category: CategoryOut
    image_url: str


class ProductDetail(ProductOut):
    description: str


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int


class CategoryList(BaseModel):
    items: list[CategoryOut]


@router.get("/products")
def list_products(
    db: Db,
    q: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = "",
    category: str | None = None,
    min_price: Price = None,
    max_price: Price = None,
    page: Annotated[int, Query(ge=1, le=1000)] = 1,
) -> ProductPage:
    filters = [
        or_(
            Product.name.icontains(word, autoescape=True),
            Product.description.icontains(word, autoescape=True),
        )
        for word in q.split()
    ]
    if category is not None:
        filters.append(Product.category_id == category)
    if min_price is not None:
        filters.append(Product.price_cents >= min_price)
    if max_price is not None:
        filters.append(Product.price_cents <= max_price)

    total = db.scalar(select(func.count()).select_from(Product).where(*filters))
    products = db.scalars(
        select(Product)
        .where(*filters)
        .order_by(Product.name, Product.id)
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
    )
    return ProductPage(
        items=[ProductOut.model_validate(p) for p in products],
        total=total or 0,
        page=page,
        page_size=PAGE_SIZE,
    )


@router.get("/products/{product_id}")
def get_product(db: Db, product_id: str) -> ProductDetail:
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Product not found")
    return ProductDetail.model_validate(product)


@router.get("/images/{product_id}.svg", response_class=FileResponse)
def get_picture(db: Db, product_id: str) -> FileResponse:
    # Only known ids reach the file system.
    if db.get(Product, product_id) is None:
        raise HTTPException(404, "Product not found")
    return FileResponse(PICTURES / f"{product_id}.svg", media_type="image/svg+xml")


@router.get("/categories")
def list_categories(db: Db) -> CategoryList:
    categories = db.scalars(select(Category).order_by(Category.name))
    return CategoryList(items=[CategoryOut.model_validate(c) for c in categories])
