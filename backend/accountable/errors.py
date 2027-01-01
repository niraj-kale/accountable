"""Turns every failure into {message, fields}, in plain words."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("accountable")

CHECK_FIELDS = "Check the highlighted fields."


class StoreError(Exception):
    """A problem with the database, to show in plain words. Nothing was changed."""


class Problem(Exception):
    """Something the person can put right, or should know about."""

    def __init__(self, status: int, message: str, fields: dict[str, str] | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.fields = fields or {}


def not_found(what: str) -> Problem:
    return Problem(404, f"This {what} no longer exists.")


def changed(message: str) -> Problem:
    return Problem(409, message)


def invalid(**fields: str) -> Problem:
    return Problem(422, CHECK_FIELDS, fields)


def add_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(Problem)
    def problem(_request: Request, error: Problem) -> JSONResponse:
        return _reply(error.status, error.message, error.fields)

    @app.exception_handler(RequestValidationError)
    def invalid_input(_request: Request, error: RequestValidationError) -> JSONResponse:
        fields: dict[str, str] = {}
        for item in error.errors():
            names = [part for part in item["loc"][1:] if isinstance(part, str)]
            fields.setdefault(names[0] if names else "form", _in_plain_words(item))
        return _reply(422, CHECK_FIELDS, fields)

    @app.exception_handler(HTTPException)
    def http_error(_request: Request, error: HTTPException) -> JSONResponse:
        missing = error.status_code == 404
        return _reply(error.status_code, "This doesn't exist." if missing else "Accountable can't do that.")

    @app.exception_handler(Exception)
    def unexpected(_request: Request, error: Exception) -> JSONResponse:
        log.error("Unexpected error", exc_info=error)
        return _reply(500, "Something went wrong, and nothing was changed. Try again.")


def _reply(status: int, message: str, fields: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse({"message": message, "fields": fields or {}}, status)


def _in_plain_words(item: dict) -> str:
    kind = item["type"]
    if kind == "plain":  # written by us, in schemas.py
        return item["msg"]
    if kind == "literal_error":
        return "Choose one from the list."
    if kind == "missing":
        return "This is needed."
    if kind.startswith("int"):
        return "Enter a whole number."
    return "Check this and try again."
