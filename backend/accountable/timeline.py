"""Timelines: activities and changes of stage together, newest first."""

from datetime import date, datetime
from typing import NamedTuple

from fastapi import APIRouter
from sqlalchemy import Connection, or_, select

from . import rules
from .db import Db
from .links import must_exist
from .schemas import Entry, RecordId
from .tables import activities, contacts, deals, stage_changes
from .who import names

router = APIRouter()


class Logged(NamedTuple):
    """An entry, and what puts it in order."""

    entry: Entry
    created_at: datetime

    @property
    def order(self) -> tuple:
        return (self.entry.on, self.created_at, self.entry.id)


def activity_entries(conn: Connection, today: date, *conditions) -> list[Logged]:
    query = (
        select(activities)
        .select_from(activities.outerjoin(deals, activities.c.deal_id == deals.c.id))
        .where(*conditions)
    )
    known = names(conn)
    return [
        Logged(
            Entry(
                kind="activity",
                id=row.id,
                on=row.happened_on,
                type=row.type,
                description=row.description,
                follow_up_on=row.follow_up_on,
                next_step=row.next_step,
                done=row.done,
                overdue=rules.is_overdue(row.follow_up_on, today, row.done),
                deal_id=row.deal_id,
                added_by=known.get(row.created_by),
            ),
            row.created_at,
        )
        for row in conn.execute(query)
    ]


def stage_entries(conn: Connection, *conditions) -> list[Logged]:
    query = select(stage_changes).join(deals, stage_changes.c.deal_id == deals.c.id).where(*conditions)
    known = names(conn)
    return [
        Logged(
            Entry(
                kind="stage",
                id=row.id,
                on=row.changed_on,
                from_stage=row.from_stage,
                to_stage=row.to_stage,
                deal_id=row.deal_id,
                added_by=known.get(row.created_by),
            ),
            row.created_at,
        )
        for row in conn.execute(query)
    ]


def newest_first(logged: list[Logged]) -> list[Entry]:
    return [item.entry for item in sorted(logged, key=lambda item: item.order, reverse=True)]


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: RecordId, db: Db) -> list[Entry]:
    with db.read() as conn:
        must_exist(conn, deals, deal_id, "deal")
        return newest_first(
            activity_entries(conn, rules.today(), activities.c.deal_id == deal_id)
            + stage_entries(conn, stage_changes.c.deal_id == deal_id)
        )


@router.get("/contacts/{contact_id}/timeline")
def contact_timeline(contact_id: RecordId, db: Db) -> list[Entry]:
    """Their own entries, and those of every deal where they're the main contact now."""
    with db.read() as conn:
        must_exist(conn, contacts, contact_id, "contact")
        names = dict(conn.execute(select(deals.c.id, deals.c.name).where(deals.c.main_contact_id == contact_id)).all())
        entries = newest_first(
            activity_entries(
                conn,
                rules.today(),
                or_(activities.c.contact_id == contact_id, deals.c.main_contact_id == contact_id),
            )
            + stage_entries(conn, deals.c.main_contact_id == contact_id)
        )
        return [entry.model_copy(update={"deal_name": names.get(entry.deal_id)}) for entry in entries]
