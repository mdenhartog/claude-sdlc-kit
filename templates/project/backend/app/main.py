"""FastAPI application factory."""

import importlib
import pkgutil

from fastapi import FastAPI

from app import routers
from app.config import Settings, get_settings


API_PREFIX = "/api"


def _include_routers(app: FastAPI) -> None:
    """Mount every module in ``app.routers``; business routes live under ``/api``.

    A router module may set ``ROUTER_PREFIX`` to override the prefix (the health probes use ``""``).
    """
    for module_info in pkgutil.iter_modules(routers.__path__):
        module = importlib.import_module(f"{routers.__name__}.{module_info.name}")
        app.include_router(module.router, prefix=getattr(module, "ROUTER_PREFIX", API_PREFIX))


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the FastAPI application.

    Args:
        settings: Settings to use; defaults to the environment-based settings.

    Returns:
        The configured application.
    """
    settings = settings or get_settings()
    app = FastAPI(
        title=settings.app_name,
        docs_url="/docs" if settings.docs_enabled else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.docs_enabled else None,
    )
    _include_routers(app)
    return app
