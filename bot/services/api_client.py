"""Async HTTP client communicating with the unified RivoMall Django REST API."""
from typing import Any

import httpx


class APIError(Exception):
    """Raised when the Django API returns an error payload."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class RivoMallAPIClient:
    """Async REST client shared across all Aiogram bot handlers."""

    def __init__(self, base_url: str, bot_secret: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.bot_secret = bot_secret
        self._client = httpx.AsyncClient(base_url=self.base_url, timeout=15.0)
        self._sessions: dict[int, dict[str, Any]] = {}
        self._recorded_contacts: set[tuple[int, str]] = set()

    async def close(self) -> None:
        await self._client.aclose()

    def _extract_error(self, resp: httpx.Response) -> str:
        try:
            data = resp.json()
        except ValueError:
            return f"Server xatoligi ({resp.status_code})"
        if isinstance(data, dict):
            if "error" in data and isinstance(data["error"], dict):
                return str(data["error"].get("message", "Xatolik yuz berdi"))
            if "detail" in data:
                return str(data["detail"])
        return f"Xatolik ({resp.status_code})"

    async def _request(
        self,
        method: str,
        path: str,
        *,
        token: str | None = None,
        use_bot_secret: bool = False,
        json_data: dict | None = None,
        params: dict | None = None,
    ) -> Any:
        headers: dict[str, str] = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if use_bot_secret:
            headers["X-Bot-Secret"] = self.bot_secret

        resp = await self._client.request(
            method,
            path,
            headers=headers,
            json=json_data,
            params=params,
        )
        if resp.status_code >= 400:
            raise APIError(resp.status_code, self._extract_error(resp))
        if resp.status_code == 204 or not resp.content:
            return {}
        return resp.json()

    async def get_session(self, telegram_id: int) -> dict[str, Any] | None:
        cached = self._sessions.get(telegram_id)
        if cached and cached.get("access"):
            return cached
        try:
            data = await self._request(
                "POST",
                "/auth/bot-session/",
                use_bot_secret=True,
                json_data={"telegram_id": telegram_id},
            )
            self._sessions[telegram_id] = data
            return data
        except APIError as err:
            if err.status_code == 404:
                return None
            raise

    async def refresh_session(self, telegram_id: int) -> dict[str, Any] | None:
        self._sessions.pop(telegram_id, None)
        return await self.get_session(telegram_id)

    async def record_contact(
        self, telegram_id: int, telegram_username: str, full_name: str = ""
    ) -> None:
        clean_username = (telegram_username or "").lstrip("@").strip()
        cache_key = (telegram_id, clean_username)
        if cache_key in self._recorded_contacts:
            return
        try:
            await self._request(
                "POST",
                "/auth/bot-contact/",
                use_bot_secret=True,
                json_data={
                    "telegram_id": telegram_id,
                    "telegram_username": clean_username,
                    "full_name": full_name,
                },
            )
            self._recorded_contacts.add(cache_key)
        except APIError:
            pass

    async def sync_user(
        self,
        *,
        phone_number: str,
        full_name: str,
        telegram_id: int,
        telegram_username: str = "",
        default_address: str = "",
    ) -> dict[str, Any]:
        data = await self._request(
            "POST",
            "/auth/bot-sync/",
            use_bot_secret=True,
            json_data={
                "phone_number": phone_number,
                "full_name": full_name,
                "telegram_id": telegram_id,
                "telegram_username": telegram_username,
                "default_address": default_address,
            },
        )
        self._sessions[telegram_id] = data
        return data

    async def authed_request(
        self,
        telegram_id: int,
        method: str,
        path: str,
        *,
        json_data: dict | None = None,
        params: dict | None = None,
    ) -> Any:
        session = await self.get_session(telegram_id)
        if not session:
            raise APIError(401, "Avval /start buyrug‘i orqali ro‘yxatdan o‘ting.")
        try:
            return await self._request(
                method,
                path,
                token=session["access"],
                json_data=json_data,
                params=params,
            )
        except APIError as err:
            if err.status_code == 401:
                refreshed = await self.refresh_session(telegram_id)
                if not refreshed:
                    raise
                return await self._request(
                    method,
                    path,
                    token=refreshed["access"],
                    json_data=json_data,
                    params=params,
                )
            raise

    async def get_public_settings(self) -> dict[str, Any]:
        return await self._request("GET", "/settings/public/")

    async def get_categories(self) -> list[dict[str, Any]]:
        return await self._request("GET", "/catalog/categories/")

    async def get_products(
        self,
        *,
        category: str | None = None,
        search: str | None = None,
        page: int = 1,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"page": page, "page_size": 6, "in_stock": "true"}
        if category:
            params["category"] = category
        if search:
            params["search"] = search
        return await self._request("GET", "/catalog/products/", params=params)

    async def get_product_detail(self, slug: str) -> dict[str, Any]:
        return await self._request("GET", f"/catalog/products/{slug}/")

    async def get_cart(self, telegram_id: int) -> dict[str, Any]:
        return await self.authed_request(telegram_id, "GET", "/orders/cart/")

    async def add_to_cart(
        self, telegram_id: int, product_id: str, quantity: int = 1
    ) -> dict[str, Any]:
        return await self.authed_request(
            telegram_id,
            "POST",
            "/orders/cart/add/",
            json_data={"product_id": product_id, "quantity": quantity},
        )

    async def update_cart_item(
        self, telegram_id: int, product_id: str, quantity: int
    ) -> dict[str, Any]:
        return await self.authed_request(
            telegram_id,
            "PATCH",
            "/orders/cart/update/",
            json_data={"product_id": product_id, "quantity": quantity},
        )

    async def clear_cart(self, telegram_id: int) -> dict[str, Any]:
        return await self.authed_request(telegram_id, "DELETE", "/orders/cart/clear/")

    async def checkout(self, telegram_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.authed_request(
            telegram_id, "POST", "/orders/checkout/", json_data=payload
        )

    async def get_my_orders(self, telegram_id: int) -> dict[str, Any]:
        return await self.authed_request(telegram_id, "GET", "/orders/my/")

    async def get_order_detail(self, telegram_id: int, order_id: str) -> dict[str, Any]:
        return await self.authed_request(telegram_id, "GET", f"/orders/my/{order_id}/")
