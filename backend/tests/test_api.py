import json
import sqlite3

import pytest
from fastapi import Response
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError

from accountable import pipeline, rules
from accountable.main import create_app
from accountable.tables import contacts, deals, organizations, stage_changes

from .helpers import add_contact, add_deal, bearer, row, rows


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

    with TestClient(
        create_app(), base_url="http://127.0.0.1", raise_server_exceptions=False, headers=bearer()
    ) as client:
        monkeypatch.setattr(rules, "today", fail)
        reply = client.get("/api/meta")
    assert reply.status_code == 500
    assert reply.json()["fields"] == {}
    assert "secret detail" not in reply.text


# Not written where they're raised, because the log shows that line of the code.
ROW = {"name": "Maria Lopez"}
QUOTED = "Key (email)=(maria@customer.example) already exists."


def test_a_database_error_is_logged_without_anything_that_was_sent(db, monkeypatch, caplog):
    def fail():
        # Postgres quotes the row in its own message, as well as SQLAlchemy listing the parameters.
        raise IntegrityError("INSERT INTO contacts (name) VALUES (?)", ROW, Exception(QUOTED))

    # Not raised on to the server, which would log the whole of it.
    with TestClient(create_app(), base_url="http://127.0.0.1", headers=bearer()) as client:
        monkeypatch.setattr(rules, "today", fail)
        reply = client.get("/api/meta")
    assert reply.status_code == 500
    assert "nothing was changed" in reply.json()["message"]
    assert "IntegrityError" in caplog.text
    assert "test_api.py" in caplog.text
    assert "maria@customer.example" not in caplog.text
    assert "Maria Lopez" not in caplog.text


def test_a_database_error_never_lists_its_parameters(db):
    with pytest.raises(OperationalError) as error, db.read() as conn:
        conn.execute(text("SELECT * FROM missing WHERE name = :name"), {"name": "Maria Lopez"})
    assert "Maria Lopez" not in str(error.value)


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
    with TestClient(
        create_app(), base_url="http://127.0.0.1", raise_server_exceptions=False, headers=bearer()
    ) as client:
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


@pytest.mark.parametrize(
    ("path", "body", "field"),
    [
        ("/contacts", {"name": "Maria \ud83d"}, "name"),
        ("/contacts", {"name": "Maria Lopez", "new_organization": "Harbor \ud83d"}, "new_organization"),
        ("/organizations", {"name": "Harbor Foods", "notes": "\ud83d"}, "notes"),
        ("/organizations", {"name": "Harbor Foods", "website": "harbor\ud83d.example"}, "website"),
    ],
)
def test_half_an_emoji_is_refused(client, db, path, body, field):
    """Text cut in the wrong place can hold one. The database can't save it."""
    reply = client.post(f"/api{path}", content=json.dumps(body), headers={"content-type": "application/json"})
    assert reply.status_code == 422
    assert reply.json()["fields"] == {field: "This has a character that can't be saved. Type it again."}
    assert rows(db, contacts) == rows(db, organizations) == []


def test_a_whole_emoji_is_saved(client):
    assert client.post("/api/contacts", json={"name": "Maria \U0001f600"}).json()["name"] == "Maria \U0001f600"


TOO_LARGE = 2**63  # one more than SQLite can hold


@pytest.mark.parametrize("value", ["Infinity", "-Infinity", "NaN", "1e999"])
def test_a_value_that_is_not_an_amount_is_refused(client, db, value):
    body = f'{{"name": "Renewal", "stage": "New", "value": {value}}}'
    reply = client.post("/api/deals", content=body, headers={"content-type": "application/json"})
    assert reply.status_code == 422
    assert reply.json()["fields"] == {"value": "Enter an amount, such as $48,000."}
    assert rows(db, deals) == []


@pytest.mark.parametrize(
    ("path", "body", "field"),
    [
        ("/deals", {"name": "Renewal", "stage": "New", "organization_id": TOO_LARGE}, "organization_id"),
        ("/deals", {"name": "Renewal", "stage": "New", "main_contact_id": TOO_LARGE}, "main_contact_id"),
        ("/contacts", {"name": "Maria Lopez", "organization_id": TOO_LARGE}, "organization_id"),
        ("/activities", {"type": "Call", "description": "Spoke", "contact_id": TOO_LARGE}, "contact_id"),
        ("/activities", {"type": "Call", "description": "Spoke", "deal_id": TOO_LARGE}, "deal_id"),
        ("/deals/1/undo-move", {"stage_change_id": TOO_LARGE}, "stage_change_id"),
        ("/deals/1/move", {"stage": "New", "before_id": TOO_LARGE}, "before_id"),
    ],
)
def test_a_record_number_too_large_for_the_database_is_refused(client, path, body, field):
    reply = client.post(f"/api{path}", json=body)
    assert reply.status_code == 422
    assert list(reply.json()["fields"]) == [field]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        (method, path.replace("{id}", str(TOO_LARGE)))
        for kind in ("organizations", "contacts", "deals")
        for method, path in [
            ("GET", f"/{kind}/{{id}}"),
            ("PATCH", f"/{kind}/{{id}}"),
            ("DELETE", f"/{kind}/{{id}}"),
            ("GET", f"/{kind}/{{id}}/delete-preview"),
        ]
    ]
    + [
        ("GET", f"/contacts/{TOO_LARGE}/timeline"),
        ("GET", f"/deals/{TOO_LARGE}/timeline"),
        ("PATCH", f"/activities/{TOO_LARGE}"),
        ("DELETE", f"/activities/{TOO_LARGE}"),
    ],
)
def test_so_is_one_in_an_address(db, method, path):
    with TestClient(
        create_app(), base_url="http://127.0.0.1", raise_server_exceptions=False, headers=bearer()
    ) as client:
        reply = client.request(method, f"/api{path}", json={} if method == "PATCH" else None)
    assert reply.status_code == 422
