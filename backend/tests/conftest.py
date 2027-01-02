import socket
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from jwt import PyJWKClient

from accountable import settings, store
from accountable.db import Database

from .helpers import JWKS, SAM, SUPABASE_URL, bearer

TODAY = date(2026, 10, 15)  # a Thursday


@pytest.fixture(autouse=True)
def own_database(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Every test gets a database and settings of its own, and a fixed day. The settings file isn't read."""
    path = tmp_path / "data" / "accountable.db"
    monkeypatch.setattr(settings, "ENV_FILE", tmp_path / "settings-file")
    monkeypatch.setenv("DATABASE_URL", "")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "test-publishable-key")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    monkeypatch.setenv("ACCOUNTABLE_DIST", str(tmp_path / "dist"))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY.isoformat())
    # Not 8000, which an app that's open holds, and `serve` stops if its port is taken.
    monkeypatch.setenv("ACCOUNTABLE_API_PORT", str(_free_port()))
    monkeypatch.delenv("RENDER", raising=False)
    monkeypatch.delenv("RENDER_EXTERNAL_HOSTNAME", raising=False)
    loaded = settings.load()
    if loaded.database_url or loaded.db_path == settings.DEFAULT_DB:
        pytest.exit("The tests must never use the real database.")
    return path


def _free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


@pytest.fixture(autouse=True)
def own_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tokens are checked against the tests' own key, without a network."""
    monkeypatch.setattr(PyJWKClient, "fetch_data", lambda _client: JWKS)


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

    with TestClient(create_app(), base_url="http://127.0.0.1", headers=bearer(SAM)) as test_client:
        yield test_client
