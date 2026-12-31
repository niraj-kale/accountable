from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from accountable import settings, store
from accountable.db import Database

TODAY = date(2026, 10, 15)  # a Thursday


@pytest.fixture(autouse=True)
def own_database(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Every test gets a database of its own, and a fixed day."""
    path = tmp_path / "data" / "accountable.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY.isoformat())
    if settings.load().db_path == settings.DEFAULT_DB:
        pytest.exit("The tests must never use the real database.")
    return path


@pytest.fixture
def db(own_database: Path):
    """An empty database that is already set up."""
    database = Database(own_database)
    store.clear(database, TODAY)
    yield database
    database.close()


@pytest.fixture
def client(db: Database):
    from accountable.main import create_app

    with TestClient(create_app(), base_url="http://127.0.0.1") as test_client:
        yield test_client
