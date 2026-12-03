import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import generics
from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    ProfileSerializer,
    LogoutSerializer,
    ChangePasswordSerializer,
    EmailConfirmationSerializer,
    ResendConfirmationSerializer,
)
from rest_framework.exceptions import APIException
from rest_framework.permissions import AllowAny, IsAuthenticated
from .models import CustomUser, EmailConfirmation
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.response import Response
from .helpers import send_confirmation_mail
from rest_framework import status
from django.contrib.auth.password_validation import validate_password

logger = logging.getLogger(__name__)


class RegistrationEmailError(APIException):
    status_code = 503
    default_detail = "Не удалось отправить код. Проверь настройки почты сервера и попробуй ещё раз."
    default_code = "email_delivery_unavailable"


class RegisterView(generics.CreateAPIView):
    queryset = CustomUser.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def perform_create(self, serializer):
        code = f"{secrets.randbelow(1_000_000):06d}"
        with transaction.atomic():
            user = serializer.save()
            confirmation = EmailConfirmation.objects.create(
                user=user,
                code=code,
                expires_at=timezone.now() + timedelta(minutes=15),
            )
            try:
                send_confirmation_mail(user, code, request=self.request)
            except Exception as error:
                logger.exception("Registration confirmation email could not be sent.")
                raise RegistrationEmailError() from error
            self.confirmation = confirmation

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        if (
            settings.DEBUG
            and settings.EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend"
        ):
            response.data["confirmation_code"] = self.confirmation.code
        return response


class LoginView(generics.CreateAPIView):
    serializer_class = LoginSerializer
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception = True)

        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)
        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": user.username
        }, status = 200)


class LogoutView(generics.CreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = LogoutSerializer

    def post(self, request):
        try:
            refresh_token = request.data.get('refresh')
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response({"message": "Logged out successfully!"}, status=200)
        except Exception:
            return Response({"error": "Invalid or expired token!"}, status=400)



class ProfileView(generics.RetrieveAPIView):
    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class ActivateView(generics.GenericAPIView):
    permission_classes = [AllowAny]

    def get(self, request, token):
        try:
            confirmation = EmailConfirmation.objects.get(token=token)
        except EmailConfirmation.DoesNotExist:
            return Response({"error": "Invalid token"},status=status.HTTP_400_BAD_REQUEST)

        if confirmation.is_confirmed:
            return Response({"message": "Email already confirmed"})
        confirmation.user.is_active = True
        confirmation.user.save(update_fields=["is_active"])
        confirmation.is_confirmed = True
        confirmation.code = ""
        confirmation.expires_at = None
        confirmation.save(update_fields=["is_confirmed", "code", "expires_at"])
        return Response({"message": "Email successfully confirmed"})


class ConfirmEmailView(generics.GenericAPIView):
    permission_classes = [AllowAny]
    serializer_class = EmailConfirmationSerializer

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        code = serializer.validated_data["code"]

        try:
            confirmation = EmailConfirmation.objects.select_related("user").get(
                user__email__iexact=email
            )
        except EmailConfirmation.DoesNotExist:
            return Response({"error": "Неверный код подтверждения."}, status=status.HTTP_400_BAD_REQUEST)

        if confirmation.is_confirmed or confirmation.user.is_active:
            return Response({"message": "Электронная почта уже подтверждена."})
        if not confirmation.expires_at or confirmation.expires_at <= timezone.now():
            return Response(
                {"error": "Срок действия кода истёк. Запроси новый код."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not secrets.compare_digest(confirmation.code, code):
            confirmation.failed_attempts += 1
            if confirmation.failed_attempts >= 5:
                confirmation.code = ""
                confirmation.expires_at = timezone.now()
                confirmation.save(update_fields=["failed_attempts", "code", "expires_at"])
                return Response(
                    {"error": "Слишком много попыток. Запроси новый код."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            confirmation.save(update_fields=["failed_attempts"])
            return Response({"error": "Неверный код подтверждения."}, status=status.HTTP_400_BAD_REQUEST)

        confirmation.user.is_active = True
        confirmation.user.save(update_fields=["is_active"])
        confirmation.is_confirmed = True
        confirmation.code = ""
        confirmation.failed_attempts = 0
        confirmation.save(update_fields=["is_confirmed", "code", "failed_attempts"])
        return Response({"message": "Электронная почта подтверждена."})


class ResendConfirmationView(generics.GenericAPIView):
    permission_classes = [AllowAny]
    serializer_class = ResendConfirmationSerializer

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = CustomUser.objects.filter(email__iexact=email, is_active=False).first()
        response_data = {"message": "Если аккаунт ожидает подтверждения, новый код отправлен."}
        if not user:
            return Response(response_data)

        code = f"{secrets.randbelow(1_000_000):06d}"
        confirmation, _ = EmailConfirmation.objects.get_or_create(user=user)
        confirmation.code = code
        confirmation.is_confirmed = False
        confirmation.failed_attempts = 0
        confirmation.created_at = timezone.now()
        confirmation.expires_at = timezone.now() + timedelta(minutes=15)
        confirmation.save(update_fields=["code", "is_confirmed", "failed_attempts", "created_at", "expires_at"])
        try:
            send_confirmation_mail(user, code, request=request)
        except Exception as error:
            logger.exception("Registration confirmation email could not be resent.")
            raise RegistrationEmailError() from error

        if (
            settings.DEBUG
            and settings.EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend"
        ):
            response_data["confirmation_code"] = code
        return Response(response_data)


class ChangePasswordView(generics.CreateAPIView):
    serializer_class = ChangePasswordSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        old_password = serializer.validated_data['old_password']
        new_password = serializer.validated_data['new_password']
        if not user.check_password(old_password):
            return Response({"error": "Old password is incorrect"},status=status.HTTP_400_BAD_REQUEST)
        validate_password(new_password, user)
        user.set_password(new_password)
        user.save()
        return Response({"message": "Password successfully changed"},status=status.HTTP_200_OK)
