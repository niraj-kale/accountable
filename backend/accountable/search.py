"""The top bar's search: organizations, contacts and deals, by name."""

import unicodedata
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import Connection, Select, select

from .db import Db
from .tables import contacts, deals, organizations

SHOWN = 5
LONGEST_QUERY = 200

router = APIRouter()


class Found(BaseModel):
    id: int
    name: str
    # Tells apart two with the same name: an industry, or an organization's name
    detail: str | None


class Group(BaseModel):
    items: list[Found]
    # How many matched beyond the ones listed
    more: int


class Results(BaseModel):
    organizations: Group
    contacts: Group
    deals: Group


def simplify(text: str) -> str:
    """Ignores case and accents. Done here because SQLite and Postgres fold them differently."""
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c)).casefold()


def _matching(conn: Connection, query: Select, words: list[str]) -> Group:
    if not words:
        return Group(items=[], more=0)
    found = []
    for row in conn.execute(query):
        name = simplify(row.name)
        if all(word in name for word in words):
            found.append((name, row.id, row))
    found.sort(key=lambda match: match[:2])
    items = [Found(id=row.id, name=row.name, detail=row.detail) for *_, row in found[:SHOWN]]
    return Group(items=items, more=len(found) - len(items))


def _with_organization(table) -> Select:
    return select(table.c.id, table.c.name, organizations.c.name.label("detail")).select_from(
        table.outerjoin(organizations)
    )


@router.get("/search")
def search(db: Db, q: Annotated[str, Query(max_length=LONGEST_QUERY)] = "") -> Results:
    words = simplify(q).split()
    industries = select(organizations.c.id, organizations.c.name, organizations.c.industry.label("detail"))
    with db.read() as conn:
        return Results(
            organizations=_matching(conn, industries, words),
            contacts=_matching(conn, _with_organization(contacts), words),
            deals=_matching(conn, _with_organization(deals), words),
        )
