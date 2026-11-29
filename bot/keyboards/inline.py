"""Inline keyboards for categories, products, cart, checkout, and orders."""
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup


def categories_kb(categories: list[dict]) -> InlineKeyboardMarkup:
    buttons: list[list[InlineKeyboardButton]] = []
    row: list[InlineKeyboardButton] = []
    for cat in categories:
        count = cat.get("products_count", 0)
        label = f"{cat['name']} ({count})" if count else cat["name"]
        row.append(
            InlineKeyboardButton(
                text=label, callback_data=f"cat:{cat['slug']}"
            )
        )
        if len(row) == 2:
            buttons.append(row)
            row = []
    if row:
        buttons.append(row)

    buttons.append(
        [InlineKeyboardButton(text="🔎 Mahsulot qidirish", callback_data="catalog:search")]
    )
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def products_kb(
    products: list[dict],
    category_slug: str,
    page: int,
    has_next: bool,
    has_prev: bool,
) -> InlineKeyboardMarkup:
    buttons: list[list[InlineKeyboardButton]] = []
    for prod in products:
        price = float(prod.get("effective_price") or prod.get("price") or 0)
        buttons.append(
            [
                InlineKeyboardButton(
                    text=f"{prod['name']} — {price:,.0f} so‘m",
                    callback_data=f"prod:{prod['slug']}",
                )
            ]
        )

    nav_row: list[InlineKeyboardButton] = []
    if has_prev:
        nav_row.append(
            InlineKeyboardButton(
                text="⬅️ Oldingi",
                callback_data=f"catpage:{category_slug}:{page - 1}",
            )
        )
    if has_next:
        nav_row.append(
            InlineKeyboardButton(
                text="Keyingi ➡️",
                callback_data=f"catpage:{category_slug}:{page + 1}",
            )
        )
    if nav_row:
        buttons.append(nav_row)

    buttons.append(
        [InlineKeyboardButton(text="⬅️ Kategoriyalar", callback_data="catalog:root")]
    )
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def product_detail_kb(product_id: str, category_slug: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="➕ Savatga qo‘shish",
                    callback_data=f"cart_add:{product_id}",
                )
            ],
            [
                InlineKeyboardButton(text="🛒 Savatga o‘tish", callback_data="cart:open"),
                InlineKeyboardButton(
                    text="⬅️ Orqaga",
                    callback_data=f"cat:{category_slug}" if category_slug else "catalog:root",
                ),
            ],
        ]
    )


def cart_kb(cart_data: dict) -> InlineKeyboardMarkup:
    buttons: list[list[InlineKeyboardButton]] = []
    for item in cart_data.get("items", []):
        prod = item["product"]
        pid = prod["id"]
        qty = item["quantity"]
        buttons.append(
            [
                InlineKeyboardButton(text="➖", callback_data=f"cart_dec:{pid}:{qty}"),
                InlineKeyboardButton(
                    text=f"{prod['name'][:22]} ({qty})", callback_data="noop"
                ),
                InlineKeyboardButton(text="➕", callback_data=f"cart_inc:{pid}:{qty}"),
            ]
        )

    if cart_data.get("items"):
        buttons.append(
            [
                InlineKeyboardButton(
                    text="🗑 Tozalash", callback_data="cart:clear"
                ),
                InlineKeyboardButton(
                    text="✅ Buyurtma berish", callback_data="checkout:start"
                ),
            ]
        )
    else:
        buttons.append(
            [InlineKeyboardButton(text="🛍 Katalogga o‘tish", callback_data="catalog:root")]
        )
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def payment_method_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="💵 Naqd pul", callback_data="pay:CASH"),
                InlineKeyboardButton(text="💳 Karta orqali", callback_data="pay:CARD"),
            ],
            [InlineKeyboardButton(text="❌ Bekor qilish", callback_data="checkout:cancel")],
        ]
    )


def confirm_order_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="✅ Tasdiqlash va yuborish", callback_data="checkout:confirm"
                )
            ],
            [
                InlineKeyboardButton(
                    text="❌ Bekor qilish", callback_data="checkout:cancel"
                )
            ],
        ]
    )


def orders_list_kb(orders: list[dict]) -> InlineKeyboardMarkup:
    buttons: list[list[InlineKeyboardButton]] = []
    for order in orders[:10]:
        total = float(order.get("final_amount") or 0)
        buttons.append(
            [
                InlineKeyboardButton(
                    text=f"#{order['order_number']} • {total:,.0f} so‘m ({order['status']})",
                    callback_data=f"order_detail:{order['id']}",
                )
            ]
        )
    return InlineKeyboardMarkup(inline_keyboard=buttons)
