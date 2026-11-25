from __future__ import annotations

import hmac

from fastapi import APIRouter, Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)

from app.core.http.access import PUBLIC
from app.core.http.problems import unauthorized


class Metrics:
    """Per-app Prometheus registry. Labels use route templates, never raw paths or user data."""

    def __init__(self) -> None:
        self.registry = CollectorRegistry()
        self.requests = Counter(
            "bt_http_requests_total",
            "HTTP requests",
            ["method", "route", "status"],
            registry=self.registry,
        )
        self.latency = Histogram(
            "bt_http_request_duration_seconds",
            "HTTP request latency",
            ["method", "route"],
            registry=self.registry,
            buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30),
        )
        self.outbox_pending = Gauge(
            "bt_outbox_pending", "Undelivered domain events", registry=self.registry
        )
        self.active_modules = Gauge(
            "bt_active_modules", "Modules currently enabled", registry=self.registry
        )
        self.sse_clients = Gauge(
            "bt_sse_clients", "Open event-stream connections", registry=self.registry
        )
        self.ai_requests = Counter(
            "bt_ai_requests_total",
            "AI task executions",
            ["task", "provider", "outcome"],
            registry=self.registry,
        )

    def observe_http(self, method: str, route: str, status: int, seconds: float) -> None:
        self.requests.labels(method, route, str(status)).inc()
        self.latency.labels(method, route).observe(seconds)


def metrics_router(metrics: Metrics, token: str | None) -> APIRouter:
    router = APIRouter(tags=["meta"], include_in_schema=False)

    @router.get("/metrics", openapi_extra=PUBLIC)
    async def scrape(request: Request) -> Response:
        if token is not None:
            header = request.headers.get("authorization", "")
            if not hmac.compare_digest(header, f"Bearer {token}"):
                raise unauthorized("metrics.token_required", "A metrics token is required.")
        return Response(generate_latest(metrics.registry), media_type=CONTENT_TYPE_LATEST)

    return router
