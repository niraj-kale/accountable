"""Contacts: listing, opening, adding, editing and deleting them."""

from fastapi import APIRouter
from sqlalchemy import Connection, delete, func, insert, select, union_all, update

from . import rules
from .activities import count_open_follow_ups
from .db import Db
from .deals import deal_rows
from .errors import not_found
from .links import link_organization
from .schemas import ContactChanges, ContactPage, ContactRow, DeletePreview, NewContact, RecordId
from .tables import activities, contacts, deals, organizations

router = APIRouter(prefix="/contacts")


def contact_rows(conn: Connection, *conditions) -> list[ContactRow]:
    # Notes, calls and emails on the contact, and on the deals where they're now the main contact
    theirs = union_all(
        select(activities.c.contact_id, activities.c.happened_on).where(activities.c.contact_id.is_not(None)),
        select(deals.c.main_contact_id, activities.c.happened_on)
        .join_from(activities, deals, activities.c.deal_id == deals.c.id)
        .where(deals.c.main_contact_id.is_not(None)),
    ).subquery()
    latest = (
        select(theirs.c.contact_id, func.max(theirs.c.happened_on).label("last_activity"))
        .group_by(theirs.c.contact_id)
        .subquery()
    )
    query = (
        select(
            contacts.c.id,
            contacts.c.name,
            contacts.c.email,
            contacts.c.phone,
            contacts.c.job_title,
            contacts.c.organization_id,
            organizations.c.name.label("organization_name"),
            contacts.c.status,
            latest.c.last_activity,
        )
        .select_from(
            contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id).outerjoin(
                latest, latest.c.contact_id == contacts.c.id
            )
        )
        .where(*conditions)
        .order_by(contacts.c.id)
    )
    return [ContactRow(**row) for row in conn.execute(query).mappings()]


def contact_row(conn: Connection, contact_id: int) -> ContactRow:
    found = contact_rows(conn, contacts.c.id == contact_id)
    if not found:
        raise not_found("contact")
    return found[0]


@router.get("")
def list_contacts(db: Db) -> list[ContactRow]:
    with db.read() as conn:
        return contact_rows(conn)


@router.post("", status_code=201)
def add_contact(body: NewContact, db: Db) -> ContactRow:
    fields = body.model_dump()
    with db.write() as conn:
        link_organization(conn, fields)
        added = conn.execute(insert(contacts).values(fields))
        return contact_row(conn, added.inserted_primary_key[0])


@router.get("/{contact_id}")
def open_contact(contact_id: RecordId, db: Db) -> ContactPage:
    with db.read() as conn:
        return ContactPage(
            **contact_row(conn, contact_id).model_dump(),
            deals=deal_rows(conn, rules.today(), deals.c.main_contact_id == contact_id),
        )


@router.patch("/{contact_id}")
def edit_contact(contact_id: RecordId, body: ContactChanges, db: Db) -> ContactRow:
    changes = body.model_dump(exclude_unset=True)
    with db.write() as conn:
        contact_row(conn, contact_id)
        link_organization(conn, changes)
        if changes:
            conn.execute(update(contacts).where(contacts.c.id == contact_id).values(changes))
        return contact_row(conn, contact_id)


@router.get("/{contact_id}/delete-preview")
def preview_delete(contact_id: RecordId, db: Db) -> DeletePreview:
    theirs = activities.c.contact_id == contact_id
    with db.read() as conn:
        contact_row(conn, contact_id)
        return DeletePreview(
            deals=conn.scalar(select(func.count()).where(deals.c.main_contact_id == contact_id)),
            entries=conn.scalar(select(func.count()).where(theirs)),
            open_follow_ups=count_open_follow_ups(conn, theirs),
        )


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: RecordId, db: Db) -> None:
    with db.write() as conn:
        if not conn.execute(delete(contacts).where(contacts.c.id == contact_id)).rowcount:
            raise not_found("contact")
