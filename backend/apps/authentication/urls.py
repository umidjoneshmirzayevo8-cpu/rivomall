"""URL routing for authentication and user management."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .admin_gate import (
    AdminGateLoginView,
    AdminGateSendCodeView,
    AdminGateVerifyCodeView,
)
from .courier_onboarding import (
    AdminCourierSendCodeView,
    AdminCourierVerifyCodeView,
)
from .password_reset import (
    PasswordResetConfirmView,
    PasswordResetSendCodeView,
)
from .telegram_register import (
    BotContactSyncView,
    RegisterCompleteView,
    RegisterSendCodeView,
    RegisterVerifyCodeView,
)
from .views import (
    AdminCourierViewSet,
    AdminCustomerViewSet,
    BotAuthSyncView,
    BotSessionView,
    ChangePasswordView,
    CourierLoginView,
    LoginView,
    LogoutView,
    MeProfileView,
    RefreshTokenView,
    RegisterView,
)

admin_router = DefaultRouter()
admin_router.register("customers", AdminCustomerViewSet, basename="admin-customers")
admin_router.register("couriers", AdminCourierViewSet, basename="admin-couriers")

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("register/send-code/", RegisterSendCodeView.as_view(), name="auth-register-send-code"),
    path("register/verify-code/", RegisterVerifyCodeView.as_view(), name="auth-register-verify-code"),
    path("register/complete/", RegisterCompleteView.as_view(), name="auth-register-complete"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("courier-login/", CourierLoginView.as_view(), name="auth-courier-login"),
    path("password-reset/send-code/", PasswordResetSendCodeView.as_view(), name="auth-password-reset-send-code"),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view(), name="auth-password-reset-confirm"),
    path("refresh/", RefreshTokenView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeProfileView.as_view(), name="auth-me"),
    path("change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("bot-sync/", BotAuthSyncView.as_view(), name="auth-bot-sync"),
    path("bot-session/", BotSessionView.as_view(), name="auth-bot-session"),
    path("bot-contact/", BotContactSyncView.as_view(), name="auth-bot-contact"),
    path("admin-gate/send-code/", AdminGateSendCodeView.as_view(), name="auth-admin-gate-send"),
    path("admin-gate/verify-code/", AdminGateVerifyCodeView.as_view(), name="auth-admin-gate-verify"),
    path("admin-gate/login/", AdminGateLoginView.as_view(), name="auth-admin-gate-login"),
    path("admin/couriers/send-code/", AdminCourierSendCodeView.as_view(), name="admin-couriers-send-code"),
    path("admin/couriers/verify-code/", AdminCourierVerifyCodeView.as_view(), name="admin-couriers-verify-code"),
    path("admin/", include(admin_router.urls)),
]
