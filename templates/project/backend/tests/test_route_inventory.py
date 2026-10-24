"""Guards from guardrail-fastapi: every route declares an auth dependency and a response model."""

from fastapi import FastAPI
from fastapi.routing import APIRoute

from app.core.security import AUTH_DEPENDENCY_MARKER


def _api_routes(app: FastAPI) -> list[APIRoute]:
    return [route for route in app.routes if isinstance(route, APIRoute)]


def test_app_has_routes(app: FastAPI) -> None:
    assert _api_routes(app), "no routers were mounted from app.routers"


def test_every_route_declares_an_auth_dependency(app: FastAPI) -> None:
    missing = [
        route.path
        for route in _api_routes(app)
        if not any(getattr(dep.call, AUTH_DEPENDENCY_MARKER, False) for dep in route.dependant.dependencies)
    ]

    assert missing == [], f"routes without public/role dependency: {missing}"


def test_business_routes_live_under_api_prefix(app: FastAPI) -> None:
    probes = {"/healthz", "/readyz"}
    outside = [route.path for route in _api_routes(app) if route.path not in probes and not route.path.startswith("/api/")]

    assert outside == [], f"routes outside /api: {outside}"


def test_every_route_declares_a_response_model(app: FastAPI) -> None:
    missing = [route.path for route in _api_routes(app) if route.response_model is None]

    assert missing == [], f"routes without response_model: {missing}"
