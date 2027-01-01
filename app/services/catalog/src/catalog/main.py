from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from catalog import api, db


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    db.init()
    yield
    db.engine.dispose()


app = FastAPI(title="catalog", lifespan=lifespan)
app.include_router(api.router)
