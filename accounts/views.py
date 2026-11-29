from rest_framework import generics
from .serializers import RegisterSerializer, LoginSerializer, ProfileSerializer, LogoutSerializer, ChangePasswordSerializer
from rest_framework.permissions import AllowAny, IsAuthenticated
from .models import CustomUser, EmailConfirmation
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.response import Response
from .helpers import send_confirmation_mail
from rest_framework import status
from django.contrib.auth.password_validation import validate_password


class RegisterView(generics.CreateAPIView):
    queryset = CustomUser.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def perform_create(self, serializer):
        user = serializer.save()
        confirmation = EmailConfirmation.objects.create(user=user)
        send_confirmation_mail(user, confirmation.token)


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
        confirmation.user.save()
        confirmation.is_confirmed = True
        confirmation.save()
        return Response({"message": "Email successfully confirmed"})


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