"""What the API accepts and returns, with the limits on each field.

Messages here are shown beside the field on screen, so they're written for the person typing.
"""

import math
import re
from datetime import date
from typing import Annotated, Any, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic_core import PydanticCustomError

from .rules import ActivityType, FollowUpGroup, StageName, Status

NAME_LIMIT = 200
TEXT_LIMIT = 300
NOTES_LIMIT = 5000
LARGEST_VALUE = 999_999_999
FIRST_DAY, LAST_DAY = date(2000, 1, 1), date(2100, 12, 31)


def plain(message: str) -> PydanticCustomError:
    """A message to show exactly as it's written. errors.py passes these on."""
    # The template has to be a fixed string, so the message goes in as a value.
    return PydanticCustomError("plain", "{message}", {"message": message})


def _text(limit: int, needed: str | None = None) -> BeforeValidator:
    """Trims, and treats only spaces as nothing. With `needed`, nothing isn't allowed."""

    def check(value: Any) -> Any:
        if value is not None and not isinstance(value, str):
            raise plain("Enter some text.")
        value = (value or "").strip() or None
        if value and "\0" in value:  # Postgres can't store it
            raise plain("This has a character that can't be saved. Type it again.")
        try:
            (value or "").encode()
        except UnicodeEncodeError:  # half of an emoji, which the database can't save
            raise plain("This has a character that can't be saved. Type it again.") from None
        if value is None and needed:
            raise plain(needed)
        if value and len(value) > limit:
            raise plain(f"Use {limit:,} characters or fewer.")
        return value

    return BeforeValidator(check)


def _website(value: str | None) -> str | None:
    if value is None:
        return None
    address = value if "://" in value else f"https://{value}"
    try:
        parts = urlsplit(address)
        _ = parts.port  # raises an error if it isn't a number
    except ValueError:
        parts = None
    if (
        parts is None
        or parts.scheme not in ("http", "https")
        or "@" in parts.netloc
        or re.search(r"\s", address)
        or not re.fullmatch(r"[\w-]+(\.[\w-]+)+", parts.hostname or "")
    ):
        raise plain("Enter a website, such as harborfoods.com.")
    return address


def _value(value: Any) -> int | None:
    if value is None:
        return None
    # Python reads Infinity and NaN in JSON as numbers.
    endless = isinstance(value, float) and not math.isfinite(value)
    if isinstance(value, bool) or not isinstance(value, int | float) or endless:
        raise plain("Enter an amount, such as $48,000.")
    if value != int(value):
        raise plain("Use whole dollars, without cents.")
    if value < 0:
        raise plain("Use 0 or more.")
    if value > LARGEST_VALUE:
        raise plain(f"Use ${LARGEST_VALUE:,} or less.")
    return int(value)


