from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from accountable import settings
from accountable.main import create_app

INDEX = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def built(db, tmp_path: Path):
    dist = settings.load().dist_path
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX)
    (dist / "assets" / "app.js").write_text("console.log('app')")
    (tmp_path / "secret.txt").write_text("secret")
    with TestClient(create_app(), base_url="http://127.0.0.1") as client:
        yield client


def test_the_built_files_are_served(built):
    assert built.get("/").text == INDEX
    assert built.get("/assets/app.js").text == "console.log('app')"
    assert built.head("/").status_code == 200


@pytest.mark.parametrize("address", ["/deals/12", "/pipeline", "/nothing/here.png", "/apiary"])
def test_any_other_address_gets_the_app(built, address):
    assert built.get(address).text == INDEX


@pytest.mark.parametrize("address", ["/api", "/api/nothing", "/api/deals/1/nothing"])
def test_an_unknown_api_address_is_not_found(built, address):
    reply = built.get(address)
    assert reply.status_code == 404
    assert reply.json()["message"] == "This doesn't exist."


@pytest.mark.parametrize(
    "address", ["/%2e%2e/secret.txt", "/assets/%2e%2e/%2e%2e/secret.txt", "/%2Fetc%2Fhosts", "/a%00b", "/" + "a" * 999]
)
def test_nothing_outside_the_built_folder_is_reached(built, address):
    assert built.get(address).text == INDEX


def test_the_backend_runs_without_a_build(db):
    with TestClient(create_app(), base_url="http://127.0.0.1") as client:
        assert client.get("/").status_code == 404


def test_the_render_address_is_allowed(db, monkeypatch):
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    with TestClient(create_app(), base_url="https://accountable.onrender.com") as client:
        assert client.get("/api/meta").status_code == 401
    with TestClient(create_app(), base_url="https://elsewhere.example") as client:
        assert client.get("/api/meta").status_code == 400
