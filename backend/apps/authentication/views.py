"""API views for authentication, user profiles, bot sync, and admin user management."""
from django.db import transaction
from django.db.models.deletion import ProtectedError
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import CourierProfile, CustomerProfile, CustomUser, UserRole
from .permissions import IsAdminOrOperator, IsAdminRole, IsBotService
from .serializers import (
    AdminCourierCreateSerializer,
    AdminCourierUpdateSerializer,
    AdminOperatorCreateSerializer,
    AdminOperatorUpdateSerializer,
    AdminTargetologCreateSerializer,
    AdminTargetologUpdateSerializer,
    BotAuthSyncSerializer,
    ChangePasswordSerializer,
    CustomerRegisterSerializer,
    CustomTokenObtainPairSerializer,
    LogoutSerializer,
    ProfileUpdateSerializer,
    UserSerializer,
    issue_jwt_tokens_for_user,
)


class RegisterView(APIView):
    """Register a new customer account and issue JWT tokens."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Customer registration",
        request=CustomerRegisterSerializer,
        responses={201: UserSerializer},
    )
    def post(self, request):
        serializer = CustomerRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                **tokens,
            },
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["Authentication"], summary="Customer-only login with phone/login & password")
class LoginView(TokenObtainPairView):
    """JWT login endpoint strictly for CUSTOMER accounts on the public storefront."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(
            data=request.data,
            context={"request": request, "preferred_role": UserRole.CUSTOMER},
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.user

        if user.role != UserRole.CUSTOMER:
            return Response(
                {
                    "detail": (
                        "Bu sahifa faqat mijozlar kirishi uchun. "
                        "Kuryer, operator yoki administratorlar o‘z maxsus boshqaruv paneli orqali kirishi kerak."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(serializer.validated_data, status=status.HTTP_200_OK)


@extend_schema(tags=["Authentication"], summary="Refresh JWT access token")
class RefreshTokenView(TokenRefreshView):
    """Refresh JWT access token using a valid refresh token."""

    permission_classes = (AllowAny,)


class LogoutView(APIView):
    """Blacklist refresh token on logout."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Authentication"],
        summary="Logout (blacklist refresh token)",
        request=LogoutSerializer,
        responses={204: OpenApiResponse(description="Successfully logged out")},
    )
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeProfileView(APIView):
    """Retrieve or update the authenticated user's profile."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Profile"],
        summary="Get current authenticated user profile",
        responses={200: UserSerializer},
    )
    def get(self, request):
        return Response(
            UserSerializer(request.user, context={"request": request}).data
        )

    @extend_schema(
        tags=["Profile"],
        summary="Update current authenticated user profile",
        request=ProfileUpdateSerializer,
        responses={200: UserSerializer},
    )
    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            instance=request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user, context={"request": request}).data)


