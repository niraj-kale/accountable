import pytest

from accountable.tables import activities

from .helpers import DAY, add_activity, add_contact, add_deal, row, rows
from .test_organizations import fields

TOMORROW = "2026-10-16"
YESTERDAY = "2026-10-14"


@pytest.fixture
def contact_id(db):
    return add_contact(db)


def log(client, **values):
    return client.post("/api/activities", json={"type": "Call", "description": "Spoke about prices", **values})


def test_log_on_a_contact(client, db, contact_id):
    reply = log(client, contact_id=contact_id, follow_up_on=TOMORROW, next_step="Send the quote")
    assert reply.status_code == 201
    entry = reply.json()
    assert entry == {
        "kind": "activity",
        "id": entry["id"],
        "on": "2026-10-15",
        "type": "Call",
        "description": "Spoke about prices",
        "follow_up_on": TOMORROW,
        "next_step": "Send the quote",
        "done": False,
        "overdue": False,
        "from_stage": None,
        "to_stage": None,
        "deal_id": None,
        "deal_name": None,
        "added_by": "Sam Reed",
    }
    saved = row(db, activities, entry["id"])
    assert (saved["contact_id"], saved["deal_id"], saved["happened_on"]) == (contact_id, None, DAY)


@pytest.mark.parametrize("kind", ["Note", "Call", "Email"])
def test_log_each_type_on_a_deal(client, db, kind):
    deal_id = add_deal(db)
    entry = log(client, type=kind, deal_id=deal_id, happened_on=YESTERDAY).json()
    assert (entry["type"], entry["on"], entry["deal_id"]) == (kind, YESTERDAY, deal_id)
    assert row(db, activities, entry["id"])["deal_id"] == deal_id


def test_it_belongs_to_one_contact_or_one_deal_never_both(client, db, contact_id):
    deal_id = add_deal(db)
    assert log(client).status_code == 422
    assert log(client, contact_id=contact_id, deal_id=deal_id).status_code == 422
    assert rows(db, activities) == []


@pytest.mark.parametrize(
    ("kind", "message"),
    [
        ("contact", "This contact no longer exists."),
        ("deal", "This deal no longer exists."),
    ],
)
def test_logging_on_a_record_that_has_gone(client, kind, message):
    reply = log(client, **{f"{kind}_id": 99})
    assert (reply.status_code, reply.json()["message"]) == (404, message)


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        ({"description": "  "}, {"description": "Say what happened."}),
        ({"description": "x" * 5001}, {"description": "Use 5,000 characters or fewer."}),
        ({"happened_on": TOMORROW}, {"happened_on": "Use today or an earlier date."}),
        ({"happened_on": "soon"}, {"happened_on": "Enter a date, such as Dec 31, 2026."}),
        ({"type": "Fax"}, {"type": "Choose one from the list."}),
        ({"follow_up_on": TOMORROW, "next_step": "x" * 301}, {"next_step": "Use 300 characters or fewer."}),
    ],
)
def test_what_is_refused(client, db, contact_id, values, expected):
    reply = log(client, contact_id=contact_id, **values)
    assert reply.status_code == 422
    assert fields(reply) == expected
    assert rows(db, activities) == []


def test_editing_changes_only_what_is_sent(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id, follow_up_on=DAY, next_step="Call back")
    entry = client.patch(f"/api/activities/{id}", json={"type": "Email", "happened_on": YESTERDAY}).json()
    assert (entry["type"], entry["on"], entry["description"]) == ("Email", YESTERDAY, "Spoke")
    assert (entry["follow_up_on"], entry["next_step"]) == ("2026-10-15", "Call back")


def test_an_edit_is_checked_too(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id)
    before = row(db, activities, id)
    for change in ({"happened_on": TOMORROW}, {"happened_on": None}, {"description": ""}):
        reply = client.patch(f"/api/activities/{id}", json=change)
        assert reply.status_code == 422
        assert list(fields(reply)) == list(change)
    assert row(db, activities, id) == before


def test_removing_the_follow_up_date_clears_the_next_step_and_done(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id, follow_up_on=DAY, next_step="Call back", done=True)
    entry = client.patch(f"/api/activities/{id}", json={"follow_up_on": None}).json()
    assert (entry["follow_up_on"], entry["next_step"], entry["done"]) == (None, None, False)


def test_without_a_follow_up_date_there_is_no_next_step_and_nothing_to_mark_done(client, db, contact_id):
    entry = log(client, contact_id=contact_id, next_step="Call back").json()
    assert entry["next_step"] is None
    assert client.patch(f"/api/activities/{entry['id']}", json={"done": True}).json()["done"] is False


def test_marking_done_and_not_done(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id, follow_up_on=DAY.replace(day=1))
    done = client.patch(f"/api/activities/{id}", json={"done": True}).json()
    assert (done["done"], done["overdue"]) == (True, False)
    open_again = client.patch(f"/api/activities/{id}", json={"done": False}).json()
    assert (open_again["done"], open_again["overdue"]) == (False, True)


def test_a_new_date_for_a_follow_up_that_was_done_opens_it_again(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id, follow_up_on=DAY, next_step="Call back", done=True)
    entry = client.patch(f"/api/activities/{id}", json={"follow_up_on": "2026-10-22"}).json()
    assert (entry["follow_up_on"], entry["done"]) == ("2026-10-22", False)
    assert [f["id"] for f in client.get("/api/dashboard").json()["follow_ups"]] == [id]


@pytest.mark.parametrize(
    "change",
    [
        {"description": "Spoke again"},
        {"follow_up_on": DAY.isoformat()},
        {"follow_up_on": "2026-10-22", "done": True},
    ],
)
def test_other_edits_leave_a_follow_up_done(client, db, contact_id, change):
    id = add_activity(db, contact_id=contact_id, follow_up_on=DAY, done=True)
    assert client.patch(f"/api/activities/{id}", json=change).json()["done"] is True


def test_deleting(client, db, contact_id):
    id = add_activity(db, contact_id=contact_id)
    other = add_activity(db, contact_id=contact_id)
    assert client.delete(f"/api/activities/{id}").status_code == 204
    assert [r["id"] for r in rows(db, activities)] == [other]


def test_one_that_has_gone(client):
    for reply in (client.patch("/api/activities/9", json={"done": True}), client.delete("/api/activities/9")):
        assert (reply.status_code, reply.json()["message"]) == (404, "This activity no longer exists.")
