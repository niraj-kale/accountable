"""Puts records straight into the database, for tests that aren't about adding them."""

from datetime import date

from sqlalchemy import insert, select

from accountable.db import Database
from accountable.tables import activities, contacts, deals, organizations, stage_changes

DAY = date(2026, 10, 15)


def add(db: Database, table, **values) -> int:
    with db.write() as conn:
        return conn.execute(insert(table).values(**values)).inserted_primary_key[0]


def add_organization(db: Database, name: str = "Harbor Foods", **values) -> int:
    return add(db, organizations, name=name, **values)


def add_contact(db: Database, name: str = "Maria Lopez", **values) -> int:
    return add(db, contacts, **{"name": name, "status": "Lead", **values})


def add_deal(db: Database, name: str = "Renewal", stage: str = "New", **values) -> int:
    usual = {"New": 10, "Qualified": 25, "Proposal": 50, "Negotiation": 75, "Won": 100, "Lost": 0}
    if stage in ("Won", "Lost"):
        values.setdefault("close_date", DAY)
    return add(db, deals, **{"name": name, "stage": stage, "probability": usual.get(stage, 0), "position": 0.0, **values})


def add_column(db: Database, stage: str, names: str) -> dict[str, int]:
    """One deal for each letter, from the top of the column down."""
    return {name: add_deal(db, name, stage, position=float(place)) for place, name in enumerate(names)}


def add_activity(db: Database, **values) -> int:
    return add(db, activities, **{"type": "Call", "description": "Spoke", "happened_on": DAY, **values})


def add_stage_change(db: Database, deal_id: int, from_stage: str, to_stage: str, on: date = DAY, **values) -> int:
    return add(
        db, stage_changes, deal_id=deal_id, from_stage=from_stage, to_stage=to_stage, changed_on=on, **values
    )


def row(db: Database, table, id: int) -> dict:
    with db.read() as conn:
        return dict(conn.execute(select(table).where(table.c.id == id)).mappings().one())


def rows(db: Database, table) -> list[dict]:
    with db.read() as conn:
        return [dict(r) for r in conn.execute(select(table).order_by(table.c.id)).mappings()]


def column(db: Database, stage: str) -> str:
    """The names in a column, from the top down."""
    with db.read() as conn:
        names = conn.scalars(
            select(deals.c.name).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
        )
        return "".join(names)
