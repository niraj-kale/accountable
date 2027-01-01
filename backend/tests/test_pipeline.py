from datetime import date, timedelta
from itertools import permutations

import pytest

from accountable import pipeline, rules
from accountable.auth import Person
from accountable.tables import contacts, deals, stage_changes
from accountable.who import remember

from .helpers import DAY, SAM, add_column, add_contact, add_deal, add_organization, column, row, rows

OLD_DATE = date(2026, 12, 1)
SOMEONE = Person(SAM["sub"], SAM["name"], SAM["email"])


def move(client, deal_id, stage, before=None):
    return client.post(f"/api/deals/{deal_id}/move", json={"stage": stage, "before_id": before})


# The list the board and the table share


def test_the_list_has_everything_a_card_and_a_row_need(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db, organization_id=organization_id)
    deal_id = add_deal(
        db,
        stage="Proposal",
        organization_id=organization_id,
        main_contact_id=contact_id,
        value=48000,
        close_date=DAY - timedelta(days=1),
        position=2.5,
    )
    assert client.get("/api/deals").json() == [
        {
            "id": deal_id,
            "name": "Renewal",
            "organization_id": organization_id,
            "organization_name": "Harbor Foods",
            "main_contact_id": contact_id,
            "main_contact_name": "Maria Lopez",
            "stage": "Proposal",
            "value": 48000,
            "probability": 50,
            "close_date": "2026-10-14",
            "position": 2.5,
            "late": True,
            "added_by": None,
            "changed_by": None,
        }
    ]


def test_the_list_works_for_a_deal_with_only_a_name_and_stage(client, db):
    add_deal(db)
    deal = client.get("/api/deals").json()[0]
    assert (deal["organization_name"], deal["main_contact_name"], deal["value"], deal["close_date"]) == (None,) * 4
    assert deal["late"] is False


# Changing stage (DEAL-1, DEAL-2, DEAL-5, DEAL-6)


@pytest.mark.parametrize(("start", "end"), list(permutations(rules.STAGE_NAMES, 2)))
def test_every_change_of_stage(client, db, start, end):
    deal_id = add_deal(db, stage=start, probability=33 if start in rules.OPEN_STAGES else 100, close_date=OLD_DATE)
    reply = move(client, deal_id, end)
    assert reply.status_code == 200

    saved = row(db, deals, deal_id)
    assert saved["stage"] == end
    assert saved["probability"] == rules.USUAL_PROBABILITY[end]
    assert saved["close_date"] == (DAY if end in ("Won", "Lost") else OLD_DATE)

    entry = rows(db, stage_changes)
    assert len(entry) == 1
    assert (entry[0]["from_stage"], entry[0]["to_stage"], entry[0]["changed_on"]) == (start, end, DAY)
    assert reply.json()["stage_change_id"] == entry[0]["id"]
    assert reply.json()["deal"] == client.get("/api/deals").json()[0]


def test_a_probability_set_by_hand_lasts_until_the_stage_changes(client, db):
    deal_id = add_deal(db, stage="Qualified", probability=40)
    other = add_deal(db, "Other", "Qualified", position=1.0)
    move(client, deal_id, "Qualified", None)
    assert row(db, deals, deal_id)["probability"] == 40
    move(client, deal_id, "Proposal")
    assert row(db, deals, deal_id)["probability"] == 50
    assert row(db, deals, other)["probability"] == 25


def test_reordering_a_column_adds_nothing_to_the_timeline(client, db):
    ids = add_column(db, "Won", "ABC")
    before = row(db, deals, ids["C"])
    reply = move(client, ids["C"], "Won", ids["A"]).json()
    assert reply["stage_change_id"] is None
    assert reply["new_customer"] is None
    assert rows(db, stage_changes) == []
    after = row(db, deals, ids["C"])
    assert {**after, "position": None} == {**before, "position": None, "updated_by": SAM["sub"]}


# Winning (DEAL-4)


@pytest.mark.parametrize("status", ["Lead", "Qualified"])
def test_a_win_makes_the_main_contact_a_customer(client, db, status):
    contact_id = add_contact(db, status=status)
    deal_id = add_deal(db, stage="Negotiation", main_contact_id=contact_id)
    assert move(client, deal_id, "Won").json()["new_customer"] == "Maria Lopez"
    assert row(db, contacts, contact_id)["status"] == "Customer"


