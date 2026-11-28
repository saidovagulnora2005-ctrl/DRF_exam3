from django.core.mail import send_mail
from django.conf import settings


def send_confirmation_mail(user, token):
    activation_link = (f'http://127.0.0.1:8000/accounts/activate/{token}/')

    send_mail(
        subject='Подтверждение Email LMS',
        message=f'Для подтверждения Email перейдите по ссылке: {activation_link}',
        from_email=settings.EMAIL_HOST_USER,
        recipient_list=[user.email],
        fail_silently=False
    )