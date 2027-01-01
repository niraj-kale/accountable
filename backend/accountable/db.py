"""Opening the database, with one way to read and one way to write."""

import sqlite3
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from threading import Lock
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import URL, Connection, Table, create_engine, event, func, insert, select

# How many seconds to wait for another program that's using the database
WAIT = 10


class Database:
    def __init__(self, path: Path):
        self.path = path
        self._lock = Lock()
        # Without autocommit=False, Python's sqlite3 saves new tables even when the rest fails.
        self._engine = create_engine(
            URL.create("sqlite", database=str(path)),
            connect_args={"autocommit": False, "timeout": WAIT},
        )

        @event.listens_for(self._engine, "connect")
        def enforce_links(connection: sqlite3.Connection, _record: object) -> None:
            connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, True)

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
