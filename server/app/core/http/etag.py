from __future__ import annotations

from fastapi import Request, Response

from app.core.http.problems import precondition_failed, precondition_required


def etag(version: int) -> str:
    return f'"{version}"'


def set_etag(response: Response, version: int) -> None:
    response.headers["ETag"] = etag(version)


def expected_version(request: Request, *, required: bool = True) -> int | None:
    """The version a client read, from `If-Match: "<version>"`. Updates without it get 428."""
    header = request.headers.get("if-match")
    if header is None:
        if required:
            raise precondition_required()
        return None
    value = header.strip().removeprefix("W/").strip('"')
    if not value.isdigit():
        raise precondition_failed("If-Match must be the ETag you received.")
    return int(value)
