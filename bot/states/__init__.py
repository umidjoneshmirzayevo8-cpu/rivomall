"""FSM states for Telegram Bot workflows."""
from aiogram.fsm.state import State, StatesGroup


class RegistrationStates(StatesGroup):
    waiting_for_phone = State()
    waiting_for_full_name = State()
    waiting_for_address = State()


class CatalogStates(StatesGroup):
    waiting_for_search = State()


class CheckoutStates(StatesGroup):
    waiting_for_name = State()
    waiting_for_phone = State()
    waiting_for_address = State()
    waiting_for_notes = State()
    waiting_for_payment_method = State()
    waiting_for_confirm = State()
