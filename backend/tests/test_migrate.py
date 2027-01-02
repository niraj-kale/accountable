"""Upgrading an older database, and what's done differently on Postgres. No Postgres is used."""

import io
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from sqlalchemy import BigInteger, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from sqlalchemy.schema import CreateTable

from accountable import store
from accountable.__main__ import main
from accountable.db import Database, row_security_statements
from accountable.tables import SCHEMA_VERSION, app_info, metadata, organizations, users

from .conftest import TODAY
from .helpers import SAM, add

RECORD_TABLES = ("organizations", "contacts", "deals", "activities", "stage_changes")
PASSWORD = "p4ssw0rd-secret"
POSTGRES = f"postgresql://postgres.abc:{PASSWORD}@pooler.example.com:5432/postgres"

# The tables as version 1 made them, with one record of each kind
VERSION_1 = """
CREATE TABLE app_info (
    schema_version INTEGER NOT NULL,
    set_up_on DATE NOT NULL
);
CREATE TABLE organizations (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    website VARCHAR,
    industry VARCHAR,
    notes TEXT,
    created_at DATETIME NOT NULL
);
CREATE TABLE contacts (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    email VARCHAR,
    phone VARCHAR,
    job_title VARCHAR,
    organization_id INTEGER,
    status VARCHAR NOT NULL,
    created_at DATETIME NOT NULL,
    CONSTRAINT status_is_known CHECK (status IN ('Lead', 'Qualified', 'Customer')),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL
);
CREATE INDEX ix_contacts_organization_id ON contacts (organization_id);
CREATE TABLE deals (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    organization_id INTEGER,
    main_contact_id INTEGER,
    stage VARCHAR NOT NULL,
    value INTEGER,
    probability INTEGER NOT NULL,
    close_date DATE,
    position FLOAT NOT NULL,
    created_at DATETIME NOT NULL,
    CONSTRAINT stage_is_known CHECK (stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')),
    CONSTRAINT probability_is_a_percentage CHECK (probability BETWEEN 0 AND 100),
    CONSTRAINT value_is_not_negative CHECK (value >= 0),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL,
    FOREIGN KEY(main_contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_deals_main_contact_id ON deals (main_contact_id);
CREATE INDEX ix_deals_organization_id ON deals (organization_id);
CREATE INDEX ix_deals_stage_position ON deals (stage, position);
CREATE TABLE activities (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    type VARCHAR NOT NULL,
    contact_id INTEGER,
    deal_id INTEGER,
    description TEXT NOT NULL,
    happened_on DATE NOT NULL,
    follow_up_on DATE,
    next_step VARCHAR,
    done BOOLEAN DEFAULT 0 NOT NULL,
    created_at DATETIME NOT NULL,
    CONSTRAINT type_is_known CHECK (type IN ('Note', 'Call', 'Email')),
    CONSTRAINT belongs_to_one_contact_or_one_deal CHECK ((contact_id IS NULL) != (deal_id IS NULL)),
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE CASCADE,
    FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE
);
CREATE INDEX ix_activities_contact_id ON activities (contact_id);
CREATE INDEX ix_activities_deal_id ON activities (deal_id);
CREATE TABLE stage_changes (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    from_stage VARCHAR NOT NULL,
    to_stage VARCHAR NOT NULL,
    changed_on DATE NOT NULL,
    prev_probability INTEGER,
    prev_close_date DATE,
    prev_position FLOAT,
    set_position FLOAT,
    contact_id INTEGER,
    prev_contact_status VARCHAR,
    created_at DATETIME NOT NULL,
    CONSTRAINT from_stage_is_known CHECK (from_stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')),
    CONSTRAINT to_stage_is_known CHECK (to_stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')),
    FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE,
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_stage_changes_contact_id ON stage_changes (contact_id);
CREATE INDEX ix_stage_changes_deal_id ON stage_changes (deal_id);
INSERT INTO app_info VALUES (1, '2026-01-01');
INSERT INTO organizations VALUES (1, 'Harbor Foods', NULL, NULL, NULL, '2026-01-01 00:00:00');
INSERT INTO contacts VALUES (1, 'Maria Lopez', NULL, NULL, NULL, 1, 'Lead', '2026-01-01 00:00:00');
INSERT INTO deals VALUES (1, 'Renewal', 1, 1, 'New', 100, 10, NULL, 0, '2026-01-01 00:00:00');
INSERT INTO activities VALUES (1, 'Call', NULL, 1, 'Spoke', '2026-01-01', NULL, NULL, 0, '2026-01-01 00:00:00');
INSERT INTO stage_changes
VALUES (1, 1, 'New', 'Qualified', '2026-01-01', 10, NULL, 0, 0, NULL, NULL, '2026-01-01 00:00:00');
"""


