"""Organizations: listing, opening, adding, editing and deleting them."""

from fastapi import APIRouter
from sqlalchemy import Connection, case, delete, func, insert, select, update

from . import rules
from .contacts import contact_rows
from .db import Db
from .deals import deal_rows
from .errors import not_found
from .schemas import (
    DeletePreview,
    NewOrganization,
    OrganizationChanges,
    OrganizationPage,
    OrganizationRow,
    RecordId,
)
from .tables import contacts, deals, organizations

router = APIRouter(prefix="/organizations")


def organization_rows(conn: Connection, *conditions) -> list[OrganizationRow]:
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("contact_count"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    open_value = case((deals.c.stage.in_(rules.OPEN_STAGES), deals.c.value), else_=0)
    deal_figures = (
        select(
            deals.c.organization_id,
            func.count().label("deal_count"),
            func.coalesce(func.sum(open_value), 0).label("open_value"),
        )
        .group_by(deals.c.organization_id)
        .subquery()
    )
    query = (
        select(
            organizations.c.id,
            organizations.c.name,
            organizations.c.website,
            organizations.c.industry,
            organizations.c.notes,
            func.coalesce(contact_counts.c.contact_count, 0).label("contact_count"),
            func.coalesce(deal_figures.c.deal_count, 0).label("deal_count"),
            func.coalesce(deal_figures.c.open_value, 0).label("open_value"),
        )
        .select_from(
            organizations.outerjoin(
                contact_counts, contact_counts.c.organization_id == organizations.c.id
            ).outerjoin(deal_figures, deal_figures.c.organization_id == organizations.c.id)
        )
        .where(*conditions)
        .order_by(organizations.c.id)
    )
    return [OrganizationRow(**row) for row in conn.execute(query).mappings()]


def organization_row(conn: Connection, organization_id: int) -> OrganizationRow:
    found = organization_rows(conn, organizations.c.id == organization_id)
    if not found:
        raise not_found("organization")
    return found[0]


@router.get("")
def list_organizations(db: Db) -> list[OrganizationRow]:
    with db.read() as conn:
        return organization_rows(conn)


@router.post("", status_code=201)
def add_organization(body: NewOrganization, db: Db) -> OrganizationRow:
    with db.write() as conn:
        added = conn.execute(insert(organizations).values(body.model_dump()))
        return organization_row(conn, added.inserted_primary_key[0])


@router.get("/{organization_id}")
def open_organization(organization_id: RecordId, db: Db) -> OrganizationPage:
    with db.read() as conn:
        return OrganizationPage(
            **organization_row(conn, organization_id).model_dump(),
            contacts=contact_rows(conn, contacts.c.organization_id == organization_id),
            deals=deal_rows(conn, rules.today(), deals.c.organization_id == organization_id),
        )


@router.patch("/{organization_id}")
def edit_organization(organization_id: RecordId, body: OrganizationChanges, db: Db) -> OrganizationRow:
    changes = body.model_dump(exclude_unset=True)
    with db.write() as conn:
        organization_row(conn, organization_id)
        if changes:
            conn.execute(update(organizations).where(organizations.c.id == organization_id).values(changes))
        return organization_row(conn, organization_id)


@router.get("/{organization_id}/delete-preview")
def preview_delete(organization_id: RecordId, db: Db) -> DeletePreview:
    with db.read() as conn:
        organization = organization_row(conn, organization_id)
    return DeletePreview(contacts=organization.contact_count, deals=organization.deal_count)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: RecordId, db: Db) -> None:
    with db.write() as conn:
        if not conn.execute(delete(organizations).where(organizations.c.id == organization_id)).rowcount:
            raise not_found("organization")
