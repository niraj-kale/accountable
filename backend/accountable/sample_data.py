"""Builds the sample records for a given day. The same day always gives the same records.

Every business and person here is invented. The seller supplies computers, networks and support to
small businesses. Links between records are places in the lists below; the store turns them into
record numbers when it saves them.
"""

from calendar import monthrange
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from itertools import pairwise

from .rules import OPEN_STAGES, USUAL_PROBABILITY, StageName


@dataclass(frozen=True)
class Records:
    organizations: list[dict]
    contacts: list[dict]
    deals: list[dict]
    activities: list[dict]
    stage_changes: list[dict]


# Name, industry, notes
ORGANIZATIONS = [
    ("Harbor Foods", "Food and drink", "Two warehouses and an office. Renews every January."),
    ("Northgate Logistics", "Transport", "Runs nights, so avoid calling before 10."),
    ("Larkspur Interiors", "Retail", "Three shops. Decisions go through the owner."),
    ("Summit Physio", "Healthcare", "Two partners sign everything together."),
    ("Bluebird Nurseries", "Education", "Six nurseries. Orders are placed once a term."),
    ("Wren & Co", "Professional services", None),
    ("Coastline Hotels", "Hospitality", "Quiet from January to March, so that's when they buy."),
    ("Juniper Dental", "Healthcare", None),
    ("Granite Peak Builders", "Construction", "Needs equipment that copes with dust."),
    ("Pemberton Legal", "Professional services", "Strict about security. Ask for the checklist first."),
    ("Cedar Mill Brewing", "Food and drink", "Taproom and brewery on one site."),
    ("Redwood Credit Union", "Finance", "Five branches, with a sixth opening soon."),
    ("Stonebridge Motors", "Retail", None),
    ("Tidewater Marine", "Transport", "Office is on the quay. Parking is by permit."),
    ("Beacon Housing", "Property", "Budget year starts in April."),
    ("Quayside Events", "Hospitality", None),
    ("Oakfield School", "Education", "Work has to happen in the holidays."),
    ("Orchard Street Bakery", "Food and drink", "Best reached after the morning rush."),
    ("Hollis Packaging", "Manufacturing", None),
    ("Kestrel Outdoor", "Retail", "Found us through Harbor Foods."),
    ("Linden Pharmacy", "Healthcare", None),
    ("Vale Veterinary", "Healthcare", "Open on Saturdays."),
    ("Alder & Finch", "Professional services", "Architects. They like drawings more than documents."),
    ("Fairway Insurance", "Finance", None),
    ("Marlow Print Co.", "Manufacturing", "Family business, now in its third generation."),
]

