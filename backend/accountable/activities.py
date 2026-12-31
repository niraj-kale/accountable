"""Activities: notes, calls and emails, with their follow-ups."""

from datetime import date

from fastapi import APIRouter
from sqlalchemy import Connection, delete, false, func, insert, select, update

from . import rules
from .db import Db
from .errors import invalid, not_found
from .links import must_exist
from .schemas import ActivityChanges, Entry, NewActivity, RecordId
from .tables import activities, contacts, deals
from .timeline import activity_entries

router = APIRouter(prefix="/activities")


def count_open_follow_ups(conn: Connection, *conditions) -> int:
    return conn.scalar(
        select(func.count()).where(activities.c.follow_up_on.is_not(None), activities.c.done == false(), *conditions)
    )


@router.post("", status_code=201)
def log_activity(body: NewActivity, db: Db) -> Entry:
    today = rules.today()
    values = body.model_dump()
    if (body.contact_id is None) == (body.deal_id is None):
        raise invalid(form="Log this on one contact or one deal.")
    if body.happened_on is None:
        values["happened_on"] = today
    _check_happened(values["happened_on"], today)
    if body.follow_up_on is None:
        values["next_step"] = None
    with db.write() as conn:
        if body.contact_id is not None:
            must_exist(conn, contacts, body.contact_id, "contact")
        else:
            must_exist(conn, deals, body.deal_id, "deal")
        added = conn.execute(insert(activities).values(values))
        return _entry(conn, added.inserted_primary_key[0], today)


@router.patch("/{activity_id}")
def edit_activity(activity_id: RecordId, body: ActivityChanges, db: Db) -> Entry:
    today = rules.today()
    changes = body.model_dump(exclude_unset=True)
    if "happened_on" in changes:
        _check_happened(changes["happened_on"], today)
    with db.write() as conn:
        before = _entry(conn, activity_id, today)
        # Without a date there's nothing to do next, and nothing to mark done.
        if changes.get("follow_up_on", before.follow_up_on) is None:
            changes |= {"next_step": None, "done": False}
        elif changes.get("follow_up_on", before.follow_up_on) != before.follow_up_on:
            # A new date is something new to do, even if the last one was done.
            changes.setdefault("done", False)
        if changes:
            conn.execute(update(activities).where(activities.c.id == activity_id).values(changes))
        return _entry(conn, activity_id, today)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: RecordId, db: Db) -> None:
    with db.write() as conn:
        if conn.execute(delete(activities).where(activities.c.id == activity_id)).rowcount == 0:
            raise not_found("activity")


def _check_happened(on: date | None, today: date) -> None:
    if on is None:
        raise invalid(happened_on="Choose a date.")
    if on > today:
        raise invalid(happened_on="Use today or an earlier date.")


def _entry(conn: Connection, activity_id: int, today: date) -> Entry:
    found = activity_entries(conn, today, activities.c.id == activity_id)
    if not found:
        raise not_found("activity")
    return found[0].entry
