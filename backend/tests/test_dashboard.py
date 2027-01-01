"""Every expected figure here is worked out by hand from the few records above it."""

import json
from collections.abc import Sequence
from datetime import date, timedelta
from itertools import count
from pathlib import Path
from typing import NamedTuple

import pytest

from accountable.dashboard import figures

from .helpers import DAY, add_activity, add_contact, add_deal, add_organization, add_stage_change

TODAY = DAY  # Thursday, October 15, 2026, so the 12 months are November 2025 to October 2026
CASES = json.loads((Path(__file__).parent / "expected_revenue_cases.json").read_text())
numbers = count(1)


class Deal(NamedTuple):
    id: int
    stage: str
    value: int | None
    probability: int
    close_date: date | None


class Change(NamedTuple):
    id: int
    deal_id: int
    from_stage: str
    to_stage: str


def deal(stage: str, value: int | None = 1000, close: date | None = None, probability: int = 50) -> Deal:
    if stage in ("Won", "Lost"):
        close = close or TODAY
    return Deal(next(numbers), stage, value, probability, close)


def won(value: int, close: date) -> Deal:
    return deal("Won", value, close)


def change(of: Deal, from_stage: str, to_stage: str) -> Change:
    return Change(next(numbers), of.id, from_stage, to_stage)


# Revenue won


def test_revenue_won_this_month_and_last():
    deals = [
        won(5_000, date(2026, 10, 1)),
        won(700, TODAY),
        won(30, date(2026, 9, 30)),
        won(4, date(2026, 9, 1)),
        won(100_000, date(2026, 8, 31)),
        won(100_000, date(2025, 10, 15)),
        deal("Lost", 100_000, TODAY),
        deal("New", 100_000, TODAY),
    ]
    found = figures(deals, [], TODAY)
    assert (found.won_this_month, found.won_last_month) == (5_700, 34)


def test_last_month_in_january_is_december():
    deals = [won(10, date(2027, 1, 2)), won(20, date(2026, 12, 31))]
    found = figures(deals, [], date(2027, 1, 31))
    assert (found.won_this_month, found.won_last_month) == (10, 20)


def test_a_won_deal_with_no_value_counts_as_nothing_but_is_still_a_win():
    found = figures([deal("Won", None)], [], TODAY)
    assert found.won_this_month == 0
    assert (found.months[-1].value, found.months[-1].count) == (0, 1)


# Open pipeline


def test_open_pipeline_with_how_many_and_how_many_are_late():
    deals = [
        deal("New", 1_000, TODAY - timedelta(days=1)),
        deal("Qualified", 200, TODAY),
        deal("Proposal", None),
        deal("Negotiation", 30, date(2026, 1, 1)),
        deal("Won", 100_000),
        deal("Lost", 100_000),
    ]
    found = figures(deals, [], TODAY)
    assert (found.open_value, found.open_count, found.late_count) == (1_230, 4, 2)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_expected_revenue_is_the_shared_rule(case):
    deals = [deal("Proposal", d["value"], probability=d["probability"]) for d in case["deals"]]
    assert figures(deals, [], TODAY).expected_revenue == case["expected"]


def test_expected_revenue_leaves_out_closed_deals():
    deals = [
        deal("New", 1_000, probability=10),
        deal("Won", 9_999, probability=100),
        deal("Lost", 9_999, probability=0),
    ]
    assert figures(deals, [], TODAY).expected_revenue == 100


def test_open_pipeline_by_stage():
    deals = [
        deal("New", 1_000, probability=10),
        deal("New", 500, probability=30),
        deal("Negotiation", 1, probability=50),
        deal("Won", 9_999),
    ]
    stages = [(s.stage, s.value, s.expected, s.count) for s in figures(deals, [], TODAY).open_stages]
    assert stages == [("New", 1_500, 250, 2), ("Qualified", 0, 0, 0), ("Proposal", 0, 0, 0), ("Negotiation", 1, 1, 1)]


# The last 12 months


def test_twelve_months_ending_with_this_one():
    months = figures([], [], TODAY).months
    assert [m.month for m in months] == [date(2025, 11, 1), date(2025, 12, 1)] + [
        date(2026, month, 1) for month in range(1, 11)
    ]
    assert all((m.value, m.count) == (0, 0) for m in months)


def test_the_first_and_last_day_of_the_12_months_and_the_day_either_side():
    today = date(2026, 10, 31)
    deals = [
        won(1, date(2025, 10, 31)),
        won(20, date(2025, 11, 1)),
        won(300, date(2026, 10, 31)),
        won(4_000, date(2026, 11, 1)),
        deal("Lost", 1, date(2025, 10, 31)),
        deal("Lost", 1, date(2025, 11, 1)),
    ]
    found = figures(deals, [], today)
    assert (found.months[0].value, found.months[0].count) == (20, 1)
    assert (found.months[-1].value, found.months[-1].count) == (300, 1)
    assert sum(m.value for m in found.months) == 320
    assert (found.won_count, found.closed_count, found.win_rate) == (2, 3, 67)