def version_1(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as conn:
        conn.executescript(VERSION_1)


def contents(path: Path | None) -> dict[str, list[tuple]]:
    assert path
    with closing(sqlite3.connect(path)) as conn:
        return {name: conn.execute(f"select * from {name}").fetchall() for name in RECORD_TABLES}


def version(path: Path | None) -> int:
    assert path
    with closing(sqlite3.connect(path)) as conn:
        return conn.execute("select schema_version from app_info").fetchone()[0]


def copies(path: Path | None) -> list[Path]:
    assert path
    return sorted((path.parent / "backups").glob("*"))


@pytest.fixture
def old(own_database: Path):
    version_1(own_database)
    database = Database(own_database)
    yield database
    database.close()


# Upgrading (DATA-8)


def test_an_older_database_is_upgraded_with_every_row_kept_and_no_person(old):
    before = contents(old.path)
    store.prepare(old, TODAY)
    after = contents(old.path)
    assert version(old.path) == SCHEMA_VERSION == 2
    for name in RECORD_TABLES:
        added = (None,) if name == "stage_changes" else (None, None)
        assert after[name] == [row + added for row in before[name]]
    add(old, users, id=SAM["sub"], email=SAM["email"])
    assert add(old, organizations, name="After", created_by=SAM["sub"]) == 2
    with pytest.raises(IntegrityError):
        add(old, organizations, name="Linked to nobody", created_by="nobody")


def test_a_copy_of_the_older_database_is_saved_first(old):
    before = contents(old.path)
    store.prepare(old, TODAY)
    [copy] = copies(old.path)
    assert version(copy) == 1
    assert contents(copy) == before
    store.prepare(old, TODAY)
    assert copies(old.path) == [copy]


def test_an_upgrade_that_fails_changes_nothing(old, monkeypatch):
    def fail(*_):
        raise RuntimeError("stopped halfway")

    monkeypatch.setattr("accountable.migrate._mark_as_upgraded", fail)
    with pytest.raises(RuntimeError):
        store.prepare(old, TODAY)
    assert version(old.path) == 1
    with closing(sqlite3.connect(old.path)) as conn:
        columns = [row[1] for row in conn.execute("pragma table_info(organizations)")]
    assert "created_by" not in columns


def test_a_failed_copy_upgrades_nothing(old, monkeypatch):
    def fail(*_):
        raise OSError("disk full")

    monkeypatch.setattr(store, "copy_database", fail)
    with pytest.raises(store.StoreError, match="nothing was changed"):
        store.prepare(old, TODAY)
    assert version(old.path) == 1


def test_clearing_an_older_database_saves_one_copy(old):
    copy = store.clear(old, TODAY)
    assert copy and copies(old.path) == [copy]
    assert version(copy) == 1
    assert version(old.path) == SCHEMA_VERSION


def test_a_newer_database_is_left_alone(old, capsys):
    with closing(sqlite3.connect(old.path)) as conn, conn:
        conn.execute("update app_info set schema_version = 3")
    before = old.path.read_bytes()
    assert main(["serve"]) == 1
    assert str(old.path) in capsys.readouterr().err
    assert old.path.read_bytes() == before


def test_only_one_row_says_the_version(old):
    store.prepare(old, TODAY)
    with old.read() as conn:
        assert conn.scalars(select(app_info.c.schema_version)).all() == [2]


# Postgres


class FakePostgres(Database):
    """Says it's Postgres, and keeps its records in a SQLite file."""

    def __init__(self, path: Path):
        super().__init__(path)
        self.path = None
        self.name = "the Postgres database postgres on pooler.example.com"


@pytest.fixture
def shared(own_database: Path, monkeypatch):
    """A set up database with a person and a record of their own, taken for Postgres by the commands."""
    own_database.parent.mkdir(parents=True)
    local = Database(own_database)
    store.prepare(local, TODAY)
    add(local, users, id=SAM["sub"], email=SAM["email"])
    add(local, organizations, name="My own customer")
    monkeypatch.setenv("DATABASE_URL", POSTGRES)
    fake = FakePostgres(own_database)
    monkeypatch.setattr("accountable.__main__.Database", lambda _location: fake)
    yield local
    local.close()
    fake.close()


class Terminal(io.StringIO):
    def isatty(self) -> bool:
        return True


def names(db: Database) -> list[str]:
    with db.read() as conn:
        return list(conn.scalars(select(organizations.c.name)))


def people(db: Database) -> list[str]:
    with db.read() as conn:
        return list(conn.scalars(select(users.c.id)))


@pytest.mark.parametrize(("command", "word"), [("seed", "replace"), ("clear", "delete")])
def test_the_right_word_goes_ahead_and_saves_no_copy(shared, monkeypatch, capsys, command, word):
    monkeypatch.setattr("sys.stdin", Terminal(f"{word}\n"))
    assert main([command]) == 0
    said = capsys.readouterr().out
    assert "pooler.example.com" in said
    assert "whole team" in said
    assert "can't be restored" in said
    assert PASSWORD not in said
    assert "My own customer" not in names(shared)
    assert people(shared) == [SAM["sub"]]
    assert copies(shared.path) == []


@pytest.mark.parametrize("command", ["seed", "clear"])
@pytest.mark.parametrize("typed", ["yes\n", "REPLACE\n", "\n", ""])
def test_a_wrong_word_changes_nothing(shared, monkeypatch, capsys, command, typed):
    monkeypatch.setattr("sys.stdin", Terminal(typed))
    before = names(shared)
    assert main([command]) == 1
    assert "nothing was changed" in capsys.readouterr().err
    assert names(shared) == before


@pytest.mark.parametrize(("command", "word"), [("seed", "replace"), ("clear", "delete")])
def test_a_piped_word_changes_nothing(shared, monkeypatch, capsys, command, word):
    monkeypatch.setattr("sys.stdin", io.StringIO(f"{word}\n"))
    before = names(shared)
    assert main([command]) == 1
    assert "nothing was changed" in capsys.readouterr().err
    assert names(shared) == before


@pytest.mark.parametrize("scheme", ["postgresql", "postgres"])
def test_the_address_gets_the_psycopg_driver(scheme):
    db = Database(POSTGRES.replace("postgresql", scheme))
    assert db.url.drivername == "postgresql+psycopg"
    assert db.url.password == PASSWORD
    assert db.path is None
    assert db._engine.hide_parameters
    assert "pooler.example.com" in db.name
    assert PASSWORD not in db.name
    db.close()


@pytest.mark.parametrize(
    "address",
    [
        f"postgresql://me:{PASSWORD}@x@pooler.example.com/postgres",
        f"postgresql://me:{PASSWORD}/x@pooler.example.com/postgres",
        f"mysql://me:{PASSWORD}@pooler.example.com/postgres",
        PASSWORD,
    ],
)
def test_no_message_holds_the_password(address, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", address)

    def refuse(*_):
        raise store.StoreError("stopped before connecting")

    monkeypatch.setattr(store, "prepare", refuse)
    assert main(["serve"]) == 1
    assert PASSWORD not in capsys.readouterr().err
    try:
        assert PASSWORD not in Database(address).name
    except store.StoreError as error:
        assert PASSWORD not in str(error)


def test_an_unencoded_at_in_the_password_is_refused():
    # Read as part of the host, it would be quoted by the connection error.
    with pytest.raises(store.StoreError, match="Percent-encode"):
        Database(f"postgresql://me:pa@{PASSWORD}@pooler.example.com/postgres")


def test_row_level_security_is_asked_for_on_every_table():
    asked = [str(statement.compile(dialect=postgresql.dialect())) for statement in row_security_statements()]
    assert sorted(asked) == sorted(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY" for name in metadata.tables)


@pytest.mark.parametrize("set_up", [store.prepare, store.seed, store.clear])
def test_tables_made_on_postgres_are_secured(own_database, monkeypatch, set_up):
    own_database.parent.mkdir(parents=True)
    secured = []
    monkeypatch.setattr(Database, "secure", lambda _db, _conn: secured.append(True))
    database = FakePostgres(own_database)
    set_up(database, TODAY)
    database.close()
    assert secured == [True]


def test_ids_and_links_are_big_on_postgres():
    numbers = [
        column
        for table in metadata.sorted_tables
        for column in table.columns
        if (column.name == "id" and table is not users) or (column.name.endswith("_id"))
    ]
    assert len(numbers) == 12
    for column in numbers:
        assert isinstance(column.type.dialect_impl(postgresql.dialect()), BigInteger), column
    assert "BIGSERIAL" in str(CreateTable(organizations).compile(dialect=postgresql.dialect()))
