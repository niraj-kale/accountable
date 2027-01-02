"""Puts the app together."""

import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import activities, contacts, dashboard, deals, organizations, rules, search, settings, store, timeline
from .auth import SignIn, signed_in
from .db import Database
from .errors import add_error_handlers
from .schemas import Meta


def create_app() -> FastAPI:
    config = settings.load()
    db = Database(config.database)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
        store.prepare(db, rules.today())
        yield
        db.close()

    # The usual /docs pages are off because they load from another site.
    app = FastAPI(title="Accountable", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.db = db
    app.state.sign_in = SignIn(config.supabase_url)
    # Without this, another website could reach the records through a host name of its own.
    hosts = ["127.0.0.1", "localhost", config.render_hostname]
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[host for host in hosts if host])
    add_error_handlers(app)

    # Asked of the whole router, so a route added later needs a sign-in too.
    api = APIRouter(prefix="/api", dependencies=[Depends(signed_in)])

    @api.get("/meta")
    def meta() -> Meta:
        return Meta(today=rules.today(), stages=rules.STAGES)

    for part in (organizations, contacts, deals, activities, timeline, dashboard, search):
        api.include_router(part.router)
    app.include_router(api)
    # Last, because it answers every address that's left.
    if (config.dist_path / "index.html").is_file():
        _serve_frontend(app, config.dist_path)
    return app


def _serve_frontend(app: FastAPI, dist: Path) -> None:
    """The built files, and the app itself for any other address outside /api."""

    @app.api_route("/{address:path}", methods=["GET", "HEAD"])
    def frontend(address: str) -> FileResponse:
        if address == "api" or address.startswith("api/"):
            raise HTTPException(404)
        return FileResponse(_built_file(dist, address) or dist / "index.html")


def _built_file(dist: Path, address: str) -> Path | None:
    """The file at this address, if there is one inside the built folder."""
    if "\0" in address:
        return None
    # os.path, unlike Path, answers no for a name that's too long instead of failing.
    file = os.path.realpath(os.path.join(dist, address))
    return Path(file) if file.startswith(f"{dist}{os.sep}") and os.path.isfile(file) else None
