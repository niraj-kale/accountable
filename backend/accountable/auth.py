"""Who's signed in, from the token Supabase gave them. Nothing else in a request says who they are."""

from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import (
    InvalidTokenError,
    PyJWKClientConnectionError,
    PyJWKClientError,
    PyJWKSetError,
    PyJWTError,
)

from .errors import Problem

# Supabase's shared secret signing (HS256) isn't accepted.
ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
LEEWAY_SECONDS = 10
FETCH_SECONDS = 10
LONGEST_ID = 36


@dataclass(frozen=True)
class Person:
    id: str
    name: str | None
    email: str


def refused() -> Problem:
    return Problem(401, "Sign in again.")


def unreachable() -> Problem:
    return Problem(500, "Sign-in can't be reached. Try again.")


class SignIn:
    """Checks tokens against the keys of one Supabase project, which are fetched and kept for a while."""

    def __init__(self, supabase_url: str):
        self.issuer = f"{supabase_url}/auth/v1"
        self._keys_address = f"{self.issuer}/.well-known/jwks.json"
        self._keys: PyJWKClient | None = None

    def person(self, token: str) -> Person:
        try:
            claims = jwt.decode(
                token,
                self._key_for(token),
                algorithms=ALGORITHMS,
                audience=AUDIENCE,
                issuer=self.issuer,
                leeway=LEEWAY_SECONDS,
                options={"require": ["exp", "iss", "aud", "sub"]},
            )
        except PyJWTError:
            raise refused() from None
        return _person(claims)

    def _key_for(self, token: str) -> jwt.PyJWK:
        header = jwt.get_unverified_header(token)
        # Checked first, so a token that can't be accepted never causes a fetch.
        if header.get("alg") not in ALGORITHMS:
            raise InvalidTokenError("Not signed in a way that's accepted")
        try:
            return self._client().get_signing_key_from_jwt(token)
        except (PyJWKClientConnectionError, PyJWKSetError, ValueError) as error:
            raise unreachable() from error
        except PyJWKClientError as error:
            raise InvalidTokenError("No key matches") from error

    def _client(self) -> PyJWKClient:
        if self._keys is None:
            self._keys = PyJWKClient(self._keys_address, timeout=FETCH_SECONDS)
        return self._keys


def _person(claims: dict) -> Person:
    id = claims["sub"]
    if not 0 < len(id) <= LONGEST_ID:
        raise refused()
    return Person(id, _name(claims.get("user_metadata")), _text(claims.get("email")) or "")


def _name(metadata: object) -> str | None:
    if not isinstance(metadata, dict):
        return None
    for key in ("display_name", "full_name", "name"):
        if name := _text(metadata.get(key)):
            return name
    return None


def _text(value: object) -> str | None:
    # Postgres can't store a NUL.
    return value.replace("\0", "").strip() or None if isinstance(value, str) else None


_bearer = HTTPBearer(auto_error=False)


def signed_in(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Person:
    if credentials is None:
        raise refused()
    return request.app.state.sign_in.person(credentials.credentials)


CurrentPerson = Annotated[Person, Depends(signed_in)]
