"""Who added and last changed each record."""

from collections.abc import Mapping

from sqlalchemy import Connection, select
from sqlalchemy.dialects import postgresql, sqlite

from .auth import Person
from .tables import users


def display(name: str | None, email: str) -> str:
    return name or email


def remember(conn: Connection, person: Person) -> str:
    """Adds or updates the person, as part of a write. Gives back their id, to stamp records with."""
    insert = postgresql.insert if conn.dialect.name == "postgresql" else sqlite.insert
    seen = {"name": person.name, "email": person.email}
    conn.execute(
        insert(users).values(id=person.id, **seen).on_conflict_do_update(index_elements=[users.c.id], set_=seen)
    )
    return person.id


def names(conn: Connection) -> dict[str, str]:
    """What each person is shown as, by id."""
    people = conn.execute(select(users.c.id, users.c.name, users.c.email))
    return {id: display(name, email) for id, name, email in people}


def credited(record: Mapping, known: dict[str, str]) -> dict:
    """A record's fields, with its two ids swapped for `added_by` and `changed_by`."""
    fields = dict(record)
    fields["added_by"] = known.get(fields.pop("created_by"))
    fields["changed_by"] = known.get(fields.pop("updated_by"))
    return fields
