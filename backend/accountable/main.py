"""Puts the app together."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import activities, contacts, dashboard, deals, organizations, rules, settings, store, timeline
from .db import Database
from .errors import add_error_handlers
from .schemas import Meta


def create_app() -> FastAPI:
    db = Database(settings.load().db_path)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
        store.prepare(db, rules.today())
        yield
        db.close()

    # The usual /docs pages are off because they load from another site.
    app = FastAPI(title="Accountable", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.db = db
    # Without this, another website could reach the records through a host name of its own.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    add_error_handlers(app)

    api = APIRouter(prefix="/api")

    @api.get("/meta")
    def meta() -> Meta:
        return Meta(today=rules.today(), stages=rules.STAGES)

    for part in (organizations, contacts, deals, activities, timeline, dashboard):
        api.include_router(part.router)
    app.include_router(api)
    return app
