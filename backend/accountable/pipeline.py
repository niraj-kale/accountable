"""The only code that changes a deal's stage or place, or a contact's status after a win.

Also adds and removes the timeline entries for stages. Nothing here saves by itself: the caller's
transaction does, so a move is saved completely or not at all.
"""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import Connection, bindparam, delete, exists, func, select, update

from .db import add_row
from .errors import changed, not_found
from .rules import OPEN_STAGES, USUAL_PROBABILITY, StageName
from .tables import contacts, deals, stage_changes

# Two cards closer than this leave no room for another between them.
SMALLEST_GAP = 0.000001


@dataclass(frozen=True)
class Move:
    stage_change_id: int | None = None
    # The main contact's name, if winning this deal is what made them a customer
    new_customer: str | None = None


def change_stage(
    conn: Connection,
    deal_id: int,
    to_stage: StageName,
    today: date,
    by: str,
    before_id: int | None = None,
    at_top: bool = False,
    probability: int | None = None,
    close_date: date | None = None,
) -> Move:
    """Moves a deal to a stage, and to its place there: before another deal, at the top or at the end."""
    deal = _deal(conn, deal_id)
    position = place_at_top(conn, to_stage) if at_top else _place(conn, deal_id, to_stage, before_id)
    if to_stage == deal.stage:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(position=position, updated_by=by))
        return Move()

    closing = to_stage not in OPEN_STAGES
    # Making room may have renumbered the column this deal is leaving, so its place is read again.
    previous_position = conn.scalar(select(deals.c.position).where(deals.c.id == deal_id))
    conn.execute(
        update(deals)
        .where(deals.c.id == deal_id)
        .values(
            stage=to_stage,
            position=position,
            probability=USUAL_PROBABILITY[to_stage] if closing or probability is None else probability,
            close_date=close_date or (today if closing else deal.close_date),
            updated_by=by,
        )
    )
    customer = make_customer(conn, deal.main_contact_id, by) if to_stage == "Won" else None
    stage_change_id = add_row(
        conn,
        stage_changes,
        {
            "deal_id": deal_id,
            "from_stage": deal.stage,
            "to_stage": to_stage,
            "changed_on": today,
            "prev_probability": deal.probability,
            "prev_close_date": deal.close_date,
            "prev_position": previous_position,
            "set_position": position,
            "contact_id": customer.id if customer else None,
            "prev_contact_status": customer.previous_status if customer else None,
            "created_by": by,
        },
    )
    return Move(stage_change_id, customer.name if customer and customer.is_new else None)


def undo_move(conn: Connection, deal_id: int, stage_change_id: int, by: str) -> None:
    """Reverses the deal's latest change of stage, if it was into Won or Lost and nothing it set has changed."""
    deal = _deal(conn, deal_id)
    move = conn.execute(
        select(stage_changes).where(stage_changes.c.deal_id == deal_id).order_by(stage_changes.c.id.desc()).limit(1)
    ).one_or_none()
    refusal = changed("This deal has changed since, so the move wasn't undone.")
    if move is None or move.id != stage_change_id or move.to_stage in OPEN_STAGES:
        raise refusal
    now = (deal.stage, deal.position, deal.close_date, deal.probability)
    if now != (move.to_stage, move.set_position, move.changed_on, USUAL_PROBABILITY[move.to_stage]):
        raise refusal

    if move.prev_contact_status is not None:
        status = conn.scalar(select(contacts.c.status).where(contacts.c.id == move.contact_id))
        if status != "Customer":
            raise refusal
        _put_status_back(conn, move, by)
    conn.execute(
        update(deals)
        .where(deals.c.id == deal_id)
        .values(
            stage=move.from_stage,
            position=move.prev_position,
            close_date=move.prev_close_date,
            probability=move.prev_probability,
            updated_by=by,
        )
    )
    conn.execute(delete(stage_changes).where(stage_changes.c.id == move.id))


def place_at_top(conn: Connection, stage: str) -> float:
    top = conn.scalar(select(func.min(deals.c.position)).where(deals.c.stage == stage))
    return 0.0 if top is None else top - 1


@dataclass(frozen=True)
class Customer:
    id: int
    name: str
    previous_status: str

    @property
    def is_new(self) -> bool:
        return self.previous_status != "Customer"


