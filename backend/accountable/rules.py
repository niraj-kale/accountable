"""The business rules that need no database: stages, late, overdue and expected revenue."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal, get_args

from . import settings

StageName = Literal["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
Status = Literal["Lead", "Qualified", "Customer"]
ActivityType = Literal["Note", "Call", "Email"]
FollowUpGroup = Literal["Overdue", "Today", "This week", "Next week", "Later"]


@dataclass(frozen=True)
class Stage:
    name: StageName
    probability: int
    open: bool


STAGES = (
    Stage("New", 10, True),
    Stage("Qualified", 25, True),
    Stage("Proposal", 50, True),
    Stage("Negotiation", 75, True),
    Stage("Won", 100, False),
    Stage("Lost", 0, False),
)
STAGE_NAMES = tuple(stage.name for stage in STAGES)
OPEN_STAGES = tuple(stage.name for stage in STAGES if stage.open)
USUAL_PROBABILITY = {stage.name: stage.probability for stage in STAGES}

STATUSES = get_args(Status)
ACTIVITY_TYPES = get_args(ActivityType)
FOLLOW_UP_GROUPS = get_args(FollowUpGroup)


def today() -> date:
    return settings.load().today or date.today()


def is_late(stage: str, close_date: date | None, today: date) -> bool:
    return stage in OPEN_STAGES and close_date is not None and close_date < today


def is_overdue(follow_up_on: date | None, today: date, done: bool = False) -> bool:
    return not done and follow_up_on is not None and follow_up_on < today


def follow_up_group(follow_up_on: date, today: date) -> FollowUpGroup:
    """Weeks run Monday to Sunday."""
    next_monday = today + timedelta(days=7 - today.weekday())
    if follow_up_on < today:
        return "Overdue"
    if follow_up_on == today:
        return "Today"
    if follow_up_on < next_monday:
        return "This week"
    if follow_up_on < next_monday + timedelta(days=7):
        return "Next week"
    return "Later"


def expected_revenue(pairs: Iterable[tuple[int | None, int]]) -> int:
    """Value times probability, added up exactly and rounded once, with halves rounded up."""
    return (sum((value or 0) * probability for value, probability in pairs) + 50) // 100
