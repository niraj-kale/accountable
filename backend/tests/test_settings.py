import pytest
import uvicorn

from accountable import settings
from accountable.__main__ import main


def write_settings_file(text: str) -> None:
    settings.ENV_FILE.write_text(text)


def test_settings_are_read_from_the_file(monkeypatch):
    for name in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        monkeypatch.delenv(name)
    write_settings_file(
        "# a comment\n\nDATABASE_URL=postgresql://me:p%40ss@db.example.com:5432/postgres\n"
        "SUPABASE_URL='https://abc.supabase.co/'\nSUPABASE_PUBLISHABLE_KEY=\"aaa=bbb\"\n"
    )
    loaded = settings.load()
    assert loaded.database == "postgresql://me:p%40ss@db.example.com:5432/postgres"
    assert loaded.supabase_url == "https://abc.supabase.co"
    assert loaded.publishable_key == "aaa=bbb"


def test_the_environment_wins_over_the_file():
    write_settings_file("SUPABASE_URL=https://from-the-file.example\n")
    assert settings.load().supabase_url == "http://supabase.test"


def test_an_empty_database_url_means_sqlite_whatever_the_file_says(own_database):
    write_settings_file("DATABASE_URL=postgresql://me:secret@db.example.com/postgres\n")
    assert settings.load().database == own_database.resolve()


def test_there_may_be_no_file(own_database):
    assert settings.load().database == own_database.resolve()


def test_the_built_frontend_is_beside_the_backend_unless_said_otherwise(monkeypatch, tmp_path):
    assert settings.load().dist_path == (tmp_path / "dist").resolve()
    monkeypatch.delenv("ACCOUNTABLE_DIST")
    assert settings.load().dist_path == settings.ROOT / "frontend" / "dist"


def test_render_gives_the_port(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_API_PORT")
    monkeypatch.setenv("PORT", "10000")
    assert settings.load().api_port == 8000
    monkeypatch.setenv("RENDER", "true")
    assert settings.load().on_render
    assert settings.load().api_port == 10000


def test_on_render_serve_stops_without_a_database_address(monkeypatch, capsys, own_database):
    # Render's disk doesn't last, so records saved to SQLite there would be lost.
    monkeypatch.setenv("RENDER", "true")
    # If it does start, it must not stay running.
    monkeypatch.setattr(uvicorn.Server, "run", lambda _server: None)
    assert main(["serve"]) == 1
    assert "DATABASE_URL" in capsys.readouterr().err
    assert not own_database.exists()


@pytest.mark.parametrize("missing", ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"])
def test_serve_stops_and_names_a_missing_setting(monkeypatch, capsys, own_database, missing):
    monkeypatch.setenv(missing, "")
    assert main(["serve"]) == 1
    assert missing in capsys.readouterr().err
    assert not own_database.exists()
