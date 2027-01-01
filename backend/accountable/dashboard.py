"""Works out every dashboard figure. The definitions are in docs/spec.md, under Dashboard."""

from collections.abc import Sequence
from datetime import date
from heapq import nlargest

from fastapi import APIRouter
from sqlalchemy import Connection, Row, exists, false, func, select

from . import rules
from .db import Db
from .schemas import Dashboard, Figures, FollowUp, FunnelStage, Month, OpenStage, Recent
from .tables import activities, contacts, deals, organizations, stage_changes

RECENT = 10
FUNNEL_STAGES = (*rules.OPEN_STAGES, "Won")

router = APIRouter(prefix="/dashboard")


@router.get("")
def dashboard(db: Db) -> Dashboard:
    today = rules.today()
    with db.read() as conn:
        all_deals = conn.execute(
            select(deals.c.id, deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)
        ).all()
        losses = conn.execute(select(stage_changes).where(stage_changes.c.to_stage == "Lost")).all()
        return Dashboard(
            **figures(all_deals, losses, today).model_dump(),
            empty=not any(conn.scalar(select(exists(table.select()))) for table in (deals, contacts, organizations)),
            follow_ups=_follow_ups(conn, today),
            recent=_recent(conn),
        )


def figures(deals: Sequence, stage_changes: Sequence, today: date) -> Figures:
    open_deals = [deal for deal in deals if deal.stage in rules.OPEN_STAGES]
    months = _last_12_months(today)
    closed = [d for d in deals if d.stage in ("Won", "Lost") and _month(d.close_date) in months]
    won = [deal for deal in closed if deal.stage == "Won"]

    by_month = [_won_in(month, won) for month in months]
    return Figures(
        won_this_month=by_month[-1].value,
        won_last_month=by_month[-2].value,
        open_value=_value(open_deals),
        open_count=len(open_deals),
        late_count=sum(rules.is_late(deal.stage, deal.close_date, today) for deal in open_deals),
        expected_revenue=_expected(open_deals),
        win_rate=_percent(len(won), len(closed)),
        won_count=len(won),
        closed_count=len(closed),
        months=by_month,
        open_stages=[_open_stage(stage, open_deals) for stage in rules.OPEN_STAGES],
        funnel=_funnel(open_deals + closed, stage_changes),
    )


def _won_in(month: date, won: list) -> Month:
    deals = [deal for deal in won if _month(deal.close_date) == month]
    return Month(month=month, value=_value(deals), count=len(deals))


def _open_stage(stage: rules.StageName, open_deals: list) -> OpenStage:
    deals = [deal for deal in open_deals if deal.stage == stage]
    return OpenStage(stage=stage, value=_value(deals), expected=_expected(deals), count=len(deals))


def _funnel(deals: list, stage_changes: Sequence) -> list[FunnelStage]:
    """The value that reached each stage, counting a lost deal up to where it was lost."""
    lost_from = {
        change.deal_id: change.from_stage
        for change in sorted(stage_changes, key=lambda change: change.id)
        if change.to_stage == "Lost"
    }

    def furthest(deal) -> int:
        if deal.stage != "Lost":
            return FUNNEL_STAGES.index(deal.stage)
        stage = lost_from.get(deal.id, "New")
        # Won is only for deals that are still won.
        return FUNNEL_STAGES.index("Negotiation" if stage == "Won" else stage)

    reached = [(furthest(deal), deal.value or 0) for deal in deals]
    values = [sum(value for last, value in reached if last >= place) for place in range(len(FUNNEL_STAGES))]
    return [
        FunnelStage(stage=stage, value=value, carried_on=_percent(value, before) if before is not None else None)
        for stage, value, before in zip(FUNNEL_STAGES, values, [None, *values], strict=False)
    ]


def _last_12_months(today: date) -> list[date]:
    """The first day of each, ending with this month."""
    this_month = today.year * 12 + today.month - 1
    return [date(month // 12, month % 12 + 1, 1) for month in range(this_month - 11, this_month + 1)]


def _month(day: date) -> date:
    return day.replace(day=1)


def _value(deals: list) -> int:
    return sum(deal.value or 0 for deal in deals)


def _expected(deals: list) -> int:
    return rules.expected_revenue((deal.value, deal.probability) for deal in deals)


def _percent(part: int, whole: int) -> int | None:
    """Rounded, with halves rounded up. There's no percentage of nothing."""
    return (200 * part + whole) // (2 * whole) if whole else None


# Lists

_activities_with_names = (
    activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id)
    .outerjoin(deals, activities.c.deal_id == deals.c.id)
    .outerjoin(organizations, organizations.c.id == func.coalesce(contacts.c.organization_id, deals.c.organization_id))
)
_activity_names = (
    func.coalesce(contacts.c.name, deals.c.name).label("name"),
    organizations.c.name.label("organization_name"),
)


def _about(row: Row) -> dict:
    return {"name": row.name, "organization_name": row.organization_name, "deal_id": row.deal_id}


def _follow_ups(conn: Connection, today: date) -> list[FollowUp]:
    """Every one that isn't done, by date, so the overdue ones come first."""
    query = (
        select(activities, *_activity_names)
        .select_from(_activities_with_names)
        .where(activities.c.follow_up_on.is_not(None), activities.c.done == false())
        .order_by(activities.c.follow_up_on, activities.c.id)
    )
    return [
        FollowUp(
            id=row.id,
            on=row.follow_up_on,
            group=rules.follow_up_group(row.follow_up_on, today),
            what=row.next_step or row.description,
            contact_id=row.contact_id,
            **_about(row),
        )
        for row in conn.execute(query)
    ]


def _recent(conn: Connection) -> list[Recent]:
    logged = conn.execute(
        select(activities, *_activity_names)
        .select_from(_activities_with_names)
        .order_by(activities.c.happened_on.desc(), activities.c.created_at.desc(), activities.c.id.desc())
        .limit(RECENT)
    )
    moved = conn.execute(
        select(stage_changes, deals.c.name, organizations.c.name.label("organization_name"))
        .select_from(
            stage_changes.join(deals, stage_changes.c.deal_id == deals.c.id).outerjoin(
                organizations, deals.c.organization_id == organizations.c.id
            )
        )
        .order_by(stage_changes.c.changed_on.desc(), stage_changes.c.created_at.desc(), stage_changes.c.id.desc())
        .limit(RECENT)
    )
    entries = [
        (
            (row.happened_on, row.created_at, row.id),
            Recent(
                kind="activity",
                id=row.id,
                on=row.happened_on,
                type=row.type,
                description=row.description,
                contact_id=row.contact_id,
                **_about(row),
            ),
        )
        for row in logged
    ] + [
        (
            (row.changed_on, row.created_at, row.id),
            Recent(
                kind="stage",
                id=row.id,
                on=row.changed_on,
                from_stage=row.from_stage,
                to_stage=row.to_stage,
                # The main contact it made a customer isn't who it's about.
                contact_id=None,
                **_about(row),
            ),
        )
        for row in moved
    ]
    return [entry for _, entry in nlargest(RECENT, entries, key=lambda item: item[0])]
