"""Opening the database, with one way to read and one way to write."""

import sqlite3
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from threading import Lock
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import (
    DDL,
    URL,
    Connection,
    Engine,
    Table,
    create_engine,
    event,
    func,
    insert,
    make_url,
    select,
)
from sqlalchemy.exc import ArgumentError

from .errors import StoreError
from .tables import metadata

# How many seconds to wait for another program that's using the database
WAIT = 10


class Database:
    """A SQLite file, given as a path, or Postgres, given as its address."""

    def __init__(self, location: Path | str):
        self._lock = Lock()
        if isinstance(location, Path):
            self.path: Path | None = location
            # Said in messages, so it never holds a password
            self.name = str(location)
            self.url = URL.create("sqlite", database=str(location))
            self._engine = _sqlite_engine(self.url)
        else:
            self.path = None
            self.url = _postgres_url(location)
            self.name = f"the Postgres database {self.url.database} on {self.url.host}"
            self._engine = create_engine(
                self.url, pool_pre_ping=True, hide_parameters=True, connect_args={"connect_timeout": WAIT}
            )

    def secure(self, conn: Connection) -> None:
        """Stops Supabase's Data API from reaching the tables. SQLite has nothing like it."""
        if conn.dialect.name == "postgresql":
            for statement in row_security_statements():
                conn.execute(statement)

    @contextmanager
    def read(self) -> Generator[Connection]:
        with self._engine.connect() as conn:
            yield conn

    @contextmanager
    def write(self) -> Generator[Connection]:
        """Everything inside is saved together when the block ends, or not at all."""
        with self._lock, self._engine.begin() as conn:
            yield conn

    def close(self) -> None:
        self._engine.dispose()


def _sqlite_engine(url: URL) -> Engine:
    # Without autocommit=False, Python's sqlite3 saves new tables even when the rest fails.
    engine = create_engine(url, hide_parameters=True, connect_args={"autocommit": False, "timeout": WAIT})

    @event.listens_for(engine, "connect")
    def enforce_links(connection: sqlite3.Connection, _record: object) -> None:
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, True)

    return engine


def _postgres_url(address: str) -> URL:
    unreadable = StoreError(
        "DATABASE_URL isn't a Postgres address that can be read, so nothing was changed. "
        "Percent-encode any special characters in the password."
    )
    # The errors from reading it are dropped, because they can quote the password.
    try:
        url = make_url(address)
    except (ArgumentError, ValueError):
        raise unreadable from None
    if url.drivername not in ("postgresql", "postgres", "postgresql+psycopg") or not url.database:
        raise unreadable
    # An unencoded @ in the password puts the rest of it in the host, which connection errors quote.
    if "@" in (url.host or ""):
        raise unreadable
    return url.set(drivername="postgresql+psycopg")


def row_security_statements() -> list[DDL]:
    # SQLAlchemy has no construct for this, so it's the one raw statement.
    return [DDL("ALTER TABLE %(table)s ENABLE ROW LEVEL SECURITY").against(table) for table in metadata.sorted_tables]


def add_row(conn: Connection, table: Table, values: dict) -> int:
    """Inserts one record and gives back its number."""
    return conn.execute(insert(table).values(values).returning(table.c.id)).scalar_one()


def count_rows(conn: Connection, *conditions) -> int:
    """How many records match. The conditions say which table."""
    return conn.execute(select(func.count()).where(*conditions)).scalar_one()


def _app_database(request: Request) -> Database:
    return request.app.state.db


# Each endpoint opens `with db.write() as conn:` itself, so the change is saved before the reply is
# sent. Saving from a FastAPI `yield` dependency would happen after the reply.
Db = Annotated[Database, Depends(_app_database)]
