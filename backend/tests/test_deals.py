from datetime import timedelta

import pytest

from accountable.tables import activities, contacts, deals, organizations, stage_changes

from .helpers import (
    DAY,
    SAM,
    add_activity,
    add_column,
    add_contact,
    add_deal,
    add_organization,
    add_stage_change,
    column,
    row,
    rows,
)
from .test_organizations import fields

TOMORROW = (DAY + timedelta(days=1)).isoformat()
TODAY = DAY.isoformat()


def add_by_form(client, **body):
    return client.post("/api/deals", json={"name": "Renewal", "stage": "New", **body})


def edit(client, deal_id, **body):
    return client.patch(f"/api/deals/{deal_id}", json=body)


# Adding


def test_add_and_open(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db)
    body = {
        "name": "Renewal",
        "stage": "Proposal",
        "organization_id": organization_id,
        "main_contact_id": contact_id,
        "value": 48000,
        "probability": 60,
        "close_date": "2026-12-31",
    }
    added = client.post("/api/deals", json=body)
    assert added.status_code == 201
    assert added.json()["deal"] | body == added.json()["deal"]
    assert (added.json()["stage_change_id"], added.json()["new_customer"]) == (None, None)
    assert client.get(f"/api/deals/{added.json()['deal']['id']}").json() == added.json()["deal"]


def test_only_a_name_and_stage_are_needed(client):
    deal = add_by_form(client, stage="Qualified").json()["deal"]
    assert (deal["probability"], deal["value"], deal["close_date"]) == (25, None, None)
    assert add_by_form(client, probability=None).json()["deal"]["probability"] == 10


def test_a_new_deal_goes_to_the_top_of_its_column_and_adds_nothing_to_the_timeline(client, db):
    add_column(db, "Proposal", "AB")
    add_by_form(client, name="X", stage="Proposal")
    assert column(db, "Proposal") == "XAB"
    assert rows(db, stage_changes) == []


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        ({"name": ""}, {"name": "Enter a name."}),
        ({"stage": "Maybe"}, {"stage": "Choose one from the list."}),
        ({"stage": None}, {"stage": "Choose one from the list."}),
        ({"value": -1}, {"value": "Use 0 or more."}),
        ({"value": 1_000_000_000}, {"value": "Use $999,999,999 or less."}),
        ({"value": 10.5}, {"value": "Use whole dollars, without cents."}),
        ({"value": "lots"}, {"value": "Enter an amount, such as $48,000."}),
        ({"probability": 101}, {"probability": "Use a whole number from 0 to 100."}),
        ({"probability": -1}, {"probability": "Use a whole number from 0 to 100."}),
        ({"probability": 12.5}, {"probability": "Use a whole number from 0 to 100."}),
        ({"close_date": "1999-12-31"}, {"close_date": "Use a date from 2000 to 2100."}),
        ({"close_date": "2101-01-01"}, {"close_date": "Use a date from 2000 to 2100."}),
        ({"close_date": "2026-02-30"}, {"close_date": "Enter a date, such as Dec 31, 2026."}),
        ({"organization_id": 99}, {"organization_id": "This organization no longer exists. Choose another."}),
        ({"main_contact_id": 99}, {"main_contact_id": "This contact no longer exists. Choose another."}),
    ],
)
def test_what_is_refused(client, db, body, expected):
    assert fields(add_by_form(client, **body)) == expected
    assert rows(db, deals) == []


@pytest.mark.parametrize("value", [0, 999_999_999])
def test_the_smallest_and_largest_value(client, value):
    assert add_by_form(client, value=value).json()["deal"]["value"] == value


def test_a_late_deal(client):
    assert add_by_form(client, close_date="2026-10-14").json()["deal"]["late"] is True
    assert add_by_form(client, close_date=TODAY).json()["deal"]["late"] is False


# Editing


def test_only_the_fields_sent_change(client, db):
    deal_id = add_deal(db, stage="Proposal", value=500, probability=65, close_date=DAY)
    before = row(db, deals, deal_id)
    edit(client, deal_id, name="New name")
    assert row(db, deals, deal_id) == before | {"name": "New name", "updated_by": SAM["sub"]}
    edit(client, deal_id, value=None, close_date=None)
    assert row(db, deals, deal_id) == before | {
        "name": "New name",
        "value": None,
        "close_date": None,
        "updated_by": SAM["sub"],
    }
    assert rows(db, stage_changes) == []


def test_a_probability_left_empty_goes_back_to_the_usual_one(client, db):
    deal_id = add_deal(db, stage="Proposal", probability=65)
    assert edit(client, deal_id, probability=None).json()["deal"]["probability"] == 50


def test_changing_the_stage_works_like_a_move_to_the_top(client, db):
    add_column(db, "Negotiation", "AB")
    deal_id = add_deal(db, "X", "New", close_date=DAY + timedelta(days=40), probability=15)
    reply = edit(client, deal_id, stage="Negotiation").json()
    assert (reply["deal"]["stage"], reply["deal"]["probability"]) == ("Negotiation", 75)
    assert reply["deal"]["close_date"] == "2026-11-24"
    assert column(db, "Negotiation") == "XAB"
    change = rows(db, stage_changes)[0]
    assert reply["stage_change_id"] == change["id"]
    assert (change["from_stage"], change["to_stage"], change["prev_probability"]) == ("New", "Negotiation", 15)


def test_a_date_and_probability_sent_with_the_stage_are_kept(client, db):
    deal_id = add_deal(db)
    deal = edit(client, deal_id, stage="Proposal", probability=80, close_date=TOMORROW).json()["deal"]
    assert (deal["probability"], deal["close_date"]) == (80, TOMORROW)
    deal = edit(client, deal_id, stage="Won", probability=100, close_date="2026-10-01").json()["deal"]
    assert (deal["probability"], deal["close_date"]) == (100, "2026-10-01")
    deal = edit(client, deal_id, stage="New", probability=None, close_date=None).json()["deal"]
    assert (deal["probability"], deal["close_date"]) == (10, None)