# Name, organization, job title, status. The main contact of a won deal is always a customer.
CONTACTS = [
    ("Maria Lopez", "Harbor Foods", "Operations Director", "Customer"),
    ("Tom Okafor", "Northgate Logistics", "IT Manager", "Customer"),
    ("Chloe Martin", "Larkspur Interiors", "Owner", "Qualified"),
    ("Luca Romano", "Summit Physio", "Practice Manager", "Qualified"),
    ("Amira Hassan", "Bluebird Nurseries", "Head of Operations", "Qualified"),
    ("Alice Wren", "Wren & Co", "Partner", "Customer"),
    ("Ben Carver", "Coastline Hotels", "General Manager", "Customer"),
    ("Priya Nair", "Juniper Dental", "Practice Owner", "Customer"),
    ("Joe Delgado", "Granite Peak Builders", "Site Manager", "Customer"),
    ("Ruth Adeyemi", "Pemberton Legal", "Office Manager", "Customer"),
    ("Theo Marsh", "Cedar Mill Brewing", "Co-founder", "Customer"),
    ("Grace Kim", "Redwood Credit Union", "Branch Director", "Customer"),
    ("Owen Price", "Stonebridge Motors", "Service Manager", "Customer"),
    ("Ingrid Solberg", "Tidewater Marine", "Finance Manager", "Customer"),
    ("Marcus Reid", "Beacon Housing", "Head of Property", "Customer"),
    ("Sofia Marino", "Quayside Events", "Events Director", "Lead"),
    ("Daniel Boateng", "Oakfield School", "Business Manager", "Customer"),
    ("Hannah Fischer", "Orchard Street Bakery", "Owner", "Customer"),
    ("Victor Hollis", "Hollis Packaging", "Managing Director", "Lead"),
    ("Nadia Rahman", "Kestrel Outdoor", "Retail Manager", "Lead"),
    ("Samuel Linden", "Linden Pharmacy", "Pharmacist", "Lead"),
    ("Emma Vale", "Vale Veterinary", "Senior Vet", "Lead"),
    ("Hugo Finch", "Alder & Finch", "Director", "Qualified"),
    ("Leah Goldberg", "Fairway Insurance", "Operations Manager", "Customer"),
    ("Arthur Marlow", "Marlow Print Co.", "Owner", "Customer"),
    ("James Whitfield", "Harbor Foods", "Warehouse Manager", "Customer"),
    ("Elena Petrova", "Northgate Logistics", "Fleet Coordinator", "Qualified"),
    ("Kofi Mensah", "Larkspur Interiors", "Shop Manager", "Lead"),
    ("Julia Novak", "Summit Physio", "Physiotherapist", "Lead"),
    ("Patrick Doyle", "Bluebird Nurseries", "Finance Officer", "Lead"),
    ("Mei Tanaka", "Wren & Co", "Office Manager", "Customer"),
    ("Carlos Mendes", "Coastline Hotels", "Front of House Manager", "Lead"),
    ("Sarah Lindqvist", "Juniper Dental", "Receptionist", "Lead"),
    ("Ryan Gallagher", "Granite Peak Builders", "Project Manager", "Qualified"),
    ("Isabel Moreau", "Pemberton Legal", "Partner", "Qualified"),
    ("Noah Bennett", "Cedar Mill Brewing", "Taproom Manager", "Customer"),
    ("Fatima Zahra", "Redwood Credit Union", "Project Officer", "Qualified"),
    ("Liam Walsh", "Stonebridge Motors", "Sales Manager", "Lead"),
    ("Astrid Holm", "Tidewater Marine", "Harbor Office Lead", "Lead"),
    ("Derek Chambers", "Beacon Housing", "Procurement Officer", "Qualified"),
    ("Yuki Mori", "Quayside Events", "Venue Coordinator", "Lead"),
    ("Rebecca Stone", "Oakfield School", "Head Teacher", "Lead"),
    ("Oliver Grant", "Orchard Street Bakery", "Shop Manager", "Lead"),
    ("Anika Sharma", "Hollis Packaging", "Production Manager", "Lead"),
    ("Finn Gallo", "Kestrel Outdoor", "Buyer", "Lead"),
    ("Teresa Vogel", "Linden Pharmacy", "Store Manager", "Lead"),
    ("Callum Reeves", "Vale Veterinary", "Practice Manager", "Lead"),
    ("Naomi Alder", "Alder & Finch", "Director", "Qualified"),
    ("George Papadakis", "Fairway Insurance", "Claims Manager", "Lead"),
    ("Lucy Marlow", "Marlow Print Co.", "Production Lead", "Customer"),
    ("Zoe Campbell", "Harbor Foods", "Finance Manager", "Customer"),
    ("Andre Silva", "Northgate Logistics", "Depot Manager", "Lead"),
    ("Helen Foster", "Coastline Hotels", "Finance Director", "Qualified"),
    ("Dmitri Volkov", "Granite Peak Builders", "Owner", "Lead"),
    ("Claire Dubois", "Redwood Credit Union", "Chief Operating Officer", "Lead"),
    ("Peter Nyberg", "Beacon Housing", "Finance Lead", "Lead"),
    ("Amelia Hart", "Oakfield School", "Head of Computing", "Lead"),
    ("Jonas Weber", "Fairway Insurance", "Branch Manager", "Lead"),
    ("Rosa Jimenez", None, "Independent bookkeeper", "Lead"),
    ("Martin Clarke", None, "Business adviser", "Lead"),
]