class ChangePasswordView(APIView):
    """Change password for the currently authenticated user."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Profile"],
        summary="Change current user password",
        request=ChangePasswordSerializer,
        responses={200: OpenApiResponse(description="Password updated")},
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {"detail": "Parol muvaffaqiyatli yangilandi."},
            status=status.HTTP_200_OK,
        )


class BotAuthSyncView(APIView):
    """Internal endpoint for Aiogram Telegram Bot to link/register customers."""

    authentication_classes = ()
    permission_classes = (IsBotService,)

    @extend_schema(
        tags=["Telegram Bot Integration"],
        summary="Sync or register a Telegram user by phone & telegram_id",
        request=BotAuthSyncSerializer,
        responses={200: UserSerializer},
    )
    def post(self, request):
        serializer = BotAuthSyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, created = serializer.sync_user()
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "created": created,
                "user": UserSerializer(user, context={"request": request}).data,
                **tokens,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class BotSessionView(APIView):
    """Issue fresh JWT tokens for an already-registered Telegram user by telegram_id."""

    authentication_classes = ()
    permission_classes = (IsBotService,)

    @extend_schema(
        tags=["Telegram Bot Integration"],
        summary="Fetch JWT session for a registered Telegram user",
        request=OpenApiTypes.OBJECT,
        responses={200: UserSerializer},
    )
    def post(self, request):
        telegram_id = request.data.get("telegram_id")
        if not telegram_id:
            return Response(
                {"detail": "telegram_id talab qilinadi."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = (
            CustomUser.objects.filter(
                telegram_id=telegram_id, role=UserRole.CUSTOMER, is_active=True
            ).first()
            or CustomUser.objects.filter(
                telegram_id=telegram_id, is_active=True
            ).first()
        )
        if not user:
            return Response(
                {"detail": "Foydalanuvchi topilmadi."},
                status=status.HTTP_404_NOT_FOUND,
            )
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                **tokens,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema(tags=["Admin - Customers"])
class AdminCustomerViewSet(viewsets.ReadOnlyModelViewSet):
    """Admin and Operator read-only endpoints for viewing customer accounts."""

    permission_classes = (IsAdminOrOperator,)
    serializer_class = UserSerializer
    filterset_fields = ("is_active",)
    search_fields = ("full_name", "phone_number", "email", "telegram_username")
    ordering_fields = ("date_joined", "full_name")

    def get_queryset(self):
        return (
            CustomUser.objects.filter(role=UserRole.CUSTOMER)
            .select_related("customer_profile")
            .order_by("-date_joined")
        )


class _BaseAdminStaffViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Shared admin endpoints for creating, editing, toggling, and deleting staff accounts."""

    permission_classes = (IsAdminRole,)
    create_serializer_class = None
    update_serializer_class = None

    def get_serializer_class(self):
        if self.action == "create":
            return self.create_serializer_class
        if self.action in ("update", "partial_update"):
            return self.update_serializer_class
        return UserSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        staff_user = serializer.save()
        return Response(
            UserSerializer(staff_user, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(
            instance, data=request.data, partial=partial
        )
        serializer.is_valid(raise_exception=True)
        staff_user = serializer.save()
        return Response(UserSerializer(staff_user, context={"request": request}).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            with transaction.atomic():
                instance.delete()
        except ProtectedError:
            with transaction.atomic():
                CourierProfile.objects.filter(user=instance).delete()
                CustomerProfile.objects.get_or_create(user=instance)
                instance.role = UserRole.CUSTOMER
                instance.assigned_region = ""
                instance.is_staff = False
                instance.is_superuser = False
                instance.save(
                    update_fields=[
                        "role",
                        "assigned_region",
                        "is_staff",
                        "is_superuser",
                        "updated_at",
                    ]
                )
            return Response(
                {
                    "detail": (
                        f"{instance.full_name} ning buyurtmalar tarixi mavjud bo‘lgani uchun "
                        "xodim roli olib tashlanib, oddiy mijoz (CUSTOMER) hisobiga qaytarildi."
                    ),
                    "demoted_to_customer": True,
                },
                status=status.HTTP_200_OK,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Activate or deactivate a staff account",
        request=None,
        responses={200: UserSerializer},
    )
    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        staff_user = self.get_object()
        staff_user.is_active = not staff_user.is_active
        staff_user.save(update_fields=["is_active", "updated_at"])
        return Response(UserSerializer(staff_user, context={"request": request}).data)


@extend_schema(tags=["Admin - Couriers"])
class AdminCourierViewSet(_BaseAdminStaffViewSet):
    """Admin endpoints for managing couriers (Operators may read active courier lists)."""

    create_serializer_class = AdminCourierCreateSerializer
    update_serializer_class = AdminCourierUpdateSerializer
    filterset_fields = ("is_active", "assigned_region", "courier_profile__is_available")
    search_fields = (
        "username",
        "full_name",
        "phone_number",
        "telegram_username",
        "assigned_region",
        "courier_profile__vehicle_number",
    )
    ordering_fields = ("date_joined", "full_name")

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAdminOrOperator()]
        return [IsAdminRole()]

    def get_queryset(self):
        qs = (
            CustomUser.objects.filter(role=UserRole.COURIER)
            .select_related("courier_profile")
            .order_by("-date_joined")
        )
        user = self.request.user
        if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
            region = (user.assigned_region or "").strip()
            if region:
                return qs.filter(assigned_region=region)
            return qs.none()
        return qs


@extend_schema(tags=["Admin - Operators"])
class AdminOperatorViewSet(_BaseAdminStaffViewSet):
    """Admin-only endpoints for creating, editing, toggling, and deleting operators."""

    permission_classes = (IsAdminRole,)
    create_serializer_class = AdminOperatorCreateSerializer
    update_serializer_class = AdminOperatorUpdateSerializer
    filterset_fields = ("is_active", "assigned_region")
    search_fields = (
        "username",
        "full_name",
        "phone_number",
        "telegram_username",
        "assigned_region",
    )
    ordering_fields = ("date_joined", "full_name")

    def get_queryset(self):
        return CustomUser.objects.filter(role=UserRole.OPERATOR).order_by("-date_joined")


@extend_schema(tags=["Authentication"], summary="Targetolog-only login with username/phone & password")
class TargetologLoginView(TokenObtainPairView):
    """JWT login endpoint strictly for TARGETOLOG accounts at /targetmanagement/."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(
            data=request.data,
            context={"request": request, "preferred_role": UserRole.TARGETOLOG},
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.user

        if user.role != UserRole.TARGETOLOG:
            return Response(
                {
                    "detail": (
                        "Ushbu sahifa faqat targetologlar kirishi uchun. "
                        "Login va parolingizni tekshiring."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


@extend_schema(tags=["Admin - Targetologs"])
class AdminTargetologViewSet(_BaseAdminStaffViewSet):
    """Admin-only endpoints for creating, editing, toggling, and deleting targetologs."""

    permission_classes = (IsAdminRole,)
    create_serializer_class = AdminTargetologCreateSerializer
    update_serializer_class = AdminTargetologUpdateSerializer
    filterset_fields = ("is_active",)
    search_fields = ("username", "full_name", "phone_number", "assigned_campaigns")
    ordering_fields = ("date_joined", "full_name")

    def get_queryset(self):
        return CustomUser.objects.filter(role=UserRole.TARGETOLOG).order_by("-date_joined")
