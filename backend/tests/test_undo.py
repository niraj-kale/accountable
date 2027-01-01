from datetime import date

import pytest
from sqlalchemy import delete, insert, update

from accountable.tables import contacts, deals, stage_changes

from .helpers import DAY, SAM, add_column, add_contact, add_deal, column, row, rows

OLD_DATE = date(2026, 12, 1)


def move(client, deal_id, stage, before=None) -> dict:
    reply = client.post(f"/api/deals/{deal_id}/move", json={"stage": stage, "before_id": before})
    assert reply.status_code == 200
    return reply.json()


def undo(client, deal_id, stage_change_id):
    return client.post(f"/api/deals/{deal_id}/undo-move", json={"stage_change_id": stage_change_id})


@pytest.fixture
def contact_id(db):
    return add_contact(db, status="Qualified")


@pytest.fixture
def deal_id(db, contact_id):
    """The middle card of three, with a probability set by hand."""
    add_deal(db, "A", "Proposal", position=0.0)
    middle = add_deal(
        db, "X", "Proposal", position=1.0, probability=65, close_date=OLD_DATE, main_contact_id=contact_id
    )
    add_deal(db, "B", "Proposal", position=2.0)
    return middle


@pytest.mark.parametrize("stage", ["Won", "Lost"])
def test_undo_puts_everything_back(client, db, deal_id, contact_id, stage):
    before = row(db, deals, deal_id)
    moved = move(client, deal_id, stage)
    reply = undo(client, deal_id, moved["stage_change_id"])
    assert reply.status_code == 200
    assert reply.json()["stage"] == "Proposal"
    assert row(db, deals, deal_id) == before | {"updated_by": SAM["sub"]}
    assert row(db, contacts, contact_id)["status"] == "Qualified"
    assert rows(db, stage_changes) == []
    assert column(db, "Proposal") == "AXB"


def test_undo_clears_a_close_date_that_was_empty(client, db):
    card = add_deal(db)
    undo(client, card, move(client, card, "Lost")["stage_change_id"])
    assert row(db, deals, card)["close_date"] is None


@pytest.mark.parametrize(
    "change",
    [
        lambda: update(deals).values(close_date=OLD_DATE),
        lambda: update(deals).values(probability=99),
        lambda: update(deals).values(position=55.5),
        lambda: update(deals).values(stage="Lost"),
        lambda: update(contacts).values(status="Lead"),
        lambda: delete(contacts),
    ],
    ids=["close date", "probability", "place", "stage", "contact's status", "contact deleted"],
)
def test_undo_refuses_when_anything_has_changed_since(client, db, deal_id, change):
    moved = move(client, deal_id, "Won")
    with db.write() as conn:
        conn.execute(change())
    before = (row(db, deals, deal_id), rows(db, contacts), rows(db, stage_changes))
    reply = undo(client, deal_id, moved["stage_change_id"])
    assert reply.status_code == 409
    assert "has changed since" in reply.json()["message"]
    assert (row(db, deals, deal_id), rows(db, contacts), rows(db, stage_changes)) == before


def test_undo_refuses_after_a_later_move(client, db, deal_id):
    first = move(client, deal_id, "Won")
    move(client, deal_id, "Lost")
    move(client, deal_id, "Won")
    assert undo(client, deal_id, first["stage_change_id"]).status_code == 409
    assert row(db, deals, deal_id)["stage"] == "Won"


def test_undo_refuses_after_the_card_is_moved_within_its_column(client, db, deal_id):
    ids = add_column(db, "Won", "CD")
    moved = move(client, deal_id, "Won", ids["C"])
    move(client, deal_id, "Won", ids["D"])
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 409
    assert column(db, "Won") == "CXD"


def test_undo_refuses_a_move_that_was_not_into_won_or_lost(client, db, deal_id):
    moved = move(client, deal_id, "Negotiation")
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 409
    assert row(db, deals, deal_id)["stage"] == "Negotiation"


def test_undo_works_only_once(client, db, deal_id):
    moved = move(client, deal_id, "Won")
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 200
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 409


def test_undo_for_a_deal_that_is_gone(client):
    assert undo(client, 999, 1).status_code == 404


def test_a_contact_who_won_another_deal_since_stays_a_customer(client, db, deal_id, contact_id):
    moved = move(client, deal_id, "Won")
    other = add_deal(db, "Other", main_contact_id=contact_id)
    move(client, other, "Won")
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 200
    assert row(db, deals, deal_id)["stage"] == "Proposal"
    assert row(db, contacts, contact_id)["status"] == "Customer"


