from collections import Counter
from datetime import date

import pytest

from accountable import rules
from accountable.sample_data import build_sample

DAYS = [
    date(2026, 12, 31),
    date(2026, 10, 15),
    date(2026, 11, 1),
    date(2027, 1, 1),
    date(2028, 2, 29),
    date(2027, 3, 31),
    date.today(),
]


@pytest.fixture(params=DAYS, ids=str)
def today(request) -> date:
    return request.param


@pytest.fixture
def sample(today):
    return build_sample(today)


def test_there_are_enough_records(sample):
    assert (len(sample.organizations), len(sample.contacts), len(sample.deals)) == (25, 60, 50)
    assert len({o["industry"] for o in sample.organizations}) >= 6
    assert len({o["name"] for o in sample.organizations}) == 25
    assert len({c["name"] for c in sample.contacts}) == 60


def test_every_status_and_stage_is_used(sample):
    assert {c["status"] for c in sample.contacts} == set(rules.STATUSES)
    assert {d["stage"] for d in sample.deals} == set(rules.STAGE_NAMES)
    assert {a["type"] for a in sample.activities} == set(rules.ACTIVITY_TYPES)


def test_there_is_a_win_in_each_of_the_last_12_months(sample, today):
    months = {(d["close_date"].year, d["close_date"].month) for d in sample.deals if d["stage"] == "Won"}
    this_month = today.year * 12 + today.month - 1
    assert months == {(m // 12, m % 12 + 1) for m in range(this_month - 11, this_month + 1)}


def test_some_deals_are_late_and_others_close_in_the_months_ahead(sample, today):
    late = [d for d in sample.deals if rules.is_late(d["stage"], d["close_date"], today)]
    ahead = [d for d in sample.deals if d["stage"] in rules.OPEN_STAGES and d["close_date"] > today]
    assert len(late) >= 3
    assert len({(d["close_date"].year, d["close_date"].month) for d in ahead}) >= 2


def test_some_follow_ups_are_overdue_and_others_upcoming(sample, today):
    groups = Counter(
        rules.follow_up_group(a["follow_up_on"], today)
        for a in sample.activities
        if a.get("follow_up_on") and not a["done"]
    )
    assert groups["Overdue"] >= 3
    assert sum(groups.values()) - groups["Overdue"] >= 5


def test_nothing_that_already_happened_is_in_the_future(sample, today):
    for deal in sample.deals:
        if deal["stage"] in ("Won", "Lost"):
            assert deal["close_date"] <= today
    assert all(a["happened_on"] <= today for a in sample.activities)
    assert all(s["changed_on"] <= today for s in sample.stage_changes)


def test_each_deals_stage_changes_lead_to_its_stage(sample):
    for index, deal in enumerate(sample.deals):
        changes = [s for s in sample.stage_changes if s["deal_id"] == index]
        assert (changes[-1]["to_stage"] if changes else "New") == deal["stage"]
        assert [s["from_stage"] for s in changes[1:]] == [s["to_stage"] for s in changes[:-1]]
        assert changes == sorted(changes, key=lambda s: (s["changed_on"], s["created_at"]))
        if deal["stage"] in ("Won", "Lost"):
            assert changes[-1]["changed_on"] == deal["close_date"]


def test_the_main_contact_of_a_won_deal_is_a_customer(sample):
    for deal in sample.deals:
        if deal["stage"] == "Won":
            assert sample.contacts[deal["main_contact_id"]]["status"] == "Customer"


def test_a_deals_main_contact_works_at_its_organization(sample):
    for deal in sample.deals:
        assert sample.contacts[deal["main_contact_id"]]["organization_id"] == deal["organization_id"]


def test_each_card_has_a_place_of_its_own(sample):
    places = [(d["stage"], d["position"]) for d in sample.deals]
    assert len(set(places)) == len(places)


def test_nothing_points_to_a_real_business(sample):
    assert all(o["website"].endswith(".example") for o in sample.organizations)
    assert all(c["email"].endswith(".example") for c in sample.contacts)
    assert all("555-01" in c["phone"] for c in sample.contacts)


def test_every_record_was_created_before_the_app_could_add_another(sample, today):
    # So an entry logged later today is always above the sample entries for today.
    for table in (sample.activities, sample.stage_changes, sample.deals):
        assert all(row["created_at"].date() < today for row in table)


def test_the_same_day_gives_the_same_records(today):
    assert build_sample(today) == build_sample(today)
