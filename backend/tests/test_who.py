import pytest

from accountable import store
from accountable.tables import activities, contacts, deals, organizations, stage_changes, users
from accountable.who import display

from .conftest import TODAY
from .helpers import JO, NAMELESS, SAM, add_contact, add_deal, add_organization, bearer, row, rows

AS_JO = bearer(JO)


def stamps(db, table, id: int) -> tuple:
    record = row(db, table, id)
    return (record["created_by"], record["updated_by"])


def unstamped(db, table, id: int) -> bool:
    return stamps(db, table, id) == (None, None)


def move(client, deal_id: int, stage: str, **more):
    reply = client.post(f"/api/deals/{deal_id}/move", json={"stage": stage, **more}, headers=AS_JO)
    assert reply.status_code == 200
    return reply.json()


# Adding


def test_each_record_added_shows_who_added_it(client, db):
    for path, body in [("organizations", {"name": "Harbor Foods"}), ("contacts", {"name": "Maria Lopez"})]:
        made = client.post(f"/api/{path}", json=body).json()
        assert (made["added_by"], made["changed_by"]) == ("Sam Reed", None)
    deal = client.post("/api/deals", json={"name": "Renewal", "stage": "New"}).json()["deal"]
    assert (deal["added_by"], deal["changed_by"]) == ("Sam Reed", None)
    entry = client.post("/api/activities", json={"type": "Call", "description": "Hi", "deal_id": deal["id"]})
    assert entry.json()["added_by"] == "Sam Reed"
    assert stamps(db, activities, entry.json()["id"]) == (SAM["sub"], None)


def test_records_made_from_another_records_form_are_added_by_the_same_person(client, db):
    body = {"name": "Renewal", "stage": "New", "new_organization": "Acme", "new_main_contact": "Ann"}
    deal = client.post("/api/deals", json=body).json()["deal"]
    assert stamps(db, organizations, deal["organization_id"]) == (SAM["sub"], None)
    assert stamps(db, contacts, deal["main_contact_id"]) == (SAM["sub"], None)
    contact = client.post("/api/contacts", json={"name": "Bo", "new_organization": "Bolt"}).json()
    assert stamps(db, organizations, contact["organization_id"]) == (SAM["sub"], None)


def test_a_person_in_the_request_is_ignored(client, db):
    body = {"name": "Acme", "added_by": "Mallory", "created_by": JO["sub"], "updated_by": JO["sub"]}
    made = client.post("/api/organizations", json=body).json()
    assert made["added_by"] == "Sam Reed"
    client.patch(f"/api/organizations/{made['id']}", json={"created_by": JO["sub"]})
    assert stamps(db, organizations, made["id"]) == (SAM["sub"], None)


# Editing


def test_an_edit_shows_who_last_changed_it_and_an_empty_one_stamps_nothing(client, db):
    records = {
        "organizations": (organizations, add_organization(db)),
        "contacts": (contacts, add_contact(db)),
        "deals": (deals, add_deal(db)),
    }
    for path, (table, id) in records.items():
        client.patch(f"/api/{path}/{id}", json={}, headers=AS_JO)
        assert unstamped(db, table, id)
        client.patch(f"/api/{path}/{id}", json={"name": "New name"}, headers=AS_JO)
        assert stamps(db, table, id) == (None, JO["sub"])
        client.patch(f"/api/{path}/{id}", json={"name": "Newer name"})
        opened = client.get(f"/api/{path}/{id}").json()
        assert (opened["added_by"], opened["changed_by"]) == (None, "Sam Reed")


def test_editing_or_marking_done_an_activity_stamps_only_the_activity(client, db):
    contact_id = add_contact(db)
    body = {"type": "Call", "description": "Hi", "contact_id": contact_id, "follow_up_on": "2026-10-20"}
    id = client.post("/api/activities", json=body).json()["id"]
    client.patch(f"/api/activities/{id}", json={}, headers=AS_JO)
    assert stamps(db, activities, id) == (SAM["sub"], None)
    client.patch(f"/api/activities/{id}", json={"done": True}, headers=AS_JO)
    assert stamps(db, activities, id) == (SAM["sub"], JO["sub"])
    assert unstamped(db, contacts, contact_id)


def test_the_same_stage_and_nothing_else_stamps_nothing(client, db):
    deal_id = add_deal(db)
    client.patch(f"/api/deals/{deal_id}", json={"stage": "New"}, headers=AS_JO)
    assert unstamped(db, deals, deal_id)


def test_a_stage_chosen_in_the_form_stamps_the_deal_and_the_stage_change(client, db):
    deal_id = add_deal(db)
    client.patch(f"/api/deals/{deal_id}", json={"stage": "Proposal"}, headers=AS_JO)
    assert stamps(db, deals, deal_id) == (None, JO["sub"])
    assert [change["created_by"] for change in rows(db, stage_changes)] == [JO["sub"]]
    [entry] = client.get(f"/api/deals/{deal_id}/timeline").json()
    assert entry["added_by"] == "Jo Park"


# Moving, winning and undoing


