import signal
import socket
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path
from threading import Thread

import pytest
import uvicorn
from sqlalchemy import func, insert, select, update

from accountable import store
from accountable.__main__ import Reloader, main
from accountable.db import Database
from accountable.sample_data import build_sample
from accountable.tables import activities, app_info, contacts, deals, metadata, organizations, stage_changes

from .conftest import TODAY

RECORD_TABLES = (organizations, contacts, deals, activities, stage_changes)


def counts(db: Database) -> dict[str, int]:
    with db.read() as conn:
        return {t.name: conn.execute(select(func.count()).select_from(t)).scalar_one() for t in RECORD_TABLES}


def names(path: Path) -> list[str]:
    with sqlite3.connect(path) as conn:
        return [row[0] for row in conn.execute("select name from organizations order by id")]


def add_organization(db: Database, name: str = "My own customer") -> None:
    with db.write() as conn:
        conn.execute(insert(organizations).values(name=name))


@pytest.fixture
def new_db(own_database: Path):
    database = Database(own_database)
    yield database
    database.close()


def copies(db: Database) -> list[Path]:
    assert db.path
    return sorted((db.path.parent / "backups").glob("*"))


# First start (DATA-1)


def test_a_first_start_loads_the_sample_data(new_db):
    store.prepare(new_db, TODAY)
    sample = build_sample(TODAY)
    assert counts(new_db) == {
        "organizations": len(sample.organizations),
        "contacts": len(sample.contacts),
        "deals": len(sample.deals),
        "activities": len(sample.activities),
        "stage_changes": len(sample.stage_changes),
    }


def test_a_restart_adds_and_removes_nothing(new_db):
    store.prepare(new_db, TODAY)
    add_organization(new_db)
    before = counts(new_db)
    store.prepare(new_db, TODAY)
    assert counts(new_db) == before


def test_a_first_start_that_fails_leaves_nothing_behind(new_db, monkeypatch):
    def fail(*_):
        raise RuntimeError("stopped halfway")

    monkeypatch.setattr(store, "insert_records", fail)
    with pytest.raises(RuntimeError):
        store.prepare(new_db, TODAY)
    monkeypatch.undo()
    with sqlite3.connect(new_db.path) as conn:
        assert conn.execute("select name from sqlite_master").fetchall() == []


# Clear and seed (DATA-2, DATA-3)


def test_clear_removes_everything_and_it_stays_empty_after_a_restart(new_db):
    store.prepare(new_db, TODAY)
    store.clear(new_db, TODAY)
    store.prepare(new_db, TODAY)
    assert set(counts(new_db).values()) == {0}


def test_clear_works_before_the_first_start(new_db):
    assert store.clear(new_db, TODAY) is None
    store.prepare(new_db, TODAY)
    assert set(counts(new_db).values()) == {0}


def test_seed_replaces_everything_with_the_sample_data(new_db):
    store.prepare(new_db, TODAY)
    before = counts(new_db)
    add_organization(new_db)
    store.seed(new_db, TODAY)
    assert counts(new_db) == before
    with new_db.read() as conn:
        assert "My own customer" not in conn.scalars(select(organizations.c.name)).all()


def test_seeding_never_gives_an_old_number_to_a_new_record(new_db):
    store.prepare(new_db, TODAY)
    with new_db.read() as conn:
        last = conn.scalar(select(func.max(contacts.c.id)))
    store.seed(new_db, TODAY)
    with new_db.read() as conn:
        assert conn.scalar(select(func.min(contacts.c.id))) > last


def test_seeding_works_while_the_app_is_open(new_db):
    store.prepare(new_db, TODAY)
    with new_db.read() as conn:
        conn.execute(select(organizations)).all()
    command = Database(new_db.path)
    store.clear(command, TODAY)
    command.close()
    assert set(counts(new_db).values()) == {0}
    add_organization(new_db)
    assert counts(new_db)["organizations"] == 1


# Copies (DATA-3)


def test_a_copy_opens_and_has_every_record(new_db):
    store.prepare(new_db, TODAY)
    add_organization(new_db)
    before = counts(new_db)
    copy = store.clear(new_db, TODAY)
    assert copy is not None
    assert copy.parent == new_db.path.parent / "backups"
    opened = Database(copy)
    assert counts(opened) == before
    store.prepare(opened, TODAY)
    assert counts(opened) == before
    opened.close()


def test_a_copys_name_has_the_date_and_time(new_db, monkeypatch):
    monkeypatch.setattr(store, "now", lambda: datetime(2026, 12, 31, 16, 20, 45))
    store.prepare(new_db, TODAY)
    assert store.back_up(new_db).name == "accountable-2026-12-31-162045.db"


def test_two_copies_in_the_same_second_both_survive(new_db, monkeypatch):
    monkeypatch.setattr(store, "now", lambda: datetime(2026, 12, 31, 16, 20, 45))
    store.prepare(new_db, TODAY)
    first = store.back_up(new_db)
    add_organization(new_db)
    second = store.back_up(new_db)
    assert second.name == "accountable-2026-12-31-162045-2.db"
    assert "My own customer" not in names(first)
    assert "My own customer" in names(second)


