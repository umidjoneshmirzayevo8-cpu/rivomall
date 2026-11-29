"""Catalog browsing, category selection, product details, and search handlers."""
from aiogram import F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.types import BufferedInputFile, CallbackQuery, Message
import httpx

from keyboards.default import BTN_CATALOG, cancel_kb, main_menu_kb
from keyboards.inline import categories_kb, product_detail_kb, products_kb
from services.api_client import APIError, RivoMallAPIClient
from states import CatalogStates

router = Router()


@router.message(F.text == BTN_CATALOG)
@router.message(Command("catalog"))
async def show_categories(message: Message, api: RivoMallAPIClient) -> None:
    try:
        categories = await api.get_categories()
    except APIError as err:
        await message.answer(f"⚠️ Katalog yuklanmadi: {err.message}")
        return

    if not categories:
        await message.answer("Hozircha kategoriyalar mavjud emas.")
        return

    await message.answer(
        "🛍 <b>Kategoriyani tanlang:</b>",
        reply_markup=categories_kb(categories),
        parse_mode="HTML",
    )


@router.callback_query(F.data == "catalog:root")
async def cb_catalog_root(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    categories = await api.get_categories()
    if callback.message:
        await callback.message.answer(
            "🛍 <b>Kategoriyani tanlang:</b>",
            reply_markup=categories_kb(categories),
            parse_mode="HTML",
        )
    await callback.answer()


@router.callback_query(F.data == "catalog:search")
async def cb_catalog_search(callback: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(CatalogStates.waiting_for_search)
    if callback.message:
        await callback.message.answer(
            "🔎 Qidirmoqchi bo‘lgan mahsulot nomini yozing:",
            reply_markup=cancel_kb(),
        )
    await callback.answer()


@router.message(CatalogStates.waiting_for_search)
async def process_search_query(
    message: Message, state: FSMContext, api: RivoMallAPIClient, web_url: str
) -> None:
    query = (message.text or "").strip()
    await state.clear()
    try:
        res = await api.get_products(search=query, page=1)
    except APIError as err:
        await message.answer(f"⚠️ Qidiruvda xatolik: {err.message}", reply_markup=main_menu_kb(web_url))
        return

    results = res.get("results", [])
    if not results:
        await message.answer(
            f"'{query}' bo‘yicha mahsulot topilmadi.",
            reply_markup=main_menu_kb(web_url),
        )
        return

    await message.answer(
        f"🔎 <b>'{query}' bo‘yicha natijalar:</b>",
        reply_markup=products_kb(
            results,
            category_slug="",
            page=1,
            has_next=bool(res.get("next")),
            has_prev=bool(res.get("previous")),
        ),
        parse_mode="HTML",
    )


async def _send_category_products(
    callback: CallbackQuery, api: RivoMallAPIClient, category_slug: str, page: int
) -> None:
    try:
        res = await api.get_products(category=category_slug or None, page=page)
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    results = res.get("results", [])
    if not results:
        if callback.message:
            await callback.message.answer("Ushbu kategoriyada hozircha mahsulot yo‘q.")
        await callback.answer()
        return

    kb = products_kb(
        results,
        category_slug=category_slug,
        page=page,
        has_next=bool(res.get("next")),
        has_prev=bool(res.get("previous")),
    )
    if callback.message:
        await callback.message.answer(
            f"📦 <b>Mahsulotlar (Sahifa {page}):</b>",
            reply_markup=kb,
            parse_mode="HTML",
        )
    await callback.answer()


@router.callback_query(F.data.startswith("cat:"))
async def cb_category_products(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    slug = callback.data.split(":", 1)[1]
    await _send_category_products(callback, api, slug, page=1)


@router.callback_query(F.data.startswith("catpage:"))
async def cb_category_page(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    _, slug, page_str = callback.data.split(":", 2)
    await _send_category_products(callback, api, slug, page=int(page_str))


@router.callback_query(F.data.startswith("prod:"))
async def cb_product_detail(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    slug = callback.data.split(":", 1)[1]
    try:
        product = await api.get_product_detail(slug)
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    price = float(product.get("price") or 0)
    eff_price = float(product.get("effective_price") or price)
    discount_line = (
        f"💸 Chegirma narx: <b>{eff_price:,.0f} so‘m</b> (<s>{price:,.0f} so‘m</s>)\n"
        if product.get("discount_price")
        else f"💰 Narxi: <b>{eff_price:,.0f} so‘m</b>\n"
    )
    caption = (
        f"<b>{product['name']}</b>\n"
        f"🏷 Brend: {product.get('brand_name') or 'RivoMall'}\n"
        f"{discount_line}"
        f"📦 Omborda: {product.get('stock_quantity', 0)} dona\n\n"
        f"{product.get('short_description') or product.get('description', '')[:300]}"
    )

    kb = product_detail_kb(product["id"], product.get("category_slug", ""))
    image_url = product.get("primary_image")

    if callback.message and image_url:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                img_resp = await client.get(image_url)
                if img_resp.status_code == 200:
                    photo = BufferedInputFile(img_resp.content, filename="product.jpg")
                    await callback.message.answer_photo(
                        photo=photo,
                        caption=caption,
                        reply_markup=kb,
                        parse_mode="HTML",
                    )
                    await callback.answer()
                    return
        except Exception:
            pass

    if callback.message:
        await callback.message.answer(caption, reply_markup=kb, parse_mode="HTML")
    await callback.answer()
