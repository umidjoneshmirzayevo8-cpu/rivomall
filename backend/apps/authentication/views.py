"""API views for authentication, user profiles, bot sync, and admin user management."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import CustomUser, UserRole
from .permissions import IsAdminRole, IsBotService
from .serializers import (
    AdminCourierCreateSerializer,
    AdminCourierUpdateSerializer,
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


@extend_schema(tags=["Authentication"], summary="Login with phone number & password")
class LoginView(TokenObtainPairView):
    """JWT login endpoint supporting normalized phone numbers."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"
    serializer_class = CustomTokenObtainPairSerializer


class CourierLoginSerializer(serializers.Serializer):
    """Credentials payload for dedicated courier panel login."""

    login = serializers.CharField(help_text="Telefon raqami yoki login (username)")
    password = serializers.CharField(write_only=True)


class CourierLoginView(APIView):
    """Authenticate strictly COURIER accounts for /delivermanagement."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Courier-only login endpoint",
        request=CourierLoginSerializer,
        responses={200: OpenApiResponse(description="JWT tokens and courier user")},
    )
    def post(self, request):
        serializer = CourierLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_serializer = CustomTokenObtainPairSerializer(
            data={
                "phone_number": serializer.validated_data["login"],
                "password": serializer.validated_data["password"],
            },
            context={"request": request},
        )
        token_serializer.is_valid(raise_exception=True)
        user = token_serializer.user

        if user.role != UserRole.COURIER:
            return Response(
                {
                    "detail": (
                        "Ushbu hisob kuryer sifatida ro‘yxatdan o‘tmagan. "
                        "Faqat kuryer login va paroli qabul qilinadi."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(token_serializer.validated_data, status=status.HTTP_200_OK)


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
        user = CustomUser.objects.filter(
            telegram_id=telegram_id, is_active=True
        ).first()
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
    """Admin read-only endpoints for viewing customer accounts."""

    permission_classes = (IsAdminRole,)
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


@extend_schema(tags=["Admin - Couriers"])
class AdminCourierViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Admin endpoints for creating, editing, toggling, and deleting couriers."""

    permission_classes = (IsAdminRole,)
    filterset_fields = ("is_active", "courier_profile__is_available")
    search_fields = (
        "username",
        "full_name",
        "phone_number",
        "telegram_username",
        "courier_profile__vehicle_number",
    )
    ordering_fields = ("date_joined", "full_name")

    def get_queryset(self):
        return (
            CustomUser.objects.filter(role=UserRole.COURIER)
            .select_related("courier_profile")
            .order_by("-date_joined")
        )

    def get_serializer_class(self):
        if self.action == "create":
            return AdminCourierCreateSerializer
        if self.action in ("update", "partial_update"):
            return AdminCourierUpdateSerializer
        return UserSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        courier = serializer.save()
        return Response(
            UserSerializer(courier, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(
            instance, data=request.data, partial=partial
        )
        serializer.is_valid(raise_exception=True)
        courier = serializer.save()
        return Response(UserSerializer(courier, context={"request": request}).data)

    @extend_schema(
        summary="Activate or deactivate a courier",
        request=None,
        responses={200: UserSerializer},
    )
    @action(detail=True, methods=["post"], url_path="toggle-active")
    def toggle_active(self, request, pk=None):
        courier = self.get_object()
        courier.is_active = not courier.is_active
        courier.save(update_fields=["is_active", "updated_at"])
        return Response(UserSerializer(courier, context={"request": request}).data)
