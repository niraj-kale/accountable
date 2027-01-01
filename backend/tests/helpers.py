"""Signs people in, and puts records straight into the database for tests that aren't about adding them."""

import json
import time
from datetime import date

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.algorithms import ECAlgorithm
from sqlalchemy import select

from accountable.db import Database, add_row
from accountable.tables import activities, contacts, deals, organizations, stage_changes

DAY = date(2026, 10, 15)

SUPABASE_URL = "http://supabase.test"
KEY_ID = "test-key"
KEY = ec.generate_private_key(ec.SECP256R1())
JWKS = {"keys": [{**json.loads(ECAlgorithm.to_jwk(KEY.public_key())), "kid": KEY_ID, "use": "sig", "alg": "ES256"}]}

SAM = {"sub": "11111111-1111-1111-1111-111111111111", "email": "sam.reed@example.com", "name": "Sam Reed"}
JO = {"sub": "22222222-2222-2222-2222-222222222222", "email": "jo.park@example.com", "name": "Jo Park"}
NAMELESS = {"sub": "33333333-3333-3333-3333-333333333333", "email": "lee@example.com", "name": None}


def token(person: dict = SAM, key=KEY, claims: dict | None = None) -> str:
    """A token shaped like Supabase's. A claim given as None is left out."""
    payload = {
        "sub": person["sub"],
        "email": person["email"],
        "user_metadata": {"display_name": person["name"]} if person["name"] else {},
        "iss": f"{SUPABASE_URL}/auth/v1",
        "aud": "authenticated",
        "exp": int(time.time()) + 3600,
    } | (claims or {})
    payload = {name: value for name, value in payload.items() if value is not None}
    return jwt.encode(payload, key, algorithm="ES256", headers={"kid": KEY_ID})


def bearer(person: dict = SAM) -> dict[str, str]:
    return {"Authorization": f"Bearer {token(person)}"}


def add(db: Database, table, **values) -> int:
    with db.write() as conn:
        return add_row(conn, table, values)


def add_organization(db: Database, name: str = "Harbor Foods", **values) -> int:
    return add(db, organizations, name=name, **values)


def add_contact(db: Database, name: str = "Maria Lopez", **values) -> int:
    return add(db, contacts, **{"name": name, "status": "Lead", **values})


def add_deal(db: Database, name: str = "Renewal", stage: str = "New", **values) -> int:
    usual = {"New": 10, "Qualified": 25, "Proposal": 50, "Negotiation": 75, "Won": 100, "Lost": 0}
    if stage in ("Won", "Lost"):
        values.setdefault("close_date", DAY)
    return add(
        db, deals, **{"name": name, "stage": stage, "probability": usual.get(stage, 0), "position": 0.0, **values}
    )


def add_column(db: Database, stage: str, names: str) -> dict[str, int]:
    """One deal for each letter, from the top of the column down."""
    return {name: add_deal(db, name, stage, position=float(place)) for place, name in enumerate(names)}


def add_activity(db: Database, **values) -> int:
    return add(db, activities, **{"type": "Call", "description": "Spoke", "happened_on": DAY, **values})


def add_stage_change(db: Database, deal_id: int, from_stage: str, to_stage: str, on: date = DAY, **values) -> int:
    return add(db, stage_changes, deal_id=deal_id, from_stage=from_stage, to_stage=to_stage, changed_on=on, **values)


def row(db: Database, table, id: int) -> dict:
    with db.read() as conn:
        return dict(conn.execute(select(table).where(table.c.id == id)).mappings().one())


def rows(db: Database, table) -> list[dict]:
    with db.read() as conn:
        return [dict(r) for r in conn.execute(select(table).order_by(table.c.id)).mappings()]


def column(db: Database, stage: str) -> str:
    """The names in a column, from the top down."""
    with db.read() as conn:
        names = conn.scalars(select(deals.c.name).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id))
        return "".join(names)
