import sqlite3

import pytest
from fastapi import Response
from fastapi.testclient import TestClient

from accountable import pipeline, rules
from accountable.main import create_app
from accountable.tables import contacts, deals, stage_changes

from .helpers import add_contact, add_deal, row, rows


def test_meta_has_today_and_the_stages(client):
    reply = client.get("/api/meta")
    assert reply.status_code == 200
    assert reply.json()["today"] == "2026-10-15"
    assert reply.json()["stages"][0] == {"name": "New", "probability": 10, "open": True}
    assert [s["name"] for s in reply.json()["stages"]][-2:] == ["Won", "Lost"]


@pytest.mark.parametrize("host", ["evil.example", "accountable.example:8000", "192.168.1.5"])
def test_requests_for_another_host_name_are_refused(client, host):
    assert client.get("/api/meta", headers={"host": host}).status_code == 400


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost:5173"])
def test_requests_for_this_computer_are_accepted(client, host):
    assert client.get("/api/meta", headers={"host": host}).status_code == 200


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_the_pages_that_load_from_another_site_are_off(client, path):
    assert client.get(path).status_code == 404


def test_an_address_that_does_not_exist_gives_a_plain_message(client):
    reply = client.get("/api/nothing")
    assert reply.status_code == 404
    assert set(reply.json()) == {"message", "fields"}


def test_an_unexpected_failure_gives_a_plain_message(db, monkeypatch):
    def fail():
        raise RuntimeError("secret detail")

    with TestClient(create_app(), base_url="http://127.0.0.1", raise_server_exceptions=False) as client:
        monkeypatch.setattr(rules, "today", fail)
        reply = client.get("/api/meta")
    assert reply.status_code == 500
    assert reply.json()["fields"] == {}
    assert "secret detail" not in reply.text


def test_a_change_is_in_the_database_before_its_reply_arrives(client, db, monkeypatch):
    """Looks at the file at the moment the reply starts, as another program would."""
    deal_id = add_deal(db)
    seen = []
    send_reply = Response.__call__

    async def look_first(self, scope, receive, send):
        if self.status_code == 200:
            with sqlite3.connect(db.path) as file:
                seen.append(file.execute("select stage from deals").fetchone()[0])
        await send_reply(self, scope, receive, send)

    monkeypatch.setattr(Response, "__call__", look_first)
    assert client.post(f"/api/deals/{deal_id}/move", json={"stage": "Won", "before_id": None}).status_code == 200
    assert seen == ["Won"]


def test_if_one_part_of_a_win_fails_none_of_it_is_saved(db, monkeypatch):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    before = row(db, deals, deal_id)

    def fail(*_):
        raise RuntimeError("stopped halfway")

    monkeypatch.setattr(pipeline, "make_customer", fail)
    with TestClient(create_app(), base_url="http://127.0.0.1", raise_server_exceptions=False) as client:
        reply = client.post(f"/api/deals/{deal_id}/move", json={"stage": "Won", "before_id": None})
    assert reply.status_code == 500
    assert "nothing was changed" in reply.json()["message"]
    assert row(db, deals, deal_id) == before
    assert row(db, contacts, contact_id)["status"] == "Lead"
    assert rows(db, stage_changes) == []


def test_a_change_sent_by_another_website_is_refused(client, db):
    """Browsers let any site send plain text without asking first, so only JSON is accepted."""
    deal_id = add_deal(db)
    body = '{"stage": "Won", "before_id": null}'
    reply = client.post(f"/api/deals/{deal_id}/move", content=body, headers={"content-type": "text/plain"})
    assert reply.status_code == 422
    assert row(db, deals, deal_id)["stage"] == "New"


def test_invalid_input_has_a_message_for_each_field(client, db):
    reply = client.post(f"/api/deals/{add_deal(db)}/move", json={"stage": "Maybe", "before_id": "x"})
    assert reply.status_code == 422
    assert reply.json() == {
        "message": "Check the highlighted fields.",
        "fields": {"stage": "Choose one from the list.", "before_id": "Enter a whole number."},
    }
