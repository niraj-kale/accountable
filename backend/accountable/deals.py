"""Deals: listing, opening, adding, editing, moving and deleting them."""

from datetime import date

from fastapi import APIRouter
from sqlalchemy import Connection, delete, func, insert, select, update

from . import pipeline, rules
from .activities import count_open_follow_ups
from .db import Db
from .errors import invalid, not_found
from .links import link_main_contact, link_organization
from .schemas import DealChanges, DealRow, DeletePreview, MoveRequest, NewDeal, RecordId, SavedDeal, UndoRequest
from .tables import activities, contacts, deals, organizations, stage_changes

router = APIRouter(prefix="/deals")


def deal_rows(conn: Connection, today: date, *conditions) -> list[DealRow]:
    """Every endpoint that returns a deal uses this, so a deal looks the same everywhere."""
    query = (
        select(
            deals.c.id,
            deals.c.name,
            deals.c.organization_id,
            organizations.c.name.label("organization_name"),
            deals.c.main_contact_id,
            contacts.c.name.label("main_contact_name"),
            deals.c.stage,
            deals.c.value,
            deals.c.probability,
            deals.c.close_date,
            deals.c.position,
        )
        .select_from(
            deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
                contacts, deals.c.main_contact_id == contacts.c.id
            )
        )
        .where(*conditions)
        .order_by(deals.c.position, deals.c.id)
    )
    return [
        DealRow(**deal, late=rules.is_late(deal["stage"], deal["close_date"], today))
        for deal in conn.execute(query).mappings()
    ]


def deal_row(conn: Connection, deal_id: int, today: date) -> DealRow:
    found = deal_rows(conn, today, deals.c.id == deal_id)
    if not found:
        raise not_found("deal")
    return found[0]


@router.get("")
def list_deals(db: Db) -> list[DealRow]:
    with db.read() as conn:
        return deal_rows(conn, rules.today())


@router.post("", status_code=201)
def add_deal(body: NewDeal, db: Db) -> SavedDeal:
    today = rules.today()
    fields = body.model_dump()
    closing = body.stage not in rules.OPEN_STAGES
    if closing and "close_date" not in body.model_fields_set:
        fields["close_date"] = today
    _check_closed_deal(body.stage, fields, today)
    if fields["probability"] is None:
        fields["probability"] = rules.USUAL_PROBABILITY[body.stage]
    with db.write() as conn:
        link_organization(conn, fields)
        link_main_contact(conn, fields, fields["organization_id"])
        position = pipeline.place_at_top(conn, body.stage)
        added = conn.execute(insert(deals).values(**fields, position=position))
        customer = pipeline.make_customer(conn, fields["main_contact_id"]) if body.stage == "Won" else None
        return SavedDeal(
            deal=deal_row(conn, added.inserted_primary_key[0], today),
            new_customer=customer.name if customer and customer.is_new else None,
        )


@router.get("/{deal_id}")
def open_deal(deal_id: RecordId, db: Db) -> DealRow:
    with db.read() as conn:
        return deal_row(conn, deal_id, rules.today())


@router.patch("/{deal_id}")
def edit_deal(deal_id: RecordId, body: DealChanges, db: Db) -> SavedDeal:
    today = rules.today()
    changes = body.model_dump(exclude_unset=True)
    move = pipeline.Move()
    with db.write() as conn:
        deal = deal_row(conn, deal_id, today)
        stage = changes.pop("stage", deal.stage)
        _check_closed_deal(stage, changes, today)
        if "probability" in changes and changes["probability"] is None:
            changes["probability"] = rules.USUAL_PROBABILITY[stage]
        link_organization(conn, changes)
        link_main_contact(conn, changes, changes.get("organization_id", deal.organization_id))
        if stage != deal.stage:
            # The main contact is saved first, because they're the one a win makes a customer.
            _save(conn, deal_id, {k: v for k, v in changes.items() if k not in ("probability", "close_date")})
            move = pipeline.change_stage(
                conn,
                deal_id,
                stage,
                today,
                at_top=True,
                probability=changes.get("probability"),
                close_date=changes.get("close_date"),
            )
            changes = {"close_date": None} if changes.get("close_date", today) is None else {}
        _save(conn, deal_id, changes)
        return SavedDeal(
            deal=deal_row(conn, deal_id, today),
            stage_change_id=move.stage_change_id,
            new_customer=move.new_customer,
        )


def _save(conn: Connection, deal_id: int, changes: dict) -> None:
    if changes:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(changes))


def _check_closed_deal(stage: str, fields: dict, today: date) -> None:
    """A won or lost deal has a fixed probability, and a close date that isn't in the future."""
    if stage in rules.OPEN_STAGES:
        return
    word, fixed = stage.lower(), rules.USUAL_PROBABILITY[stage]
    problems = {}
    if fields.get("probability") not in (None, fixed):
        problems["probability"] = f"A {word} deal is always {fixed}%."
    if "close_date" in fields and fields["close_date"] is None:
        problems["close_date"] = f"A {word} deal needs a close date."
    elif fields.get("close_date", today) > today:
        problems["close_date"] = f"A {word} deal can't have a close date in the future."
    if problems:
        raise invalid(**problems)


@router.get("/{deal_id}/delete-preview")
def preview_delete(deal_id: RecordId, db: Db) -> DeletePreview:
    its_activities = activities.c.deal_id == deal_id
    with db.read() as conn:
        deal_row(conn, deal_id, rules.today())
        logged = conn.scalar(select(func.count()).where(its_activities))
        moves = conn.scalar(select(func.count()).where(stage_changes.c.deal_id == deal_id))
        return DeletePreview(entries=logged + moves, open_follow_ups=count_open_follow_ups(conn, its_activities))


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: RecordId, db: Db) -> None:
    with db.write() as conn:
        if not conn.execute(delete(deals).where(deals.c.id == deal_id)).rowcount:
            raise not_found("deal")


@router.post("/{deal_id}/move")
def move_deal(deal_id: RecordId, body: MoveRequest, db: Db) -> SavedDeal:
    today = rules.today()
    with db.write() as conn:
        move = pipeline.change_stage(conn, deal_id, body.stage, today, before_id=body.before_id)
        deal = deal_row(conn, deal_id, today)
    return SavedDeal(deal=deal, stage_change_id=move.stage_change_id, new_customer=move.new_customer)


@router.post("/{deal_id}/undo-move")
def undo_move(deal_id: RecordId, body: UndoRequest, db: Db) -> DealRow:
    today = rules.today()
    with db.write() as conn:
        pipeline.undo_move(conn, deal_id, body.stage_change_id)
        return deal_row(conn, deal_id, today)