def make_customer(conn: Connection, contact_id: int | None, by: str) -> Customer | None:
    """What winning a deal does to its main contact."""
    if contact_id is None:
        return None
    contact = conn.execute(select(contacts).where(contacts.c.id == contact_id)).one()
    customer = Customer(contact.id, contact.name, contact.status)
    if customer.is_new:
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="Customer", updated_by=by))
    return customer


def _deal(conn: Connection, deal_id: int):
    deal = conn.execute(select(deals).where(deals.c.id == deal_id)).one_or_none()
    if deal is None:
        raise not_found("deal")
    return deal


def _place(conn: Connection, deal_id: int, stage: str, before_id: int | None) -> float:
    """Halfway between the two neighbors, or a whole step past the last card."""
    column = conn.execute(
        select(deals.c.id, deals.c.position)
        .where(deals.c.stage == stage, deals.c.id != deal_id)
        .order_by(deals.c.position, deals.c.id)
    ).all()
    if before_id is None:
        return column[-1].position + 1 if column else 0.0
    index = next((i for i, card in enumerate(column) if card.id == before_id), None)
    if index is None:
        raise changed("That column has changed, so the card wasn't moved. Try again.")
    below = column[index].position
    if index == 0:
        return below - 1
    above = column[index - 1].position
    if below - above < SMALLEST_GAP:
        _renumber(conn, stage)
        return _place(conn, deal_id, stage, before_id)
    return (above + below) / 2


def _renumber(conn: Connection, stage: str) -> None:
    """Spreads a column out again, along with the places Undo may put a deal back to."""
    cards = conn.execute(select(deals.c.id, deals.c.position).where(deals.c.stage == stage))
    left = conn.execute(
        select(stage_changes.c.id, stage_changes.c.prev_position).where(
            stage_changes.c.from_stage == stage,
            stage_changes.c.to_stage.not_in(OPEN_STAGES),
            stage_changes.c.prev_position.is_not(None),
        )
    )
    places = [(position, 0, id) for id, position in cards] + [(position, 1, id) for id, position in left]
    new_cards, new_left = [], []
    for number, (position, kind, id) in enumerate(sorted(places)):
        (new_left if kind else new_cards).append({"row": id, "was": position, "now": float(number)})

    same_place = (stage_changes.c.deal_id == bindparam("row")) & (stage_changes.c.set_position == bindparam("was"))
    conn.execute(
        update(stage_changes)
        .where(same_place, stage_changes.c.to_stage == stage)
        .values(set_position=bindparam("now")),
        new_cards,
    )
    conn.execute(update(deals).where(deals.c.id == bindparam("row")).values(position=bindparam("now")), new_cards)
    if new_left:
        conn.execute(
            update(stage_changes).where(stage_changes.c.id == bindparam("row")).values(prev_position=bindparam("now")),
            new_left,
        )


def _put_status_back(conn: Connection, move, by: str) -> None:
    """Reverses what a win did to its main contact, unless they've won another deal since."""
    was_moved_to_won = exists().where(stage_changes.c.deal_id == deals.c.id, stage_changes.c.to_stage == "Won")
    added_as_won = exists().where(
        deals.c.created_at > move.created_at,
        deals.c.stage == "Won",
        deals.c.main_contact_id == move.contact_id,
        ~was_moved_to_won,
    )
    if conn.scalar(select(added_as_won)):
        return
    next_win = conn.execute(
        select(stage_changes.c.id, stage_changes.c.prev_contact_status)
        .where(
            stage_changes.c.id > move.id,
            stage_changes.c.to_stage == "Won",
            stage_changes.c.contact_id == move.contact_id,
            stage_changes.c.deal_id != move.deal_id,
        )
        .order_by(stage_changes.c.id)
        .limit(1)
    ).one_or_none()
    if next_win is None:
        # A customer before the win is a customer still, so there's nothing to change.
        if move.prev_contact_status != "Customer":
            before = {"status": move.prev_contact_status, "updated_by": by}
            conn.execute(update(contacts).where(contacts.c.id == move.contact_id).values(before))
    elif next_win.prev_contact_status == "Customer":
        # They're a customer because of that win now. If it's undone too, this is what they go back to.
        conn.execute(
            update(stage_changes)
            .where(stage_changes.c.id == next_win.id)
            .values(prev_contact_status=move.prev_contact_status)
        )
