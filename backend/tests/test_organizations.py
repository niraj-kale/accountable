import pytest

from accountable.tables import contacts, deals, organizations

from .helpers import DAY, add_activity, add_contact, add_deal, add_organization, row, rows

FULL = {"name": "Harbor Foods", "industry": "Food and drink", "website": "https://harbor.example", "notes": "Two sites"}


def fields(reply) -> dict:
    assert reply.status_code == 422, reply.text
    assert reply.json()["message"] == "Check the highlighted fields."
    return reply.json()["fields"]


def test_add_and_list(client):
    added = client.post("/api/organizations", json=FULL)
    assert added.status_code == 201
    expected = {**FULL, "id": added.json()["id"], "contact_count": 0, "deal_count": 0, "open_value": 0}
    expected |= {"added_by": "Sam Reed", "changed_by": None}
    assert added.json() == expected
    assert client.get("/api/organizations").json() == [expected]


def test_only_a_name_is_needed(client):
    reply = client.post("/api/organizations", json={"name": "Harbor Foods"}).json()
    assert (reply["industry"], reply["website"], reply["notes"]) == (None, None, None)


def test_the_counts_and_open_value(client, db):
    organization_id, other = add_organization(db), add_organization(db, "Other")
    add_contact(db, organization_id=organization_id)
    add_contact(db, "Tom", organization_id=organization_id)
    add_deal(db, organization_id=organization_id, value=1000)
    add_deal(db, stage="Negotiation", organization_id=organization_id, value=500)
    add_deal(db, stage="Proposal", organization_id=organization_id, value=None)
    add_deal(db, stage="Won", organization_id=organization_id, value=7000)
    add_deal(db, stage="Lost", organization_id=organization_id, value=9000)
    found = {o["id"]: o for o in client.get("/api/organizations").json()}
    assert (found[organization_id]["contact_count"], found[organization_id]["deal_count"]) == (2, 5)
    assert found[organization_id]["open_value"] == 1500
    assert (found[other]["contact_count"], found[other]["deal_count"], found[other]["open_value"]) == (0, 0, 0)


def test_opening_one_shows_its_contacts_and_deals(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db, organization_id=organization_id)
    deal_id = add_deal(db, organization_id=organization_id)
    add_contact(db, "Someone else")
    add_deal(db, "Something else")
    page = client.get(f"/api/organizations/{organization_id}").json()
    assert page["name"] == "Harbor Foods"
    assert [c["id"] for c in page["contacts"]] == [contact_id]
    assert [d["id"] for d in page["deals"]] == [deal_id]


def test_only_the_fields_sent_change(client):
    id = client.post("/api/organizations", json=FULL).json()["id"]
    reply = client.patch(f"/api/organizations/{id}", json={"industry": "Retail"})
    assert reply.status_code == 200
    assert reply.json() | FULL == reply.json() | {"industry": "Food and drink"}
    assert reply.json()["industry"] == "Retail"
    assert client.patch(f"/api/organizations/{id}", json={"notes": ""}).json()["notes"] is None
    assert client.patch(f"/api/organizations/{id}", json={}).json()["name"] == "Harbor Foods"


@pytest.mark.parametrize("name", ["", "   ", None])
def test_a_name_is_required(client, name):
    assert fields(client.post("/api/organizations", json={"name": name})) == {"name": "Enter a name."}
    id = client.post("/api/organizations", json=FULL).json()["id"]
    assert fields(client.patch(f"/api/organizations/{id}", json={"name": name})) == {"name": "Enter a name."}


def test_text_is_trimmed(client):
    reply = client.post("/api/organizations", json={"name": "  Harbor Foods ", "industry": "  "}).json()
    assert (reply["name"], reply["industry"]) == ("Harbor Foods", None)


@pytest.mark.parametrize(("field", "limit"), [("name", 200), ("industry", 300), ("notes", 5000)])
def test_the_limits_on_text(client, field, limit):
    fits = client.post("/api/organizations", json={"name": "x", field: "é" * limit})
    assert fits.status_code == 201
    assert fits.json()[field] == "é" * limit
    refused = fields(client.post("/api/organizations", json={"name": "x", field: "é" * (limit + 1)}))
    assert refused == {field: f"Use {limit:,} characters or fewer."}


@pytest.mark.parametrize(
    ("typed", "saved"),
    [
        ("harborfoods.com", "https://harborfoods.com"),
        ("www.harborfoods.com/about?x=1", "https://www.harborfoods.com/about?x=1"),
        ("http://harborfoods.com", "http://harborfoods.com"),
        ("HTTPS://harborfoods.com", "HTTPS://harborfoods.com"),
        ("shop.harborfoods.com:8080", "https://shop.harborfoods.com:8080"),
        ("bücher.example", "https://bücher.example"),
        ("", None),
    ],
)
def test_websites(client, typed, saved):
    assert client.post("/api/organizations", json={"name": "x", "website": typed}).json()["website"] == saved


@pytest.mark.parametrize(
    "typed",
    [
        "javascript:alert(1)",
        "javascript://harbor.com/%0aalert(1)",
        "data:text/html,x",
        "ftp://harbor.com",
        "mailto:maria@harbor.com",
        "not a website",
        "harbor",
        "https://",
        "https://user:pass@harbor.com",
    ],
)
def test_websites_that_are_refused(client, typed):
    assert fields(client.post("/api/organizations", json={"name": "x", "website": typed})) == {
        "website": "Enter a website, such as harborfoods.com."
    }


def test_deleting_keeps_contacts_and_deals_and_the_preview_counts_them(client, db):
    organization_id = add_organization(db)
    contact_id = add_contact(db, organization_id=organization_id)
    add_contact(db, "Tom", organization_id=organization_id)
    deal_id = add_deal(db, organization_id=organization_id)
    add_activity(db, contact_id=contact_id)
    preview = client.get(f"/api/organizations/{organization_id}/delete-preview").json()
    assert preview == {"contacts": 2, "deals": 1, "entries": 0, "open_follow_ups": 0}

    assert client.delete(f"/api/organizations/{organization_id}").status_code == 204
    assert rows(db, organizations) == []
    assert row(db, contacts, contact_id)["organization_id"] is None
    assert row(db, deals, deal_id)["organization_id"] is None


def test_a_missing_organization(client):
    for reply in (
        client.get("/api/organizations/9"),
        client.patch("/api/organizations/9", json={"name": "x"}),
        client.delete("/api/organizations/9"),
        client.get("/api/organizations/9/delete-preview"),
    ):
        assert reply.status_code == 404
        assert reply.json()["message"] == "This organization no longer exists."


def test_two_can_have_the_same_name(client):
    assert client.post("/api/organizations", json=FULL).status_code == 201
    assert client.post("/api/organizations", json=FULL).status_code == 201
    assert len(client.get("/api/organizations").json()) == 2


def test_the_day_used_here_is_the_test_day(client):
    assert client.get("/api/meta").json()["today"] == DAY.isoformat()
