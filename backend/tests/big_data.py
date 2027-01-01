"""Makes the database for the speed tests: 1,000 organizations, contacts and deals, 5,000 activities.

Run it with `python -m tests.big_data` and the database's location in ACCOUNTABLE_DB.
"""

from datetime import date, datetime, time, timedelta
from itertools import pairwise

from accountable import rules, settings, store
from accountable.db import Database
from accountable.sample_data import Records

# More than half are closed, as they are after a few years of real use.
STAGE_COUNTS: dict[rules.StageName, int] = {
    "New": 90,
    "Qualified": 110,
    "Proposal": 110,
    "Negotiation": 90,
    "Won": 380,
    "Lost": 220,
}
FIRST = [
    "Ada",
    "Ben",
    "Cara",
    "Dev",
    "Elif",
    "Femi",
    "Greta",
    "Hugo",
    "Ines",
    "Jonas",
    "Kaito",
    "Lena",
    "Milo",
    "Nora",
    "Omar",
    "Pia",
    "Quinn",
    "Rosa",
    "Sami",
    "Tara",
]
LAST = [
    "Abara",
    "Berg",
    "Cole",
    "Diaz",
    "Eriksen",
    "Fox",
    "Gupta",
    "Hall",
    "Ito",
    "Jansen",
    "Khan",
    "Lund",
    "Mora",
    "Novak",
    "Okoye",
    "Park",
    "Reyes",
    "Silva",
    "Tran",
    "Udo",
]
TRADES = ["Foods", "Logistics", "Dental", "Motors", "Builders", "Print", "Legal", "Marine", "Clinics", "Studios"]
INDUSTRIES = [
    "Retail",
    "Healthcare",
    "Transport",
    "Finance",
    "Education",
    "Hospitality",
    "Manufacturing",
    "Construction",
]
WORK = ["Support contract", "Network refresh", "Laptop rollout", "Server move", "Phone system", "Security review"]


def build_big(today: date) -> Records:
    def day(ago: int) -> date:
        return today - timedelta(days=ago)

    def logged(ago: int, second: int) -> datetime:
        return datetime.combine(day(ago + 1), time()) + timedelta(seconds=second % 80_000)

    def person(i: int) -> str:
        return f"{FIRST[i % 20]} {LAST[i // 20 % 20]}{'' if i < 400 else f' {i // 400 + 1}'}"

    organizations = [
        {
            "name": f"{LAST[i % 20]} {TRADES[i // 20 % 10]} {i + 1}",
            "industry": INDUSTRIES[i % 8],
            "website": f"https://company{i + 1}.example",
            "notes": None,
            "created_at": logged(900, i),
        }
        for i in range(1000)
    ]
    contacts = [
        {
            "name": person(i),
            "organization_id": i * 7 % 1000,
            "job_title": ["Owner", "Office Manager", "Finance Director", "Buyer"][i % 4],
            "status": rules.STATUSES[i % 3],
            "email": f"person{i + 1}@company{i * 7 % 1000 + 1}.example",
            "phone": f"(212) 555-{100 + i % 100:04}",
            "created_at": logged(890, i),
        }
        for i in range(1000)
    ]
    stages = [stage for stage, count in STAGE_COUNTS.items() for _ in range(count)]
    deals, stage_changes = [], []
    for i, stage in enumerate(stages):
        closed = stage in ("Won", "Lost")
        path = list(rules.OPEN_STAGES if closed else rules.OPEN_STAGES[: rules.OPEN_STAGES.index(stage) + 1])
        path += [stage] if closed else []
        ago = i * 3 % 1000 if closed else i % 40
        deals.append(
            {
                "name": f"{WORK[i % 6]} {i + 1}",
                "organization_id": i * 7 % 1000,
                "main_contact_id": i,
                "stage": stage,
                "value": 2000 + i * 137 % 60_000,
                "probability": rules.USUAL_PROBABILITY[stage],
                "close_date": day(ago) if closed else today + timedelta(days=i % 120 - 10),
                "position": float(i),
                "created_at": logged(ago + 60, i),
            }
        )
        for step, (start, end) in enumerate(pairwise(path)):
            back = ago + 10 * (len(path) - 2 - step)
            stage_changes.append(
                {
                    "deal_id": i,
                    "from_stage": start,
                    "to_stage": end,
                    "changed_on": day(back),
                    "created_at": logged(back, i),
                }
            )
    activities = [
        {
            "type": rules.ACTIVITY_TYPES[i % 3],
            "contact_id": i // 2 % 1000 if i % 2 else None,
            "deal_id": None if i % 2 else i // 2 % 1000,
            "description": f"Talked about the plan for the next stage of work, part {i + 1}",
            "happened_on": day(i % 700),
            "follow_up_on": today + timedelta(days=i % 60 - 20) if i % 25 == 0 else None,
            "next_step": "Send the details" if i % 50 == 0 else None,
            "done": i % 75 == 0,
            "created_at": logged(i % 700, i),
        }
        for i in range(5000)
    ]
    return Records(organizations, contacts, deals, activities, stage_changes)


def main() -> None:
    path = settings.load().db_path
    if path == settings.DEFAULT_DB:
        raise SystemExit("The speed tests must never use the real database.")
    db = Database(path)
    store.clear(db, rules.today())
    with db.write() as conn:
        store.insert_records(conn, build_big(rules.today()))
    db.close()


if __name__ == "__main__":
    main()
