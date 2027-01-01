"""Setting up the database, copying it, filling it with sample data and emptying it."""

import sqlite3
from contextlib import closing
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import Connection, delete, func, insert, inspect, select
from sqlalchemy.exc import DatabaseError

from .db import Database
from .errors import StoreError
from .migrate import upgrade_from_1
from .sample_data import Records, build_sample
from .tables import (
    SCHEMA_VERSION,
    activities,
    app_info,
    contacts,
    deals,
    metadata,
    organizations,
    stage_changes,
    users,
)


def now() -> datetime:
    return datetime.now()


def prepare(db: Database, today: date) -> None:
    """On a first start, creates the tables and loads the sample data.

    After that, it only brings an older database up to date.
    """
    version = _version(db)
    if version is None:
        _set_up(db, today)
    elif version != SCHEMA_VERSION:
        _upgrade(db)


def _set_up(db: Database, today: date) -> None:
    _make_folder(db)
    with db.write() as conn:
        _create_tables(db, conn)
        insert_records(conn, build_sample(today))
        _mark_as_set_up(conn, today)


def _upgrade(db: Database) -> None:
    copy = _copy_first(db)
    try:
        with db.write() as conn:
            upgrade_from_1(conn)
            db.secure(conn)
    except DatabaseError as error:
        raise StoreError(
            f"The database couldn't be brought up to date, so nothing was changed.{_saved(copy)} "
            f"{_whereabouts(db)} ({error.orig})"
        ) from error


def _create_tables(db: Database, conn: Connection) -> None:
    metadata.create_all(conn)
    db.secure(conn)


def _make_folder(db: Database) -> None:
    if db.path:
        db.path.parent.mkdir(parents=True, exist_ok=True)


def seed(db: Database, today: date) -> Path | None:
    """Replaces everything with fresh sample data. Returns the copy it saved first, if any."""
    return _replace(db, today, build_sample(today))


def clear(db: Database, today: date) -> Path | None:
    """Removes everything. Returns the copy it saved first, if any."""
    return _replace(db, today, None)


def record_counts(db: Database) -> dict[str, int]:
    with db.read() as conn:
        return {
            table.name: conn.scalar(select(func.count()).select_from(table)) or 0
            for table in (organizations, contacts, deals)
        }


def back_up(db: Database) -> Path:
    """Saves a dated copy of a SQLite file, complete even if the app is running."""
    assert db.path is not None
    folder = db.path.parent / "backups"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"accountable-{now():%Y-%m-%d-%H%M%S}"
    number = 1
    while True:
        copy = folder / (f"{name}.db" if number == 1 else f"{name}-{number}.db")
        try:
            copy.touch(exist_ok=False)
            break
        except FileExistsError:
            number += 1
    try:
        copy_database(db.path, copy)
    except BaseException:
        copy.unlink(missing_ok=True)
        raise
    return copy


def copy_database(source: Path, target: Path) -> None:
    with closing(sqlite3.connect(source)) as original, closing(sqlite3.connect(target)) as copy:
        original.backup(copy)


def insert_records(conn: Connection, records: Records) -> None:
    """Saves records whose links are places in each other's lists, and gives each one its number."""
    organization_ids = _insert(conn, organizations, records.organizations)
    contact_ids = _insert(conn, contacts, records.contacts, organization_id=organization_ids)
    deal_ids = _insert(conn, deals, records.deals, organization_id=organization_ids, main_contact_id=contact_ids)
    _insert(conn, activities, records.activities, contact_id=contact_ids, deal_id=deal_ids)
    _insert(conn, stage_changes, records.stage_changes, deal_id=deal_ids)


def _insert(conn: Connection, table, rows: list[dict], **links: list[int]) -> list[int]:
    if not rows:
        return []
    linked = [
        row | {link: None if row[link] is None else ids[row[link]] for link, ids in links.items()} for row in rows
    ]
    return list(conn.scalars(insert(table).returning(table.c.id, sort_by_parameter_order=True), linked))


def _replace(db: Database, today: date, records: Records | None) -> Path | None:
    version = _version(db)
    copy = None if version is None else _copy_first(db)
    _make_folder(db)
    try:
        with db.write() as conn:
            if version not in (None, SCHEMA_VERSION):
                upgrade_from_1(conn)
            _create_tables(db, conn)
            # Nobody's account is removed.
            for table in reversed(metadata.sorted_tables):
                if table is not users:
                    conn.execute(delete(table))
            if records:
                insert_records(conn, records)
            _mark_as_set_up(conn, today)
    except DatabaseError as error:
        raise StoreError(
            "The records couldn't be replaced, so nothing was changed. Close any other program that's using it, "
            f"then try again. {_whereabouts(db)}{_saved(copy)} ({error.orig})"
        ) from error
    return copy


def _copy_first(db: Database) -> Path | None:
    """Copies a SQLite file before it's changed. Nothing is copied from Postgres."""
    if db.path is None:
        return None
    try:
        return back_up(db)
    except (OSError, sqlite3.Error) as error:
        raise StoreError(
            f"The database couldn't be copied, so nothing was changed. {_whereabouts(db)} ({error})"
        ) from error


def _saved(copy: Path | None) -> str:
    return f" A copy of your records was still saved at {copy}." if copy else ""


def _whereabouts(db: Database) -> str:
    return f"It's at {db.path}." if db.path else f"It's {db.name}."


def _mark_as_set_up(conn: Connection, today: date) -> None:
    conn.execute(insert(app_info).values(schema_version=SCHEMA_VERSION, set_up_on=today))


def _version(db: Database) -> int | None:
    """The version of the database, or nothing if there's none yet. Stops if it can't be used."""
    if db.path and not db.path.exists():
        return None
    try:
        with db.read() as conn:
            tables = inspect(conn).get_table_names()
            if not tables:
                return None
            version = conn.scalar(select(app_info.c.schema_version)) if app_info.name in tables else None
    except DatabaseError as error:
        raise StoreError(
            f"The database can't be read, so nothing was changed. {_whereabouts(db)} ({error.orig})"
        ) from (error)
    if version not in (1, SCHEMA_VERSION):
        raise StoreError(
            "The database was made by a different version of Accountable or another program, "
            f"so nothing was changed. {_whereabouts(db)}"
        )
    return version