def _probability(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 100:
        raise plain("Use a whole number from 0 to 100.")
    return value


def _day(value: Any) -> date | None:
    if value is None or isinstance(value, date):
        return value
    try:
        day = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise plain("Enter a date, such as Dec 31, 2026.") from None
    if not FIRST_DAY <= day <= LAST_DAY:
        raise plain("Use a date from 2000 to 2100.")
    return day


# The largest number SQLite can hold. Anything bigger is an error there, not a record that's missing.
RecordId = Annotated[int, Field(ge=0, le=2**63 - 1)]
Name = Annotated[str, _text(NAME_LIMIT, needed="Enter a name.")]
NewName = Annotated[str | None, _text(NAME_LIMIT)]
Text = Annotated[str | None, _text(TEXT_LIMIT)]
Notes = Annotated[str | None, _text(NOTES_LIMIT)]
Description = Annotated[str, _text(NOTES_LIMIT, needed="Say what happened.")]
# Validators run from the last one listed to the first
Website = Annotated[str | None, BeforeValidator(_website), _text(TEXT_LIMIT)]
Value = Annotated[int | None, BeforeValidator(_value)]
Probability = Annotated[int | None, BeforeValidator(_probability)]
Day = Annotated[date | None, BeforeValidator(_day)]


class Reply(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class StageInfo(Reply):
    name: StageName
    probability: int
    open: bool


class Meta(Reply):
    today: date
    stages: list[StageInfo]


class DeletePreview(Reply):
    """What deleting a record unlinks (contacts and deals) and what it deletes (timeline entries)."""

    contacts: int = 0
    deals: int = 0
    entries: int = 0
    open_follow_ups: int = 0


# Deals


class DealRow(Reply):
    id: int
    name: str
    organization_id: int | None
    organization_name: str | None
    main_contact_id: int | None
    main_contact_name: str | None
    stage: StageName
    value: int | None
    probability: int
    close_date: date | None
    position: float
    late: bool
    added_by: str | None
    changed_by: str | None


class DealFields(BaseModel):
    organization_id: RecordId | None = None
    main_contact_id: RecordId | None = None
    # A name typed in the form for a record that doesn't exist yet
    new_organization: NewName = None
    new_main_contact: NewName = None
    value: Value = None
    # Nothing means the stage's usual one
    probability: Probability = None
    close_date: Day = None


class NewDeal(DealFields):
    name: Name
    stage: StageName


class DealChanges(DealFields):
    name: Name = ""
    stage: StageName = "New"


class MoveRequest(BaseModel):
    stage: StageName
    # The deal it goes just before, or nothing for the end of the column
    before_id: RecordId | None = None


class SavedDeal(Reply):
    """What a move, a new deal and an edit all return."""

    deal: DealRow
    stage_change_id: int | None = None
    # The main contact's name, if winning this deal made them a customer
    new_customer: str | None = None


class UndoRequest(BaseModel):
    stage_change_id: RecordId


# Contacts


class ContactRow(Reply):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization_name: str | None
    status: Status
    last_activity: date | None
    added_by: str | None
    changed_by: str | None


class ContactPage(ContactRow):
    deals: list[DealRow]


class ContactFields(BaseModel):
    email: Text = None
    phone: Text = None
    job_title: Text = None
    organization_id: RecordId | None = None
    new_organization: NewName = None
    status: Status = "Lead"


class NewContact(ContactFields):
    name: Name


class ContactChanges(ContactFields):
    name: Name = ""


# Organizations


class OrganizationRow(Reply):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    deal_count: int
    open_value: int
    added_by: str | None
    changed_by: str | None


class OrganizationPage(OrganizationRow):
    contacts: list[ContactRow]
    deals: list[DealRow]


class OrganizationFields(BaseModel):
    website: Website = None
    industry: Text = None
    notes: Notes = None


class NewOrganization(OrganizationFields):
    name: Name


class OrganizationChanges(OrganizationFields):
    name: Name = ""


# Activities and timelines


class Entry(Reply):
    """One line of a timeline: an activity, or a change of stage."""

    kind: Literal["activity", "stage"]
    id: int
    on: date
    type: ActivityType | None = None
    description: str | None = None
    follow_up_on: date | None = None
    next_step: str | None = None
    done: bool = False
    overdue: bool = False
    from_stage: StageName | None = None
    to_stage: StageName | None = None
    # The deal it was logged on. The name is there only on a contact's timeline.
    deal_id: int | None = None
    deal_name: str | None = None
    added_by: str | None = None


class ActivityFields(BaseModel):
    follow_up_on: Day = None
    next_step: Text = None


class NewActivity(ActivityFields):
    type: ActivityType
    contact_id: RecordId | None = None
    deal_id: RecordId | None = None
    description: Description
    # Nothing means today
    happened_on: Day = None


class ActivityChanges(ActivityFields):
    type: ActivityType = "Note"
    description: Description = ""
    happened_on: Day = None
    done: bool = False


# Dashboard


class Month(Reply):
    """Deals won in one month. `month` is its first day."""

    month: date
    value: int
    count: int


class OpenStage(Reply):
    stage: StageName
    value: int
    expected: int
    count: int


class FunnelStage(Reply):
    stage: StageName
    value: int
    # The percentage of the stage before, unless there was nothing in it
    carried_on: int | None


class Figures(Reply):
    won_this_month: int
    won_last_month: int
    open_value: int
    open_count: int
    late_count: int
    expected_revenue: int
    # Over the last 12 months. Empty if nothing was won or lost.
    win_rate: int | None
    won_count: int
    closed_count: int
    months: list[Month]
    open_stages: list[OpenStage]
    funnel: list[FunnelStage]


class About(Reply):
    """The contact or deal something is about, and their organization."""

    contact_id: int | None
    deal_id: int | None
    name: str
    organization_name: str | None


class FollowUp(About):
    id: int
    on: date
    group: FollowUpGroup
    what: str


class Recent(About):
    kind: Literal["activity", "stage"]
    id: int
    on: date
    type: ActivityType | None = None
    description: str | None = None
    from_stage: StageName | None = None
    to_stage: StageName | None = None


class Dashboard(Figures):
    # Nothing has been added yet
    empty: bool
    follow_ups: list[FollowUp]
    recent: list[Recent]
