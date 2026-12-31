"""The six tables, how they link, and the rules the database itself enforces."""

from datetime import UTC, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    column,
    false,
)

from .rules import ACTIVITY_TYPES, STAGE_NAMES, STATUSES

SCHEMA_VERSION = 1

metadata = MetaData()


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def created_at() -> Column:
    """Puts entries from the same day in the order they were logged."""
    return Column("created_at", DateTime, nullable=False, default=utc_now)


def one_of(name: str, values: tuple[str, ...]) -> CheckConstraint:
    return CheckConstraint(column(name).in_(values), name=f"{name}_is_known")


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    created_at(),
    sqlite_autoincrement=True,
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("status", String, nullable=False),
    created_at(),
    one_of("status", STATUSES),
    sqlite_autoincrement=True,
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("main_contact_id", ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String, nullable=False),
    Column("value", Integer),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    # Lower is higher on the board. A card dropped between two others goes halfway.
    Column("position", Float, nullable=False),
    created_at(),
    one_of("stage", STAGE_NAMES),
    CheckConstraint(column("probability").between(0, 100), name="probability_is_a_percentage"),
    CheckConstraint(column("value") >= 0, name="value_is_not_negative"),
    Index("ix_deals_stage_position", "stage", "position"),
    sqlite_autoincrement=True,
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String, nullable=False),
    Column("contact_id", ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("description", Text, nullable=False),
    Column("happened_on", Date, nullable=False),
    Column("follow_up_on", Date),
    Column("next_step", String),
    Column("done", Boolean, nullable=False, default=False, server_default=false()),
    created_at(),
    one_of("type", ACTIVITY_TYPES),
    CheckConstraint(
        column("contact_id").is_(None) != column("deal_id").is_(None),
        name="belongs_to_one_contact_or_one_deal",
    ),
    sqlite_autoincrement=True,
)

stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("from_stage", String, nullable=False),
    Column("to_stage", String, nullable=False),
    Column("changed_on", Date, nullable=False),
    # What Undo needs: how things were, and the place this change gave the card.
    Column("prev_probability", Integer),
    Column("prev_close_date", Date),
    Column("prev_position", Float),
    Column("set_position", Float),
    # The main contact when the deal was won, and their status until then.
    Column("contact_id", ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("prev_contact_status", String),
    created_at(),
    one_of("from_stage", STAGE_NAMES),
    one_of("to_stage", STAGE_NAMES),
    sqlite_autoincrement=True,
)

# One row, which marks the database as set up. Without it, an empty database looks like a new one.
app_info = Table(
    "app_info",
    metadata,
    Column("schema_version", Integer, nullable=False),
    Column("set_up_on", Date, nullable=False),
)
