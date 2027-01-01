from datetime import date

import pytest

from .helpers import DAY, add_activity, add_contact, add_deal, add_stage_change

EARLIER, YESTERDAY = date(2026, 10, 1), date(2026, 10, 14)


def timeline(client, kind: str, id: int) -> list[dict]:
    reply = client.get(f"/api/{kind}s/{id}/timeline")
    assert reply.status_code == 200
    return reply.json()


def shown(entries: list[dict]) -> list[str]:
    return [e["description"] or f"{e['from_stage']} to {e['to_stage']}" for e in entries]


def test_newest_first_with_the_same_day_in_the_order_logged(client, db):
    deal_id = add_deal(db)
    add_activity(db, deal_id=deal_id, description="first today")
    add_activity(db, deal_id=deal_id, description="yesterday, logged late", happened_on=YESTERDAY)
    add_stage_change(db, deal_id, "New", "Qualified")
    add_activity(db, deal_id=deal_id, description="last today")
    add_activity(db, deal_id=deal_id, description="long ago", happened_on=EARLIER)
    assert shown(timeline(client, "deal", deal_id)) == [
        "last today",
        "New to Qualified",
        "first today",
        "yesterday, logged late",
        "long ago",
    ]


def test_a_stage_change_entry(client, db):
    deal_id = add_deal(db)
    id = add_stage_change(db, deal_id, "Proposal", "Negotiation")
    assert timeline(client, "deal", deal_id) == [
        {
            "kind": "stage",
            "id": id,
            "on": "2026-10-15",
            "type": None,
            "description": None,
            "follow_up_on": None,
            "next_step": None,
            "done": False,
            "overdue": False,
            "added_by": None,
            "from_stage": "Proposal",
            "to_stage": "Negotiation",
            "deal_id": deal_id,
            "deal_name": None,
        }
    ]


def test_a_contact_also_has_their_deals_entries_labeled(client, db):
    contact_id = add_contact(db)
    theirs = add_deal(db, "Renewal", main_contact_id=contact_id)
    someone_elses = add_deal(db, "Other work", main_contact_id=add_contact(db, "Tom"))
    add_activity(db, contact_id=contact_id, description="on them")
    add_activity(db, deal_id=theirs, description="on their deal")
    add_stage_change(db, theirs, "New", "Won")
    add_activity(db, deal_id=someone_elses, description="on another")
    add_stage_change(db, someone_elses, "New", "Lost")
    entries = timeline(client, "contact", contact_id)
    assert shown(entries) == ["New to Won", "on their deal", "on them"]
    assert [e["deal_name"] for e in entries] == ["Renewal", "Renewal", None]
    assert [e["deal_id"] for e in entries] == [theirs, theirs, None]


def test_the_entries_move_when_the_main_contact_changes(client, db):
    maria, tom = add_contact(db), add_contact(db, "Tom")
    deal_id = add_deal(db, main_contact_id=maria)
    add_activity(db, deal_id=deal_id, description="on the deal")
    assert shown(timeline(client, "contact", maria)) == ["on the deal"]
    client.patch(f"/api/deals/{deal_id}", json={"main_contact_id": tom})
    assert shown(timeline(client, "contact", maria)) == []
    assert shown(timeline(client, "contact", tom)) == ["on the deal"]


def test_a_deals_timeline_does_not_have_its_contacts_own_entries(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    add_activity(db, contact_id=contact_id)
    assert timeline(client, "deal", deal_id) == []


@pytest.mark.parametrize(
    ("follow_up_on", "done", "overdue"),
    [
        (YESTERDAY, False, True),
        (DAY, False, False),
        (YESTERDAY, True, False),
        (None, False, False),
    ],
)
def test_overdue(client, db, follow_up_on, done, overdue):
    deal_id = add_deal(db)
    add_activity(db, deal_id=deal_id, follow_up_on=follow_up_on, done=done)
    assert timeline(client, "deal", deal_id)[0]["overdue"] is overdue


@pytest.mark.parametrize("kind", ["contact", "deal"])
def test_a_record_that_has_gone(client, kind):
    reply = client.get(f"/api/{kind}s/9/timeline")
    assert (reply.status_code, reply.json()["message"]) == (404, f"This {kind} no longer exists.")


def test_a_move_on_the_board_and_a_change_in_the_form_each_add_one_entry(client, db):
    deal_id = add_deal(db)
    client.post(f"/api/deals/{deal_id}/move", json={"stage": "Proposal", "before_id": None})
    client.patch(f"/api/deals/{deal_id}", json={"stage": "Negotiation"})
    client.patch(f"/api/deals/{deal_id}", json={"name": "Renamed"})
    assert shown(timeline(client, "deal", deal_id)) == ["Proposal to Negotiation", "New to Proposal"]