# Stage, deal, organization, value, days until it closes, days since it last moved, then a
# probability set by hand and a main contact, where they aren't the usual ones
OPEN_DEALS = [
    ("New", "Guest Wi-Fi", "Quayside Events", 9_800, 29, 4),
    ("New", "New branch setup", "Redwood Credit Union", 42_000, 90, 9),
    ("New", "Laptop rollout", "Oakfield School", 27_500, 78, 12),
    ("New", "Support contract", "Orchard Street Bakery", 4_800, 22, 15),
    ("New", "Server move", "Hollis Packaging", 21_000, 71, 18),
    ("New", "Office network refresh", "Kestrel Outdoor", 18_000, 57, 20),
    ("New", "Backup and recovery", "Linden Pharmacy", 7_200, 36, 26),
    ("Qualified", "Warehouse Wi-Fi", "Northgate Logistics", 36_000, 50, 6, 40, "Elena Petrova"),
    ("Qualified", "Till system upgrade", "Larkspur Interiors", 16_000, -13, 24),
    ("Qualified", "Support contract", "Beacon Housing", 19_200, 15, 11),
    ("Qualified", "Security review", "Pemberton Legal", 14_500, 28, 13, None, "Isabel Moreau"),
    ("Qualified", "Meeting room screens", "Alder & Finch", 11_400, 34, 16),
    ("Qualified", "Email move", "Stonebridge Motors", 8_900, 21, 2),
    ("Proposal", "Booking system", "Coastline Hotels", 48_000, 29, 8),
    ("Proposal", "Support contract", "Summit Physio", 12_600, -2, 17),
    ("Proposal", "Network refresh", "Tidewater Marine", 31_000, 40, 10),
    ("Proposal", "Site office setup", "Granite Peak Builders", 23_500, 13, 14, None, "Ryan Gallagher"),
    ("Proposal", "Tablet rollout", "Bluebird Nurseries", 13_900, 20, 3),
    ("Negotiation", "Annual renewal", "Harbor Foods", 54_000, 8, 5),
    ("Negotiation", "Practice system", "Juniper Dental", 38_500, 14, 1),
    ("Negotiation", "Fleet tracking", "Northgate Logistics", 29_000, -9, 19),
    ("Negotiation", "Support contract", "Fairway Insurance", 22_400, 12, 7, 90),
    ("Negotiation", "Backup and recovery", "Wren & Co", 9_600, 6, 9),
]

# Deal, organization, value, months ago, day of the month
WON_DEALS = [
    ("Support contract", "Cedar Mill Brewing", 18_000, 0, 31),
    ("Office move", "Pemberton Legal", 48_000, 0, 9),
    ("Network refresh", "Redwood Credit Union", 34_000, 1, 19),
    ("Phone system", "Beacon Housing", 19_000, 1, 6),
    ("Server move", "Harbor Foods", 28_000, 2, 21),
    ("Support contract", "Marlow Print Co.", 15_000, 2, 8),
    ("Classroom screens", "Oakfield School", 48_500, 3, 24),
    ("Security review", "Fairway Insurance", 22_500, 4, 13),
    ("Site cameras", "Granite Peak Builders", 24_000, 5, 28),
    ("Laptop rollout", "Wren & Co", 18_000, 5, 9),
    ("Guest Wi-Fi", "Coastline Hotels", 26_000, 6, 17),
    ("Card payments", "Orchard Street Bakery", 35_500, 7, 26),
    ("Phone system", "Northgate Logistics", 17_000, 8, 15),
    ("Backup and recovery", "Juniper Dental", 16_500, 9, 25),
    ("Radio upgrade", "Tidewater Marine", 12_000, 9, 4),
    ("Laptop rollout", "Harbor Foods", 19_500, 10, 18),
    ("Support contract", "Stonebridge Motors", 14_000, 11, 22),
]

