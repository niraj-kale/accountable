"""Linking a contact or deal to an organization or contact, or to a new one typed in the form."""

from sqlalchemy import Connection, insert, select

from .errors import invalid, not_found
from .tables import contacts, organizations


def link_organization(conn: Connection, fields: dict) -> None:
    """Swaps `new_organization` for the number of a new record, or checks the one chosen exists."""
    name = fields.pop("new_organization", None)
    if name:
        added = conn.execute(insert(organizations).values(name=name))
        fields["organization_id"] = added.inserted_primary_key[0]
    elif fields.get("organization_id") is not None and not _exists(conn, organizations, fields["organization_id"]):
        raise invalid(organization_id="This organization no longer exists. Choose another.")


def link_main_contact(conn: Connection, fields: dict, organization_id: int | None) -> None:
    """The same for a deal's main contact. A new one gets the deal's organization."""
    name = fields.pop("new_main_contact", None)
    if name:
        added = conn.execute(insert(contacts).values(name=name, status="Lead", organization_id=organization_id))
        fields["main_contact_id"] = added.inserted_primary_key[0]
    elif fields.get("main_contact_id") is not None and not _exists(conn, contacts, fields["main_contact_id"]):
        raise invalid(main_contact_id="This contact no longer exists. Choose another.")


def must_exist(conn: Connection, table, id: int, what: str) -> None:
    if not _exists(conn, table, id):
        raise not_found(what)


def _exists(conn: Connection, table, id: int) -> bool:
    return conn.scalar(select(table.c.id).where(table.c.id == id)) is not None