def test_wins_are_counted_in_the_month_they_closed():
    deals = [
        won(10, date(2026, 2, 1)),
        won(5, date(2026, 2, 28)),
        won(7, date(2026, 3, 1)),
        deal("Lost", 9, date(2026, 2, 3)),
    ]
    by_month = {m.month.month: (m.value, m.count) for m in figures(deals, [], TODAY).months}
    assert (by_month[2], by_month[3], by_month[4]) == ((15, 2), (7, 1), (0, 0))


# Win rate


@pytest.mark.parametrize(
    ("wins", "losses", "rate"),
    [
        (0, 0, None),
        (1, 0, 100),
        (0, 1, 0),
        (1, 1, 50),
        (1, 7, 13),  # 12.5 rounds up
        (2, 1, 67),
        (1, 2, 33),
    ],
)
def test_win_rate(wins, losses, rate):
    deals = [deal("Won")] * wins + [deal("Lost")] * losses + [deal("New")] * 3
    found = figures(deals, [], TODAY)
    assert (found.win_rate, found.won_count, found.closed_count) == (rate, wins, wins + losses)


# Funnel


def funnel(deals: list[Deal], changes: Sequence[Change] = ()) -> list[int]:
    found = figures(deals, changes, TODAY).funnel
    assert [f.stage for f in found] == ["New", "Qualified", "Proposal", "Negotiation", "Won"]
    return [f.value for f in found]


@pytest.mark.parametrize(
    ("stage", "expected"),
    [
        ("New", [10, 0, 0, 0, 0]),
        ("Qualified", [10, 10, 0, 0, 0]),
        ("Proposal", [10, 10, 10, 0, 0]),
        ("Negotiation", [10, 10, 10, 10, 0]),
        ("Won", [10, 10, 10, 10, 10]),
    ],
)
def test_an_open_or_won_deal_counts_in_its_stage_and_every_one_before(stage, expected):
    assert funnel([deal(stage, 10)]) == expected


@pytest.mark.parametrize(
    ("lost_from", "expected"),
    [
        ("New", [10, 0, 0, 0, 0]),
        ("Qualified", [10, 10, 0, 0, 0]),
        ("Proposal", [10, 10, 10, 0, 0]),
        ("Negotiation", [10, 10, 10, 10, 0]),
        ("Won", [10, 10, 10, 10, 0]),
    ],
)
def test_a_lost_deal_counts_up_to_the_stage_it_was_lost_from(lost_from, expected):
    lost = deal("Lost", 10)
    assert funnel([lost], [change(lost, lost_from, "Lost")]) == expected


def test_a_deal_added_as_lost_counts_only_in_new():
    assert funnel([deal("Lost", 10)]) == [10, 0, 0, 0, 0]


def test_a_deal_lost_twice_counts_from_the_last_time():
    lost = deal("Lost", 10)
    changes = [
        change(lost, "Negotiation", "Lost"),
        change(lost, "Lost", "Qualified"),
        change(lost, "Qualified", "Lost"),
    ]
    assert funnel([lost], changes) == [10, 10, 0, 0, 0]
    assert funnel([lost], changes[::-1]) == [10, 10, 0, 0, 0]


def test_a_deal_won_by_mistake_then_lost_never_counts_as_won():
    lost = deal("Lost", 10)
    assert funnel([lost], [change(lost, "Proposal", "Won"), change(lost, "Won", "Lost")]) == [10, 10, 10, 10, 0]


def test_the_funnel_leaves_out_deals_closed_before_the_12_months():
    before = date(2025, 10, 31)
    lost = deal("Lost", 10, before)
    deals = [won(10, before), lost, deal("New", 5, before)]
    assert funnel(deals, [change(lost, "Negotiation", "Lost")]) == [5, 0, 0, 0, 0]


def test_the_share_that_carried_on_from_the_stage_before():
    deals = [deal("Won", 5), deal("Proposal", 35), deal("New", 160)]
    assert [f.carried_on for f in figures(deals, [], TODAY).funnel] == [None, 20, 100, 13, 100]


def test_there_is_no_share_of_nothing():
    assert [f.carried_on for f in figures([deal("New", 5)], [], TODAY).funnel] == [None, 0, None, None, None]


# The endpoint


def dashboard(client) -> dict:
    reply = client.get("/api/dashboard")
    assert reply.status_code == 200
    return reply.json()