# Deal, organization, value, days ago, the stage it was lost from
LOST_DEALS = [
    ("Workshop network", "Stonebridge Motors", 26_000, 21, "Proposal"),
    ("Till system", "Linden Pharmacy", 13_500, 37, "Qualified"),
    ("Event app", "Quayside Events", 32_000, 63, "New"),
    ("Server move", "Marlow Print Co.", 21_500, 90, "Negotiation"),
    ("Phone system", "Larkspur Interiors", 9_000, 111, "New"),
    ("Booking system", "Summit Physio", 16_500, 133, "Proposal"),
    ("Security review", "Coastline Hotels", 24_000, 168, "Qualified"),
    ("Tablet rollout", "Vale Veterinary", 11_000, 203, "Qualified"),
    ("Network refresh", "Bluebird Nurseries", 15_500, 231, "New"),
    ("Stock system", "Cedar Mill Brewing", 17_000, 294, "Proposal"),
]

# Days ago, type, who or which deal, what happened, then a follow-up: days from today, next step
# and whether it's done. A deal is written as (name, organization).
RECENT_ACTIVITIES: list[tuple] = [
    (0, "Call", "Theo Marsh", "Agreed the final price"),
    (0, "Email", "Maria Lopez", "Sent the renewal terms for next year", 0, "Confirm the renewal price"),
    (1, "Call", "Grace Kim", "Wants the new branch open by spring"),
    (1, "Note", ("Booking system", "Coastline Hotels"), "Two other suppliers are quoting"),
    (2, "Email", ("Network refresh", "Tidewater Marine"), "Asked for the floor plans"),
    (3, "Call", ("Support contract", "Beacon Housing"), "Budget approved for the new contract"),
    (3, "Email", "Priya Nair", "Sent the practice system contract to review", 7, "Share two customer references"),
    (4, "Call", ("Backup and recovery", "Wren & Co"), "Happy with the quote", 4, "Send the support contract to sign"),
    (4, "Note", "Sofia Marino", "Met at the hospitality fair. Wants Wi-Fi for 400 guests"),
    (
        5,
        "Call",
        ("Booking system", "Coastline Hotels"),
        "Asked for a demonstration with the front desk team",
        5,
        "Walk through the booking system",
    ),
    (5, "Email", "Zoe Campbell", "Asked for last year's invoices"),
    (
        6,
        "Note",
        ("Tablet rollout", "Bluebird Nurseries"),
        "Needs 24 tablets, all in rugged cases",
        -1,
        "Check stock for 24 tablets",
    ),
    (6, "Call", "Elena Petrova", "Confirmed the size of both warehouses", 14, "Price the extra access points"),
    (7, "Email", ("Support contract", "Fairway Insurance"), "They accepted the longer response times"),
    (8, "Call", ("Site office setup", "Granite Peak Builders"), "Site opens next month", 11, "Arrange the site visit"),
    (9, "Note", "Isabel Moreau", "Wants the review done before their audit", 19, "Follow up on the security review"),
    (
        9,
        "Email",
        ("Support contract", "Summit Physio"),
        "Sent the proposal to both partners",
        -2,
        "Ask if the proposal went to the partners",
    ),
    (
        10,
        "Call",
        ("Till system upgrade", "Larkspur Interiors"),
        "Wants a lower price for three shops",
        -3,
        "Send the revised quote",
    ),
    (11, "Note", "Daniel Boateng", "Laptops have to arrive before the new term"),
    (12, "Call", "Hugo Finch", "Showed two screen sizes. Prefers the larger one"),
    (
        13,
        "Call",
        ("Fleet tracking", "Northgate Logistics"),
        "Signing was put back by their finance team",
        -9,
        "Agree a new signing date",
    ),
    (14, "Email", "Victor Hollis", "Sent an outline price for the server move"),
    (15, "Call", "Hannah Fischer", "Pleased with the card machines. Interested in support"),
    (16, "Note", "Rosa Jimenez", "Has three clients who might need new laptops"),
    (17, "Email", "Nadia Rahman", "Sent our network checklist"),
    (18, "Call", "Marcus Reid", "Phones are working well in every office", -10, "Send the user guide", True),
    (19, "Note", "Martin Clarke", "Offered to introduce us to two local firms"),
    (20, "Email", "Owen Price", "Asked how the email move would work", -14, "Send the steps and dates", True),
    (21, "Call", "Samuel Linden", "Worried about losing prescription records"),
    (22, "Note", "Emma Vale", "Happy with their current supplier until the summer"),
    (24, "Call", "Mei Tanaka", "Walked through the backup report", -20, "Send last month's report", True),
    (26, "Email", "Fatima Zahra", "Sent a plan for the sixth branch"),
    (28, "Call", "James Whitfield", "Server is running well since the move", -21, "Check in after two weeks", True),
    (31, "Note", "Derek Chambers", "New contact for purchase orders"),
    (33, "Email", "Naomi Alder", "Asked for drawings of the meeting rooms"),
    (35, "Call", "Helen Foster", "Will approve the booking system if it pays back in two years"),
]

