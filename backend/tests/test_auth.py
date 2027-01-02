import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError

from accountable.main import create_app

from .helpers import NAMELESS, SAM, bearer, token

WRONG_KEY = ec.generate_private_key(ec.SECP256R1())


def api_routes() -> list[tuple[str, str]]:
    return [
        (method, route.path)
        for route in iter_route_contexts(create_app().routes)
        if route.path and route.path.startswith("/api/")
        for method in sorted(route.methods or ())
    ]


@pytest.fixture
def stranger(db):
    with TestClient(create_app(), base_url="http://127.0.0.1") as client:
        yield client


def get_meta(client: TestClient, sent: str):
    return client.get("/api/meta", headers={"Authorization": f"Bearer {sent}"})


def test_the_routes_are_found():
    assert ("GET", "/api/meta") in api_routes()
    assert ("GET", "/api/search") in api_routes()
    assert ("POST", "/api/deals/{deal_id}/move") in api_routes()


@pytest.mark.parametrize(("method", "path"), api_routes())
def test_every_api_route_refuses_without_a_token(stranger, method, path):
    address = path.replace("{organization_id}", "1").replace("{contact_id}", "1")
    address = address.replace("{deal_id}", "1").replace("{activity_id}", "1")
    reply = stranger.request(method, address)
    assert reply.status_code == 401
    assert reply.json() == {"message": "Sign in again.", "fields": {}}


def test_a_good_token_is_accepted(stranger):
    assert get_meta(stranger, token()).status_code == 200
    assert get_meta(stranger, token(NAMELESS)).status_code == 200


def test_a_little_clock_difference_is_allowed(stranger):
    assert get_meta(stranger, token(claims={"exp": int(time.time()) - 5})).status_code == 200


@pytest.mark.parametrize(
    "sent",
    [
        token(claims={"exp": int(time.time()) - 60}),
        token(key=WRONG_KEY),
        token(claims={"iss": "https://another.supabase.co/auth/v1"}),
        token(claims={"aud": "anon"}),
        token(claims={"sub": ""}),
        token(claims={"sub": "x" * 37}),
        jwt.encode({"sub": SAM["sub"]}, "", algorithm="none"),
        jwt.encode({"sub": SAM["sub"]}, "a shared secret that is long enough to use", algorithm="HS256"),
        "not a token",
    ],
    ids=["expired", "signature", "issuer", "audience", "no one", "long sub", "unsigned", "shared secret", "junk"],
)
def test_a_bad_token_is_refused(stranger, sent):
    assert get_meta(stranger, sent).status_code == 401


@pytest.mark.parametrize("claim", ["sub", "exp", "iss", "aud"])
def test_a_token_missing_a_claim_is_refused(stranger, claim):
    assert get_meta(stranger, token(claims={claim: None})).status_code == 401


def test_keys_that_cannot_be_fetched_are_not_a_refusal(stranger, monkeypatch):
    def fail(_client):
        raise PyJWKClientConnectionError("unreachable")

    monkeypatch.setattr(PyJWKClient, "fetch_data", fail)
    reply = stranger.get("/api/meta", headers=bearer())
    assert reply.status_code == 500
    assert reply.json() == {"message": "Sign-in can't be reached. Try again.", "fields": {}}


def test_a_project_with_no_signing_keys_is_not_a_refusal(stranger, monkeypatch):
    monkeypatch.setattr(PyJWKClient, "fetch_data", lambda _client: {"keys": []})
    assert stranger.get("/api/meta", headers=bearer()).status_code == 500