def test_no_records_at_all(client):
    found = dashboard(client)
    assert (found["won_this_month"], found["open_value"], found["expected_revenue"]) == (0, 0, 0)
    assert found["win_rate"] is None
    assert (len(found["months"]), len(found["open_stages"]), len(found["funnel"])) == (12, 4, 5)
    assert (found["follow_ups"], found["recent"], found["empty"]) == ([], [], True)


@pytest.mark.parametrize("add", [add_organization, add_contact, add_deal])
def test_it_is_not_empty_once_there_is_a_record_of_any_kind(client, db, add):
    add(db)
    assert dashboard(client)["empty"] is False


def test_it_agrees_with_the_records(client, db):
    lost = add_deal(db, "B", "Lost", value=300)
    add_stage_change(db, lost, "Proposal", "Lost")
    add_deal(db, "A", "Won", value=1_000)
    add_deal(db, "C", "Qualified", value=200, close_date=date(2026, 10, 14))
    found = dashboard(client)
    assert (found["won_this_month"], found["won_last_month"], found["win_rate"]) == (1_000, 0, 50)
    assert (found["open_value"], found["open_count"], found["late_count"], found["expected_revenue"]) == (200, 1, 1, 50)
    assert [f["value"] for f in found["funnel"]] == [1_500, 1_500, 1_300, 1_000, 1_000]


def test_follow_ups_overdue_first_then_by_date_in_their_groups(client, db):
    contact_id = add_contact(db, organization_id=add_organization(db))
    for on, step in [
        (date(2026, 10, 26), "later"),
        (date(2026, 10, 25), "end of next week"),
        (date(2026, 10, 19), "next week"),
        (date(2026, 10, 18), "this week"),
        (date(2026, 10, 15), "today"),
        (date(2026, 10, 14), "overdue"),
        (date(2026, 9, 1), "long overdue"),
    ]:
        add_activity(db, contact_id=contact_id, follow_up_on=on, next_step=step)
    add_activity(db, contact_id=contact_id, follow_up_on=DAY, next_step="done", done=True)
    add_activity(db, contact_id=contact_id, description="no follow-up")
    assert [(f["what"], f["group"]) for f in dashboard(client)["follow_ups"]] == [
        ("long overdue", "Overdue"),
        ("overdue", "Overdue"),
        ("today", "Today"),
        ("this week", "This week"),
        ("next week", "Next week"),
        ("end of next week", "Next week"),
        ("later", "Later"),
    ]


def test_a_follow_up_says_what_to_do_and_who_it_is_for(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db, organization_id=organization_id)
    deal_id = add_deal(db, "Renewal", organization_id=organization_id)
    on_contact = add_activity(db, contact_id=contact_id, description="Agreed terms", follow_up_on=DAY)
    on_deal = add_activity(db, deal_id=deal_id, follow_up_on=date(2026, 10, 16), next_step="Send it")
    assert dashboard(client)["follow_ups"] == [
        {
            "id": on_contact,
            "on": "2026-10-15",
            "group": "Today",
            "what": "Agreed terms",
            "contact_id": contact_id,
            "deal_id": None,
            "name": "Maria Lopez",
            "organization_name": "Harbor Foods",
        },
        {
            "id": on_deal,
            "on": "2026-10-16",
            "group": "This week",
            "what": "Send it",
            "contact_id": None,
            "deal_id": deal_id,
            "name": "Renewal",
            "organization_name": "Harbor Foods",
        },
    ]


def test_the_latest_10_activities_and_stage_changes_together(client, db):
    contact_id, deal_id = add_contact(db), add_deal(db, "Renewal")
    for day in range(1, 8):
        add_activity(db, contact_id=contact_id, description=f"call {day}", happened_on=date(2026, 10, day))
        add_stage_change(db, deal_id, "New", "Qualified", date(2026, 10, day))
    recent = dashboard(client)["recent"]
    assert [(r["kind"], r["on"][-2:]) for r in recent] == [
        (kind, f"0{day}") for day in (7, 6, 5, 4, 3) for kind in ("stage", "activity")
    ]
    assert (recent[0]["name"], recent[0]["deal_id"], recent[0]["from_stage"], recent[0]["to_stage"]) == (
        "Renewal",
        deal_id,
        "New",
        "Qualified",
    )
    assert (recent[1]["name"], recent[1]["contact_id"], recent[1]["type"], recent[1]["description"]) == (
        "Maria Lopez",
        contact_id,
        "Call",
        "call 7",
    )


def test_entries_from_the_same_day_are_in_the_order_logged(client, db):
    contact_id = add_contact(db)
    for text in ("first", "second", "third"):
        add_activity(db, contact_id=contact_id, description=text)
    assert [r["description"] for r in dashboard(client)["recent"]] == ["third", "second", "first"]