# What was said on the way to a win or a loss, a few weeks and a few days before it closed
EARLIER = [
    ("Call", "Talked through what they need"),
    ("Email", "Sent some examples of similar work"),
    ("Note", "Visited the office and counted the desks"),
    ("Call", "Went over the first quote together"),
    ("Email", "Answered their questions about support hours"),
    ("Note", "They have one other supplier in mind"),
]
BEFORE_A_WIN = [
    ("Call", "Said yes, with work starting next month"),
    ("Email", "Received the signed order"),
    ("Call", "Agreed the price and the start date"),
    ("Note", "The deposit has been paid"),
]
BEFORE_A_LOSS = [
    ("Call", "Chose another supplier on price"),
    ("Email", "Project put off until next year"),
    ("Note", "The budget went to something else"),
]
# How long ago each contact was first spoken to is spread over the last year
FIRST_CONTACT = [
    ("Call", "First call. Asked for more about what we do"),
    ("Email", "Replied to our introduction"),
    ("Note", "Came to us through a customer"),
]


def build_sample(today: date) -> Records:
    # Entries count as logged the day before they happened. That keeps them in order, and below
    # anything really logged later today, whatever the time zone.
    entries = 0

    def logged(day: date) -> datetime:
        nonlocal entries
        entries += 1
        return datetime.combine(day - timedelta(days=1), time()) + timedelta(seconds=entries)

    def ago(days: int) -> date:
        return today - timedelta(days=days)

    organization_index = {name: i for i, (name, *_) in enumerate(ORGANIZATIONS)}
    contact_index = {name: i for i, (name, *_) in enumerate(CONTACTS)}
    usual_contact = {organization: name for name, organization, *_ in reversed(CONTACTS)}

    organizations = [
        {
            "name": name,
            "industry": industry,
            "website": f"https://{_letters(name)}.example",
            "notes": notes,
            "created_at": logged(ago(400)),
        }
        for name, industry, notes in ORGANIZATIONS
    ]
    contacts = [
        {
            "name": name,
            "organization_id": organization_index.get(organization),
            "job_title": job_title,
            "status": status,
            "email": f"{name.lower().replace(' ', '.')}@{_letters(organization or 'mailbox')}.example",
            "phone": f"(212) 555-{100 + i:04}",
            "created_at": logged(ago(380)),
        }
        for i, (name, organization, job_title, status) in enumerate(CONTACTS)
    ]

    deals: list[dict] = []
    activities: list[dict] = []
    moves: list[tuple[int, str, str, date]] = []
    deal_index: dict[tuple[str, str], int] = {}

    def add_deal(stage, name, organization, value, close_date, opened, probability=None, contact=None) -> int:
        deals.append(
            {
                "name": name,
                "organization_id": organization_index[organization],
                "main_contact_id": contact_index[contact or usual_contact[organization]],
                "stage": stage,
                "value": value,
                "probability": USUAL_PROBABILITY[stage] if probability is None else probability,
                "close_date": close_date,
                "position": float(sum(deal["stage"] == stage for deal in deals)),
                "created_at": logged(opened),
            }
        )
        if stage in OPEN_STAGES:
            deal_index[name, organization] = len(deals) - 1
        return len(deals) - 1

    def add_moves(deal: int, path: list[StageName], last: date, gap: int) -> None:
        """Moves through each stage in turn, reaching the last one on the given day."""
        steps = list(pairwise(path))
        for i, (from_stage, to_stage) in enumerate(steps):
            moves.append((deal, from_stage, to_stage, last - timedelta(days=gap * (len(steps) - 1 - i))))

    def add_activity(day, kind, description, *, contact=None, deal=None, follow_up=None, next_step=None, done=False):
        activities.append(
            {
                "type": kind,
                "contact_id": contact,
                "deal_id": deal,
                "description": description,
                "happened_on": day,
                "follow_up_on": follow_up,
                "next_step": next_step,
                "done": done,
            }
        )

    for i, (stage, name, organization, value, closes_in, moved, *by_hand) in enumerate(OPEN_DEALS):
        probability, contact = (*by_hand, None, None)[:2]
        path = list(OPEN_STAGES[: OPEN_STAGES.index(stage) + 1])
        gap = 8 + i % 5
        opened = ago(moved + gap * (len(path) - 1) + (5 if len(path) > 1 else 0))
        deal = add_deal(
            stage, name, organization, value, today + timedelta(days=closes_in), opened, probability, contact
        )
        add_moves(deal, path, ago(moved), gap)

    for i, (name, organization, value, months_ago, day) in enumerate(WON_DEALS):
        won_on = _day_in_month(today, months_ago, day)
        gap = 9 + i % 6
        deal = add_deal("Won", name, organization, value, won_on, won_on - timedelta(days=gap * 4))
        add_moves(deal, [*OPEN_STAGES, "Won"], won_on, gap)
        add_activity(won_on - timedelta(days=gap * 3), *EARLIER[i % len(EARLIER)], deal=deal)
        if months_ago:
            add_activity(won_on, *BEFORE_A_WIN[i % len(BEFORE_A_WIN)], deal=deal)

    for i, (name, organization, value, days_ago, lost_from) in enumerate(LOST_DEALS):
        lost_on = ago(days_ago)
        gap = 7 + i % 6
        path: list[StageName] = [*OPEN_STAGES[: OPEN_STAGES.index(lost_from) + 1], "Lost"]
        deal = add_deal("Lost", name, organization, value, lost_on, lost_on - timedelta(days=gap * len(path)))
        add_moves(deal, path, lost_on, gap)
        add_activity(lost_on - timedelta(days=gap), *EARLIER[(i + 3) % len(EARLIER)], deal=deal)
        add_activity(lost_on, *BEFORE_A_LOSS[i % len(BEFORE_A_LOSS)], deal=deal)

    for i in range(len(CONTACTS)):
        add_activity(ago(40 + i * 5), *FIRST_CONTACT[i % len(FIRST_CONTACT)], contact=i)

    # Written newest first above, so they're logged in reverse
    for days_ago, kind, about, description, *follow_up in reversed(RECENT_ACTIVITIES):
        due, next_step, done = (*follow_up, *(None, None, False)[len(follow_up) :])
        add_activity(
            ago(days_ago),
            kind,
            description,
            contact=contact_index[about] if isinstance(about, str) else None,
            deal=None if isinstance(about, str) else deal_index[about],
            follow_up=None if due is None else today + timedelta(days=due),
            next_step=next_step,
            done=done,
        )

    for activity in activities:
        activity["created_at"] = logged(activity["happened_on"])
    stage_changes = [
        {
            "deal_id": deal,
            "from_stage": from_stage,
            "to_stage": to_stage,
            "changed_on": day,
            "created_at": logged(day),
        }
        for deal, from_stage, to_stage, day in moves
    ]
    return Records(organizations, contacts, deals, activities, stage_changes)


def _letters(name: str) -> str:
    return "".join(c for c in name.lower() if c.isalnum())


def _day_in_month(today: date, months_ago: int, day: int) -> date:
    """That day of an earlier month, or the closest one that exists. Never after today."""
    year, month = divmod(today.year * 12 + today.month - 1 - months_ago, 12)
    last = today.day if months_ago == 0 else monthrange(year, month + 1)[1]
    return date(year, month + 1, min(day, last))