def test_a_win_for_someone_who_is_already_a_customer_says_nothing_new(client, db):
    contact_id = add_contact(db, status="Customer")
    deal_id = add_deal(db, main_contact_id=contact_id)
    assert move(client, deal_id, "Won").json()["new_customer"] is None


def test_a_win_without_a_main_contact_works(client, db):
    assert move(client, add_deal(db), "Won").json()["new_customer"] is None


@pytest.mark.parametrize("stage", ["Qualified", "Proposal", "Negotiation", "Lost"])
def test_nothing_else_changes_a_contacts_status(client, db, stage):
    contact_id = add_contact(db)
    move(client, add_deal(db, main_contact_id=contact_id), stage)
    assert row(db, contacts, contact_id)["status"] == "Lead"


def test_moving_a_won_deal_back_leaves_the_contact_a_customer(client, db):
    contact_id = add_contact(db)
    deal_id = add_deal(db, main_contact_id=contact_id)
    move(client, deal_id, "Won")
    move(client, deal_id, "Proposal")
    assert row(db, contacts, contact_id)["status"] == "Customer"


# Where a card lands (PIPE-2)


@pytest.mark.parametrize(("before", "expected"), [("A", "XABCD"), ("B", "AXBCD"), ("D", "ABCXD"), (None, "ABCDX")])
def test_a_card_from_another_column_lands_where_it_was_dropped(client, db, before, expected):
    ids = add_column(db, "Proposal", "ABCD")
    card = add_deal(db, "X", "New")
    assert move(client, card, "Proposal", ids.get(before)).status_code == 200
    assert column(db, "Proposal") == expected
    assert column(db, "New") == ""


@pytest.mark.parametrize(
    ("card", "before", "expected"),
    [("C", "A", "CABD"), ("A", "D", "BCAD"), ("A", None, "BCDA"), ("B", "C", "ABCD"), ("D", "B", "ADBC")],
)
def test_a_card_can_change_place_within_its_column(client, db, card, before, expected):
    ids = add_column(db, "New", "ABCD")
    assert move(client, ids[card], "New", ids.get(before)).status_code == 200
    assert column(db, "New") == expected


def test_a_card_can_be_dropped_in_an_empty_column(client, db):
    move(client, add_deal(db, "X"), "Lost")
    assert column(db, "Lost") == "X"


def test_60_drops_into_the_same_gap_all_land_in_order(client, db):
    ids = add_column(db, "Proposal", "AB")
    cards = "".join(chr(0x4E00 + i) for i in range(60))
    for name in cards:
        assert move(client, add_deal(db, name), "Proposal", ids["B"]).status_code == 200
    assert column(db, "Proposal") == f"A{cards}B"


def test_a_card_whose_neighbor_has_left_the_column_does_not_move(client, db):
    ids = add_column(db, "Proposal", "AB")
    card = add_deal(db, "X")
    move(client, ids["B"], "Won")
    reply = move(client, card, "Proposal", ids["B"])
    assert reply.status_code == 409
    assert reply.json()["message"]
    assert column(db, "New") == "X"
    assert len(rows(db, stage_changes)) == 1


def test_a_card_cannot_go_before_itself(client, db):
    card = add_deal(db, "X")
    assert move(client, card, "New", card).status_code == 409


def test_a_stage_changed_somewhere_else_puts_the_deal_at_the_top(db):
    add_column(db, "Proposal", "AB")
    card = add_deal(db, "X")
    with db.write() as conn:
        pipeline.change_stage(conn, card, "Proposal", DAY, remember(conn, SOMEONE), at_top=True)
    assert column(db, "Proposal") == "XAB"


def test_a_date_and_probability_given_with_the_change_are_kept(db):
    card = add_deal(db, "X")
    with db.write() as conn:
        pipeline.change_stage(
            conn, card, "Negotiation", DAY, remember(conn, SOMEONE), at_top=True, probability=90, close_date=OLD_DATE
        )
    saved = row(db, deals, card)
    assert (saved["probability"], saved["close_date"]) == (90, OLD_DATE)


# Moves that can't be made


def test_moving_a_deal_that_is_gone(client):
    reply = move(client, 999, "Won")
    assert reply.status_code == 404
    assert reply.json()["message"] == "This deal no longer exists."


def test_moving_to_a_stage_that_does_not_exist(client, db):
    reply = move(client, add_deal(db), "Maybe")
    assert reply.status_code == 422
    assert "stage" in reply.json()["fields"]