def test_a_move_stamps_the_deal_alone_even_within_a_column(client, db):
    first = add_deal(db, "A", position=0.0)
    second = add_deal(db, "B", position=1.0)
    move(client, second, "New", before_id=first)
    assert stamps(db, deals, second) == (None, JO["sub"])
    assert unstamped(db, deals, first)


def test_cards_renumbered_to_make_room_are_not_stamped(client, db):
    first = add_deal(db, "A", position=0.0)
    second = add_deal(db, "B", position=0.0000001)
    third = add_deal(db, "C", position=5.0)
    move(client, third, "New", before_id=second)
    assert row(db, deals, second)["position"] != 0.0000001
    assert unstamped(db, deals, first)
    assert unstamped(db, deals, second)


def test_a_win_stamps_the_contact_it_made_a_customer_and_undo_stamps_both(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    saved = move(client, deal_id, "Won")
    assert stamps(db, contacts, contact_id) == (None, JO["sub"])
    reply = client.post(f"/api/deals/{deal_id}/undo-move", json={"stage_change_id": saved["stage_change_id"]})
    assert reply.json()["changed_by"] == "Sam Reed"
    assert stamps(db, contacts, contact_id) == (None, SAM["sub"])


def test_a_win_for_a_customer_stamps_the_contact_neither_way(client, db):
    contact_id = add_contact(db, status="Customer")
    deal_id = add_deal(db, main_contact_id=contact_id)
    saved = move(client, deal_id, "Won")
    assert unstamped(db, contacts, contact_id)
    client.post(f"/api/deals/{deal_id}/undo-move", json={"stage_change_id": saved["stage_change_id"]})
    assert unstamped(db, contacts, contact_id)


def test_a_deal_added_as_won_stamps_the_contact_it_made_a_customer(client, db):
    contact_id = add_contact(db)
    client.post("/api/deals", json={"name": "Done", "stage": "Won", "main_contact_id": contact_id})
    assert stamps(db, contacts, contact_id) == (None, SAM["sub"])


def test_unlinking_by_a_delete_stamps_nothing(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db, organization_id=organization_id)
    deal_id = add_deal(db, organization_id=organization_id, main_contact_id=contact_id)
    assert client.delete(f"/api/organizations/{organization_id}").status_code == 204
    assert unstamped(db, contacts, contact_id)
    assert client.delete(f"/api/contacts/{contact_id}").status_code == 204
    assert unstamped(db, deals, deal_id)


# Names


def test_sample_records_show_no_person_until_changed(client, db):
    store.seed(db, TODAY)
    for path in ("organizations", "contacts", "deals"):
        assert {(r["added_by"], r["changed_by"]) for r in client.get(f"/api/{path}").json()} == {(None, None)}
    deal = next(deal for deal in client.get("/api/deals").json() if deal["stage"] == "Won")
    assert {e["added_by"] for e in client.get(f"/api/deals/{deal['id']}/timeline").json()} == {None}
    saved = client.patch(f"/api/deals/{deal['id']}", json={"name": "Changed"}).json()["deal"]
    assert (saved["added_by"], saved["changed_by"]) == (None, "Sam Reed")


def test_the_name_falls_back_to_the_email(client):
    made = client.post("/api/organizations", json={"name": "Acme"}, headers=bearer(NAMELESS)).json()
    assert made["added_by"] == "lee@example.com"
    assert display("", "a@b.c") == "a@b.c"
    assert display("Sam", "a@b.c") == "Sam"


def test_a_changed_name_shows_after_the_next_save(client, db):
    made = client.post("/api/organizations", json={"name": "Acme"}).json()
    renamed = bearer({**SAM, "name": "Samantha Reed"})
    client.post("/api/organizations", json={"name": "Bolt"}, headers=renamed)
    assert client.get(f"/api/organizations/{made['id']}").json()["added_by"] == "Samantha Reed"
    assert [person["name"] for person in rows(db, users)] == ["Samantha Reed"]


def test_seed_and_clear_keep_the_people(client, db):
    client.post("/api/organizations", json={"name": "Acme"})
    store.seed(db, TODAY)
    store.clear(db, TODAY)
    assert [person["id"] for person in rows(db, users)] == [SAM["sub"]]


# What Postgres couldn't hold


@pytest.mark.parametrize(
    ("path", "body", "field"),
    [
        ("organizations", {"name": "A\u0000cme"}, "name"),
        ("organizations", {"name": "Acme", "website": "acme\u0000.com"}, "website"),
        ("organizations", {"name": "Acme", "notes": "\u0000"}, "notes"),
        ("contacts", {"name": "Ann", "new_organization": "B\u0000"}, "new_organization"),
    ],
)
def test_text_with_a_nul_is_refused(client, path, body, field):
    reply = client.post(f"/api/{path}", json=body)
    assert reply.status_code == 422
    assert list(reply.json()["fields"]) == [field]


@pytest.mark.parametrize("id", [2**31, 2**63 - 1])
@pytest.mark.parametrize("path", ["organizations", "contacts", "deals"])
def test_a_huge_id_is_not_found(client, path, id):
    assert client.get(f"/api/{path}/{id}").status_code == 404
