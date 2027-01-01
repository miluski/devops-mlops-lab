from collections.abc import Iterator

from sqlalchemy import ForeignKey, create_engine, select
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    relationship,
)

from catalog import seed, settings

engine = create_engine(settings.DATABASE_URL)


class Base(DeclarativeBase):
    pass


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]


class Product(Base):
    __tablename__ = "products"

    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    description: Mapped[str]
    price_cents: Mapped[int]
    category_id: Mapped[str] = mapped_column(ForeignKey("categories.id"))
    category: Mapped[Category] = relationship(lazy="joined")

    @property
    def image_url(self) -> str:
        return f"/api/catalog/images/{self.id}.svg"


def init() -> None:
    """Create the tables and, when there are no products, the seed data."""
    Base.metadata.create_all(engine)
    # One transaction: an interrupted start leaves no products, so the next one seeds.
    with Session(engine) as session, session.begin():
        if session.scalar(select(Product.id).limit(1)) is not None:
            return
        for category_id, name in seed.CATEGORIES:
            session.merge(Category(id=category_id, name=name))
        session.add_all(
            Product(
                id=product_id,
                name=name,
                category_id=category_id,
                price_cents=price_cents,
                description=description,
            )
            for product_id, name, category_id, price_cents, description in seed.PRODUCTS
        )


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
