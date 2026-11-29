"""Aiogram 3 router handlers."""
from aiogram import Router

from .admin_orders import router as admin_orders_router
from .cart import router as cart_router
from .catalog import router as catalog_router
from .order import router as order_router
from .start import router as start_router
from .status import router as status_router


def get_root_router() -> Router:
    root = Router()
    root.include_router(admin_orders_router)
    root.include_router(start_router)
    root.include_router(catalog_router)
    root.include_router(cart_router)
    root.include_router(order_router)
    root.include_router(status_router)
    return root
