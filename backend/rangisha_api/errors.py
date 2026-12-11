"""One error shape for every response: {"status", "code", "message"}. Never leaks internals."""
from __future__ import annotations

import logging

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

log = logging.getLogger(__name__)


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, headers: dict[str, str] | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.headers = headers or {}


def _body(status: int, code: str, message: str):
    response = jsonify({"status": status, "code": code, "message": message})
    response.status_code = status
    response.headers["Cache-Control"] = "no-store"
    return response


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(ApiError)
    def _api_error(e: ApiError):
        response = _body(e.status, e.code, e.message)
        response.headers.update(e.headers)
        return response

    @app.errorhandler(RequestEntityTooLarge)
    def _too_large(_e):
        return _body(413, "FILE_TOO_LARGE", "The file is too large. Images may be at most 8 MB.")

    @app.errorhandler(HTTPException)
    def _http(e: HTTPException):
        code = (e.name or "ERROR").upper().replace(" ", "_")
        return _body(e.code or 500, code, e.description or e.name)

    @app.errorhandler(Exception)
    def _unexpected(e: Exception):
        log.exception("Unhandled error")
        return _body(500, "INTERNAL", "Something went wrong. Please try again.")
