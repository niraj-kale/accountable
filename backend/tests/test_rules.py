import json
from datetime import date
from pathlib import Path

import pytest

from accountable import rules

TODAY = date(2026, 10, 15)
CASES = json.loads((Path(__file__).parent / "expected_revenue_cases.json").read_text())


def test_stages_are_in_pipeline_order_with_their_usual_probability():
    assert [(s.name, s.probability, s.open) for s in rules.STAGES] == [
        ("New", 10, True),
        ("Qualified", 25, True),
        ("Proposal", 50, True),
        ("Negotiation", 75, True),
        ("Won", 100, False),
        ("Lost", 0, False),
    ]


@pytest.mark.parametrize(
    ("close_date", "late"),
    [(date(2026, 10, 14), True), (TODAY, False), (date(2026, 10, 16), False), (None, False)],
)
def test_an_open_deal_is_late_from_the_day_after_its_close_date(close_date, late):
    assert rules.is_late("Proposal", close_date, TODAY) is late


@pytest.mark.parametrize("stage", ["Won", "Lost"])
def test_a_closed_deal_is_never_late(stage):
    assert rules.is_late(stage, date(2026, 1, 1), TODAY) is False


@pytest.mark.parametrize(
    ("follow_up_on", "overdue"),
    [(date(2026, 10, 14), True), (TODAY, False), (date(2026, 10, 16), False), (None, False)],
)
def test_a_follow_up_is_overdue_from_the_day_after_its_date(follow_up_on, overdue):
    assert rules.is_overdue(follow_up_on, TODAY) is overdue


def test_a_follow_up_marked_done_is_never_overdue():
    assert rules.is_overdue(date(2026, 1, 1), TODAY, done=True) is False


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_expected_revenue(case):
    pairs = [(deal["value"], deal["probability"]) for deal in case["deals"]]
    assert rules.expected_revenue(pairs) == case["expected"]


@pytest.mark.parametrize(
    ("today", "follow_up_on", "group"),
    [
        # Monday, October 12
        (date(2026, 10, 12), date(2026, 10, 11), "Overdue"),
        (date(2026, 10, 12), date(2026, 10, 12), "Today"),
        (date(2026, 10, 12), date(2026, 10, 18), "This week"),
        (date(2026, 10, 12), date(2026, 10, 19), "Next week"),
        (date(2026, 10, 12), date(2026, 10, 25), "Next week"),
        (date(2026, 10, 12), date(2026, 10, 26), "Later"),
        # Thursday, October 15
        (date(2026, 10, 15), date(2026, 10, 14), "Overdue"),
        (date(2026, 10, 15), date(2026, 10, 16), "This week"),
        (date(2026, 10, 15), date(2026, 10, 18), "This week"),
        (date(2026, 10, 15), date(2026, 10, 19), "Next week"),
        (date(2026, 10, 15), date(2026, 10, 26), "Later"),
        # Sunday, October 18
        (date(2026, 10, 18), date(2026, 10, 18), "Today"),
        (date(2026, 10, 18), date(2026, 10, 19), "Next week"),
        (date(2026, 10, 18), date(2026, 10, 25), "Next week"),
        (date(2026, 10, 18), date(2026, 10, 26), "Later"),
    ],
)
def test_follow_up_groups_run_monday_to_sunday(today, follow_up_on, group):
    assert rules.follow_up_group(follow_up_on, today) == group


def test_today_can_be_set_for_tests(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2028-02-29")
    assert rules.today() == date(2028, 2, 29)


def test_today_is_the_computers_date_when_it_is_not_set(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TODAY")
    before = date.today()
    assert before <= rules.today() <= date.today()
