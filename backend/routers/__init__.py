"""FastAPI routers package for TableMuse."""

from .arrangements import router as arrangements_router
from .events import router as events_router
from .guests import router as guests_router
from .seating import router as seating_router
from .tables import router as tables_router

__all__ = [
    "arrangements_router",
    "events_router",
    "guests_router",
    "seating_router",
    "tables_router",
]
