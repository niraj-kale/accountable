from datetime import timedelta

import pytest

from accountable.tables import activities, contacts, deals, organizations

from .helpers import DAY, add_activity, add_contact, add_deal, add_organization, add_stage_change, row, rows
from .test_organizations import fields


@pytest.fixture
def organization_id(db):
    return add_organization(db)


def test_add_and_list(client, organization_id):
    body = {
        "name": "Maria Lopez",
        "email": "maria@harbor.example",
        "phone": "(212) 555-0100",
        "job_title": "Buyer",
        "status": "Qualified",
        "organization_id": organization_id,
    }
    added = client.post("/api/contacts", json=body)
    assert added.status_code == 201
    expected = {**body, "id": added.json()["id"], "organization_name": "Harbor Foods", "last_activity": None}
    expected |= {"added_by": "Sam Reed", "changed_by": None}
    assert added.json() == expected
    assert client.get("/api/contacts").json() == [expected]


def test_only_a_name_is_needed_and_a_new_contact_is_a_lead(client):
    reply = client.post("/api/contacts", json={"name": "Maria"}).json()
    assert reply["status"] == "Lead"
    assert reply["organization_id"] is None


def test_opening_one_shows_the_deals_where_they_are_the_main_contact(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    add_deal(db, "Something else")
    page = client.get(f"/api/contacts/{contact_id}").json()
    assert page["name"] == "Maria Lopez"
    assert [d["id"] for d in page["deals"]] == [deal_id]


def test_only_the_fields_sent_change(client, db, organization_id):
    contact_id = add_contact(db, email="maria@harbor.example", organization_id=organization_id, status="Qualified")
    reply = client.patch(f"/api/contacts/{contact_id}", json={"job_title": "Buyer"}).json()
    assert (reply["job_title"], reply["email"], reply["organization_id"], reply["status"]) == (
        "Buyer",
        "maria@harbor.example",
        organization_id,
        "Qualified",
    )
    cleared = client.patch(f"/api/contacts/{contact_id}", json={"organization_id": None, "email": " "}).json()
    assert (cleared["organization_id"], cleared["organization_name"], cleared["email"]) == (None, None, None)


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        ({"name": " "}, {"name": "Enter a name."}),
        ({"name": "x" * 201}, {"name": "Use 200 characters or fewer."}),
        ({"name": "x", "phone": "1" * 301}, {"phone": "Use 300 characters or fewer."}),
        ({"name": "x", "status": "Friend"}, {"status": "Choose one from the list."}),
        ({"name": "", "status": "Friend"}, {"name": "Enter a name.", "status": "Choose one from the list."}),
        (
            {"name": "x", "organization_id": 99},
            {"organization_id": "This organization no longer exists. Choose another."},
        ),
    ],
)
def test_what_is_refused(client, body, expected):
    assert fields(client.post("/api/contacts", json=body)) == expected


# Adding an organization from inside the form (REC-6)


def test_a_new_organization_is_added_with_the_contact(client, db):
    reply = client.post("/api/contacts", json={"name": "Maria", "new_organization": " Harbor Foods "}).json()
    assert reply["organization_name"] == "Harbor Foods"
    assert reply["organization_id"] == rows(db, organizations)[0]["id"]


def test_a_new_organization_can_be_added_while_editing(client, db):
    contact_id = add_contact(db)
    reply = client.patch(f"/api/contacts/{contact_id}", json={"new_organization": "Harbor Foods"}).json()
    assert reply["organization_name"] == "Harbor Foods"


def test_a_new_organization_is_not_kept_if_the_contact_is_refused(client, db):
    fields(client.post("/api/contacts", json={"name": "", "new_organization": "Harbor Foods"}))
    assert client.patch("/api/contacts/99", json={"new_organization": "Harbor Foods"}).status_code == 404
    assert rows(db, organizations) == []


# Deleting (REC-7, TAB-3)


def test_deleting_keeps_deals_and_removes_their_own_activities(client, db):
    contact_id, other = add_contact(db), add_contact(db, "Tom")
    first = add_deal(db, main_contact_id=contact_id)
    add_deal(db, "Second", main_contact_id=contact_id)
    add_activity(db, contact_id=contact_id)
    add_activity(db, contact_id=contact_id, follow_up_on=DAY)
    add_activity(db, contact_id=contact_id, follow_up_on=DAY, done=True)
    kept = [add_activity(db, deal_id=first, follow_up_on=DAY), add_activity(db, contact_id=other)]

    preview = client.get(f"/api/contacts/{contact_id}/delete-preview").json()
    assert preview == {"contacts": 0, "deals": 2, "entries": 3, "open_follow_ups": 1}
    assert client.delete(f"/api/contacts/{contact_id}").status_code == 204
    assert [c["id"] for c in rows(db, contacts)] == [other]
    assert [d["main_contact_id"] for d in rows(db, deals)] == [None, None]
    assert [a["id"] for a in rows(db, activities)] == kept


# Last activity


def test_last_activity_is_the_latest_on_the_contact_or_their_deals(client, db):
    contact_id, other = add_contact(db), add_contact(db, "Tom")
    mine = add_deal(db, main_contact_id=contact_id)
    theirs = add_deal(db, "Theirs", main_contact_id=other)

    def last(id: int = contact_id):
        return next(c["last_activity"] for c in client.get("/api/contacts").json() if c["id"] == id)

    assert last() is None
    add_stage_change(db, mine, "New", "Qualified", DAY)
    assert last() is None
    add_activity(db, contact_id=contact_id, happened_on=DAY - timedelta(days=9))
    assert last() == "2026-10-06"
    add_activity(db, deal_id=mine, happened_on=DAY - timedelta(days=5))
    assert last() == "2026-10-10"
    add_activity(db, deal_id=theirs, happened_on=DAY)
    assert last() == "2026-10-10"
    assert last(other) == "2026-10-15"

    client.patch(f"/api/deals/{mine}", json={"main_contact_id": other})
    assert last() == "2026-10-06"
    assert client.get(f"/api/contacts/{contact_id}").json()["last_activity"] == "2026-10-06"


def test_a_missing_contact(client):
    for reply in (
        client.get("/api/contacts/9"),
        client.patch("/api/contacts/9", json={"name": "x"}),
        client.delete("/api/contacts/9"),
        client.get("/api/contacts/9/delete-preview"),
    ):
        assert reply.status_code == 404
        assert reply.json()["message"] == "This contact no longer exists."


def test_editing_a_contacts_status_by_hand(client, db):
    contact_id = add_contact(db, status="Customer")
    client.patch(f"/api/contacts/{contact_id}", json={"status": "Lead"})
    assert row(db, contacts, contact_id)["status"] == "Lead"
