import pytest
from fastapi.testclient import TestClient

from accountable.db import Database

from .helpers import add_contact, add_deal, add_organization

NOTHING = {"items": [], "more": 0}


def search(client: TestClient, typed: str) -> dict:
    response = client.get("/api/search", params={"q": typed})
    assert response.status_code == 200
    return response.json()


def names(client: TestClient, typed: str, group: str = "organizations") -> list[str]:
    return [item["name"] for item in search(client, typed)[group]["items"]]


@pytest.mark.parametrize("typed", ["harbor", "HARBOR", "arbo", "Harbor Foods"])
def test_part_of_a_name_in_any_case_finds_each_kind(client: TestClient, db: Database, typed: str):
    add_organization(db, "Harbor Foods")
    add_contact(db, "Harbor Foods buyer")
    add_deal(db, "Harbor Foods renewal")
    assert names(client, typed) == ["Harbor Foods"]
    assert names(client, typed, "contacts") == ["Harbor Foods buyer"]
    assert names(client, typed, "deals") == ["Harbor Foods renewal"]


@pytest.mark.parametrize(
    ("name", "typed"),
    [
        ("Café Zoë", "cafe zoe"),
        ("Cafe Zoe", "CAFÉ ZOË"),
        ("ÉCOLE", "ecole"),
        # The same accented letter, stored as one character and typed as two.
        ("Caf\u00e9", "cafe\u0301"),
    ],
)
def test_accents_are_ignored_both_ways(client: TestClient, db: Database, name: str, typed: str):
    add_organization(db, name)
    assert names(client, typed) == [name]


@pytest.mark.parametrize(
    ("typed", "found"),
    [
        ("foods harbor", True),
        ("  har   foo ", True),
        ("harbor bakery", False),
        ("harborfoods", False),
    ],
)
def test_every_word_must_be_in_the_name(client: TestClient, db: Database, typed: str, found: bool):
    add_organization(db, "Harbor Foods")
    assert names(client, typed) == (["Harbor Foods"] if found else [])


def test_other_fields_do_not_match(client: TestClient, db: Database):
    harbor = add_organization(db, "Harbor", industry="Shipping", website="acme.example", notes="acme")
    add_contact(db, "Maria", organization_id=harbor, email="acme@example.com", job_title="acme")
    add_deal(db, "Renewal", organization_id=harbor)
    assert search(client, "acme") == {"organizations": NOTHING, "contacts": NOTHING, "deals": NOTHING}
    assert names(client, "harbor", "contacts") == []
    assert names(client, "harbor", "deals") == []
    assert names(client, "shipping") == []


def test_results_are_sorted_by_name_ignoring_case_and_accents(client: TestClient, db: Database):
    for name in ["co delta", "Co Écho", "Co Bravo", "co alpha"]:
        add_organization(db, name)
    assert names(client, "co") == ["co alpha", "Co Bravo", "co delta", "Co Écho"]


def test_the_same_name_is_ordered_by_number(client: TestClient, db: Database):
    first = add_organization(db, "Twin")
    second = add_organization(db, "twin")
    assert [item["id"] for item in search(client, "twin")["organizations"]["items"]] == [first, second]


def test_each_group_shows_five_and_counts_the_rest(client: TestClient, db: Database):
    for letter in "GFEDCBA":
        add_organization(db, f"Co {letter}")
    for letter in "ABCDE":
        add_contact(db, f"Co {letter}")
    found = search(client, "co")
    assert [item["name"] for item in found["organizations"]["items"]] == ["Co A", "Co B", "Co C", "Co D", "Co E"]
    assert found["organizations"]["more"] == 2
    assert len(found["contacts"]["items"]) == 5
    assert found["contacts"]["more"] == 0


def test_a_second_detail_tells_two_apart(client: TestClient, db: Database):
    harbor = add_organization(db, "Harbor Foods", industry="Food")
    contact = add_contact(db, "Harbor contact", organization_id=harbor)
    deal = add_deal(db, "Harbor deal", organization_id=harbor)
    assert search(client, "harbor") == {
        "organizations": {"items": [{"id": harbor, "name": "Harbor Foods", "detail": "Food"}], "more": 0},
        "contacts": {"items": [{"id": contact, "name": "Harbor contact", "detail": "Harbor Foods"}], "more": 0},
        "deals": {"items": [{"id": deal, "name": "Harbor deal", "detail": "Harbor Foods"}], "more": 0},
    }


def test_the_detail_is_empty_when_there_is_none(client: TestClient, db: Database):
    add_organization(db, "Solo")
    add_contact(db, "Solo")
    add_deal(db, "Solo")
    assert [group["items"][0]["detail"] for group in search(client, "solo").values()] == [None, None, None]


@pytest.mark.parametrize("typed", ["", "   ", "%", "_", "%%%", "h_rbor", "har%", "'", "\\", "\x00", "\u0301"])
def test_no_words_or_wildcards_find_nothing(client: TestClient, db: Database, typed: str):
    add_organization(db, "Harbor Foods")
    add_contact(db)
    add_deal(db)
    assert search(client, typed) == {"organizations": NOTHING, "contacts": NOTHING, "deals": NOTHING}


def test_wildcard_characters_match_themselves(client: TestClient, db: Database):
    add_organization(db, "100% Cotton_Co")
    assert names(client, "%") == ["100% Cotton_Co"]
    assert names(client, "n_c") == ["100% Cotton_Co"]


def test_no_query_at_all_finds_nothing(client: TestClient):
    assert client.get("/api/search").json() == {"organizations": NOTHING, "contacts": NOTHING, "deals": NOTHING}


def test_more_than_200_characters_are_refused(client: TestClient):
    assert client.get("/api/search", params={"q": "a" * 200}).status_code == 200
    assert client.get("/api/search", params={"q": "a" * 201}).status_code == 422