@pytest.mark.parametrize("command", [store.seed, store.clear])
def test_a_failed_copy_changes_nothing(new_db, monkeypatch, command):
    store.prepare(new_db, TODAY)
    add_organization(new_db)
    before = counts(new_db)

    def fail(*_):
        raise OSError("disk full")

    monkeypatch.setattr(store, "copy_database", fail)
    with pytest.raises(store.StoreError, match="nothing was changed"):
        command(new_db, TODAY)
    assert counts(new_db) == before
    assert copies(new_db) == []


def test_a_failure_partway_keeps_the_old_records(new_db, monkeypatch):
    store.prepare(new_db, TODAY)
    add_organization(new_db)
    before = counts(new_db)

    def fail(*_):
        raise RuntimeError("stopped halfway")

    monkeypatch.setattr(store, "insert_records", fail)
    with pytest.raises(RuntimeError):
        store.seed(new_db, TODAY)
    assert counts(new_db) == before


@pytest.mark.parametrize("command", ["seed", "clear"])
def test_a_database_another_program_is_changing_is_left_alone(new_db, capsys, monkeypatch, command):
    store.prepare(new_db, TODAY)
    add_organization(new_db)
    before = counts(new_db)
    monkeypatch.setattr("accountable.db.WAIT", 0.1)
    with closing(sqlite3.connect(new_db.path, isolation_level=None)) as other:
        other.execute("begin immediate")
        assert main([command]) == 1
    said = capsys.readouterr()
    assert said.out == ""
    assert "nothing was changed" in said.err
    assert str(copies(new_db)[0]) in said.err
    assert "Traceback" not in said.err
    assert counts(new_db) == before


# Databases that can't be used


def damage(path: Path) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"This is not a database. " * 100)
    return path.read_bytes()


def from_another_version(path: Path) -> bytes:
    database = Database(path)
    store.prepare(database, TODAY)
    with database.write() as conn:
        conn.execute(update(app_info).values(schema_version=999))
    database.close()
    return path.read_bytes()


def from_another_program(path: Path) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as conn:
        conn.execute("create table songs (title text)")
    return path.read_bytes()


@pytest.mark.parametrize("command", ["seed", "clear", "serve"])
@pytest.mark.parametrize("spoil", [damage, from_another_version, from_another_program])
def test_a_database_that_cannot_be_used_stops_the_command(own_database, capsys, command, spoil):
    content = spoil(own_database)
    assert main([command]) == 1
    message = capsys.readouterr().err
    assert str(own_database) in message
    assert "Traceback" not in message
    assert own_database.read_bytes() == content


# What the commands say


def test_seed_says_where_the_copy_is(new_db, capsys):
    store.prepare(new_db, TODAY)
    assert main(["seed"]) == 0
    said = capsys.readouterr().out
    assert str(copies(new_db)[0]) in said
    assert "25 organizations, 60 contacts and 50 deals" in said


def test_clear_says_where_the_copy_is(new_db, capsys):
    store.prepare(new_db, TODAY)
    assert main(["clear"]) == 0
    said = capsys.readouterr().out
    assert str(copies(new_db)[0]) in said
    assert "empty" in said


@pytest.mark.parametrize("command", ["seed", "clear"])
def test_the_commands_say_when_there_was_nothing_to_copy(own_database, capsys, command):
    assert main([command]) == 0
    assert "nothing to copy" in capsys.readouterr().out


def test_serve_stops_and_names_the_port_when_it_is_taken(own_database, capsys, monkeypatch):
    with socket.socket() as taken:
        taken.bind(("127.0.0.1", 0))
        taken.listen()
        port = taken.getsockname()[1]
        monkeypatch.setenv("ACCOUNTABLE_API_PORT", str(port))
        assert main(["serve"]) == 1
    assert f"Port {port} is already in use" in capsys.readouterr().err
    assert not own_database.exists()


def test_every_table_is_replaced():
    assert {t.name for t in metadata.sorted_tables} == {t.name for t in RECORD_TABLES} | {"app_info", "users"}


def test_nothing_was_left_open(new_db):
    store.prepare(new_db, TODAY)
    with new_db.read() as conn:
        assert conn.scalar(select(func.count()).select_from(deals)) == 50


def test_a_second_stop_signal_does_not_leave_the_backend_stuck():
    # npm, uv and concurrently each pass on the signal, so several arrive at the same moment.
    reloader = Reloader(uvicorn.Config("accountable.main:create_app", reload_dirs=["accountable"]), print, [])
    with vars(reloader.should_exit)["_cond"]:  # as if the first signal is still being handled
        second = Thread(target=reloader.signal_handler, args=(signal.SIGTERM, None), daemon=True)
        second.start()
        second.join(1)
        assert not second.is_alive()
    assert reloader.should_exit.wait(1)