def test_sending_the_same_stage_again_changes_nothing(client, db):
    ids = add_column(db, "Proposal", "ABC")
    reply = edit(client, ids["B"], stage="Proposal", name="B").json()
    assert reply["stage_change_id"] is None
    assert column(db, "Proposal") == "ABC"


# Won and Lost (DEAL-2, DEAL-3)


@pytest.mark.parametrize(("stage", "fixed", "word"), [("Won", 100, "won"), ("Lost", 0, "lost")])
def test_the_rules_for_closed_deals(client, db, stage, fixed, word):
    assert add_by_form(client, stage=stage).json()["deal"]["close_date"] == TODAY
    closed = add_deal(db, stage=stage)
    opened = add_deal(db)
    needs_date = {"close_date": f"A {word} deal needs a close date."}
    not_yet = {"close_date": f"A {word} deal can't have a close date in the future."}
    always = {"probability": f"A {word} deal is always {fixed}%."}

    for send in (
        lambda **body: add_by_form(client, **{"stage": stage, "close_date": TODAY, **body}),
        lambda **body: edit(client, opened, **{"stage": stage, "close_date": TODAY, **body}),
        lambda **body: edit(client, closed, **body),
    ):
        assert fields(send(close_date=None)) == needs_date
        assert fields(send(close_date=TOMORROW)) == not_yet
        assert fields(send(probability=50)) == always
        assert fields(send(probability=50, close_date=None)) == always | needs_date
    assert edit(client, closed, probability=fixed, close_date="2026-01-31").status_code == 200
    assert row(db, deals, opened)["stage"] == "New"


# Winning makes the main contact a customer, wherever it happens (DEAL-4)


def test_a_new_deal_added_as_won_makes_its_contact_a_customer(client, db):
    contact_id = add_contact(db)
    reply = add_by_form(client, stage="Won", main_contact_id=contact_id).json()
    assert reply["new_customer"] == "Maria Lopez"
    assert row(db, contacts, contact_id)["status"] == "Customer"


def test_a_deal_won_from_a_form_makes_its_new_main_contact_a_customer(client, db):
    before, after = add_contact(db, "Before"), add_contact(db, "After")
    deal_id = add_deal(db, main_contact_id=before)
    reply = edit(client, deal_id, stage="Won", main_contact_id=after).json()
    assert reply["new_customer"] == "After"
    assert [c["status"] for c in rows(db, contacts)] == ["Lead", "Customer"]


def test_changing_the_contact_of_a_deal_already_won_changes_no_status(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, stage="Won")
    assert edit(client, deal_id, main_contact_id=contact_id).json()["new_customer"] is None
    assert row(db, contacts, contact_id)["status"] == "Lead"


# Adding names from inside the form (REC-6)


def test_a_new_organization_and_contact_are_added_with_the_deal(client, db):
    deal = add_by_form(client, new_organization="Harbor Foods", new_main_contact="Maria Lopez").json()["deal"]
    assert (deal["organization_name"], deal["main_contact_name"]) == ("Harbor Foods", "Maria Lopez")
    contact = rows(db, contacts)[0]
    assert (contact["organization_id"], contact["status"]) == (deal["organization_id"], "Lead")


def test_a_contact_added_while_editing_gets_the_deals_organization(client, db):
    organization_id = add_organization(db)
    deal_id = add_deal(db, organization_id=organization_id)
    edit(client, deal_id, new_main_contact="Maria Lopez")
    assert rows(db, contacts)[0]["organization_id"] == organization_id


def test_a_contact_added_with_a_won_deal_is_a_customer(client, db):
    reply = add_by_form(client, stage="Won", new_main_contact="Maria Lopez").json()
    assert reply["new_customer"] == "Maria Lopez"
    assert rows(db, contacts)[0]["status"] == "Customer"


def test_new_names_are_not_kept_if_the_deal_is_refused(client, db):
    names = {"new_organization": "Harbor Foods", "new_main_contact": "Maria Lopez"}
    fields(add_by_form(client, name="", **names))
    fields(add_by_form(client, stage="Won", close_date=TOMORROW, **names))
    assert fields(add_by_form(client, new_organization="x" * 201)) == {
        "new_organization": "Use 200 characters or fewer."
    }
    assert rows(db, organizations) == rows(db, contacts) == rows(db, deals) == []


# Deleting (REC-7)


def test_deleting_removes_its_timeline_and_the_preview_counts_it(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    add_activity(db, deal_id=deal_id, follow_up_on=DAY)
    add_activity(db, deal_id=deal_id)
    add_stage_change(db, deal_id, "New", "Qualified")
    kept = add_activity(db, contact_id=contact_id)
    preview = client.get(f"/api/deals/{deal_id}/delete-preview").json()
    assert preview == {"contacts": 0, "deals": 0, "entries": 3, "open_follow_ups": 1}
    assert client.delete(f"/api/deals/{deal_id}").status_code == 204
    assert rows(db, deals) == rows(db, stage_changes) == []
    assert [a["id"] for a in rows(db, activities)] == [kept]
    assert len(rows(db, contacts)) == 1


def test_a_missing_deal(client):
    for reply in (
        client.get("/api/deals/9"),
        edit(client, 9, name="x"),
        client.delete("/api/deals/9"),
        client.get("/api/deals/9/delete-preview"),
    ):
        assert reply.status_code == 404
        assert reply.json()["message"] == "This deal no longer exists."
