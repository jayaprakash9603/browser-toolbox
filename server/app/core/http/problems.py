"""RFC 7807 problem details for every error the API returns."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.http.context import current_request_id

PROBLEM_JSON = "application/problem+json"
log = structlog.get_logger("app.http")


class FieldError(BaseModel):
    field: str
    message: str
    code: str | None = None


class Problem(BaseModel):
    type: str = "about:blank"
    title: str
    status: int
    code: str
    detail: str | None = None
    instance: str | None = None
    request_id: str | None = None
    errors: list[FieldError] | None = None


class ProblemError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        title: str,
        detail: str | None = None,
        *,
        errors: Sequence[FieldError] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(detail or title)
        self.status = status
        self.code = code
        self.title = title
        self.detail = detail
        self.errors = list(errors) if errors else None
        self.headers = dict(headers or {})

    def to_problem(self, instance: str | None = None) -> Problem:
        return Problem(
            type=f"urn:bt:problem:{self.code}",
            title=self.title,
            status=self.status,
            code=self.code,
            detail=self.detail,
            instance=instance,
            request_id=current_request_id(),
            errors=self.errors,
        )


def problem_response(error: ProblemError, instance: str | None = None) -> JSONResponse:
    body = error.to_problem(instance).model_dump(exclude_none=True)
    return JSONResponse(
        body, status_code=error.status, media_type=PROBLEM_JSON, headers=error.headers
    )


def bad_request(code: str, detail: str) -> ProblemError:
    return ProblemError(400, code, "Bad request", detail)


def unauthorized(code: str = "auth.required", detail: str = "Sign in to continue.") -> ProblemError:
    return ProblemError(
        401, code, "Authentication required", detail, headers={"WWW-Authenticate": "Bearer"}
    )


def forbidden(
    code: str = "auth.forbidden", detail: str = "You do not have access."
) -> ProblemError:
    return ProblemError(403, code, "Forbidden", detail)


def not_found(what: str = "Resource") -> ProblemError:
    return ProblemError(404, "not_found", "Not found", f"{what} was not found.")


def conflict(code: str, detail: str) -> ProblemError:
    return ProblemError(409, code, "Conflict", detail)


def gone(code: str, detail: str) -> ProblemError:
    return ProblemError(410, code, "Gone", detail)


def precondition_failed(
    detail: str = "The resource changed; reload and try again.",
) -> ProblemError:
    return ProblemError(412, "precondition_failed", "Precondition failed", detail)


def precondition_required() -> ProblemError:
    return ProblemError(
        428,
        "precondition_required",
        "Precondition required",
        "Send If-Match with the version you read.",
    )


def unprocessable(
    code: str, detail: str, errors: Sequence[FieldError] | None = None
) -> ProblemError:
    return ProblemError(422, code, "Unprocessable request", detail, errors=errors)


def validation_failed(errors: Sequence[FieldError]) -> ProblemError:
    return ProblemError(
        422, "validation_failed", "Validation failed", "Some fields are invalid.", errors=errors
    )


def too_many_requests(retry_after_s: int, detail: str | None = None) -> ProblemError:
    return ProblemError(
        429,
        "rate_limited",
        "Too many requests",
        detail or f"Too many attempts. Try again in {max(retry_after_s // 60, 1)} minute(s).",
        headers={"Retry-After": str(retry_after_s)},
    )


def unavailable(code: str, detail: str) -> ProblemError:
    return ProblemError(503, code, "Service unavailable", detail)


def _location(loc: Sequence[Any]) -> str:
    parts = [str(part) for part in loc if part not in ("body", "query", "path", "header")]
    return ".".join(parts) or "request"


def install_problem_handlers(app: FastAPI) -> None:
    @app.exception_handler(ProblemError)
    async def _problem(request: Request, error: ProblemError) -> JSONResponse:
        return problem_response(error, request.url.path)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, error: RequestValidationError) -> JSONResponse:
        errors = [
            FieldError(
                field=_location(item.get("loc", ())),
                message=str(item.get("msg", "")),
                code=str(item.get("type", "")),
            )
            for item in error.errors()
        ]
        return problem_response(validation_failed(errors), request.url.path)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, error: StarletteHTTPException) -> JSONResponse:
        titles = {404: "Not found", 405: "Method not allowed", 413: "Payload too large"}
        problem = ProblemError(
            error.status_code,
            f"http.{error.status_code}",
            titles.get(error.status_code, "Request failed"),
            str(error.detail) if error.detail and error.status_code != 404 else None,
            headers=dict(error.headers or {}),
        )
        return problem_response(problem, request.url.path)

    @app.exception_handler(Exception)
    async def _unexpected(request: Request, error: Exception) -> JSONResponse:
        log.exception("unhandled_error", path=request.url.path)
        problem = ProblemError(
            500, "internal", "Internal error", "Something went wrong. Try again later."
        )
        return problem_response(problem, request.url.path)