def test_a_contact_with_a_new_deal_added_as_won_since_stays_a_customer(client, db, deal_id, contact_id):
    moved = move(client, deal_id, "Won")
    add_deal(db, "Added as won", "Won", main_contact_id=contact_id, position=9.0)
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 200
    assert row(db, contacts, contact_id)["status"] == "Customer"


def test_an_earlier_win_does_not_stop_the_status_going_back(client, db, contact_id):
    """They were set back to a lead by hand after an old win."""
    with db.write() as conn:
        conn.execute(
            insert(deals).values(
                name="Old", stage="Won", probability=100, position=5, main_contact_id=contact_id, close_date=DAY
            )
        )
    card = add_deal(db, main_contact_id=contact_id)
    moved = move(client, card, "Won")
    undo(client, card, moved["stage_change_id"])
    assert row(db, contacts, contact_id)["status"] == "Qualified"


def test_undoing_a_second_win_leaves_the_first_ones_customer(client, db, deal_id, contact_id):
    move(client, deal_id, "Won")
    other = add_deal(db, "Other", main_contact_id=contact_id)
    second = move(client, other, "Won")
    undo(client, other, second["stage_change_id"])
    assert row(db, contacts, contact_id)["status"] == "Customer"


def win_several(client, db, contact_id, count) -> list[tuple[int, int]]:
    """Wins that many deals with the same main contact. Returns each deal with its change of stage."""
    cards = [add_deal(db, f"Deal {i}", main_contact_id=contact_id) for i in range(count)]
    return [(card, move(client, card, "Won")["stage_change_id"]) for card in cards]


@pytest.mark.parametrize("order", [(0, 1), (1, 0), (0, 1, 2), (0, 2, 1), (1, 0, 2), (1, 2, 0), (2, 0, 1), (2, 1, 0)])
def test_undoing_every_win_puts_the_status_back_whatever_the_order(client, db, contact_id, order):
    wins = win_several(client, db, contact_id, len(order))
    for i, place in enumerate(order):
        assert row(db, contacts, contact_id)["status"] == "Customer", f"{len(order) - i} still won"
        assert undo(client, *wins[place]).status_code == 200
    assert row(db, contacts, contact_id)["status"] == "Qualified"


def test_undoing_every_win_puts_the_status_back_when_the_second_deal_is_newer_than_the_first_win(
    client, db, contact_id
):
    [first] = win_several(client, db, contact_id, 1)
    [second] = win_several(client, db, contact_id, 1)
    undo(client, *first)
    undo(client, *second)
    assert row(db, contacts, contact_id)["status"] == "Qualified"


def test_undoing_every_win_keeps_a_status_set_by_hand_between_them(client, db, contact_id):
    [first] = win_several(client, db, contact_id, 1)
    with db.write() as conn:
        conn.execute(update(contacts).values(status="Lead"))
    [second] = win_several(client, db, contact_id, 1)
    undo(client, *first)
    undo(client, *second)
    assert row(db, contacts, contact_id)["status"] == "Lead"


def test_undoing_every_move_leaves_a_customer_who_also_has_a_deal_added_as_won(client, db, contact_id):
    [first] = win_several(client, db, contact_id, 1)
    add_deal(db, "Added as won", "Won", main_contact_id=contact_id, position=9.0)
    [second] = win_several(client, db, contact_id, 1)
    undo(client, *first)
    undo(client, *second)
    assert row(db, contacts, contact_id)["status"] == "Customer"


def test_undo_finds_the_exact_place_after_its_column_is_renumbered(client, db, deal_id):
    moved = move(client, deal_id, "Won")
    last = rows(db, deals)[2]["id"]
    for i in range(40):  # enough drops into one gap to renumber the column
        move(client, add_deal(db, chr(0x4E00 + i)), "Proposal", last)
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 200
    names = column(db, "Proposal")
    assert names.startswith("A") and names.endswith("B") and "X" in names


def test_undo_works_after_the_won_column_is_renumbered(client, db, deal_id):
    ids = add_column(db, "Won", "CD")
    moved = move(client, deal_id, "Won", ids["D"])
    for i in range(40):
        move(client, add_deal(db, chr(0x4E00 + i)), "Won", deal_id)
    assert undo(client, deal_id, moved["stage_change_id"]).status_code == 200
