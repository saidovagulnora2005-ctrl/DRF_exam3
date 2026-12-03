import base64
import json
from email.message import EmailMessage
from html import escape
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.mail import send_mail


RESEND_EMAILS_URL = "https://api.resend.com/emails"
GMAIL_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


def _send_with_resend(*, recipient, subject, text_body, html_body):
    api_key = settings.RESEND_API_KEY
    sender = settings.RESEND_FROM_EMAIL
    if not sender:
        raise ImproperlyConfigured("Для отправки через Resend нужно задать RESEND_FROM_EMAIL.")

    payload = {
        "from": sender,
        "to": [recipient],
        "subject": subject,
        "text": text_body,
        "html": html_body,
    }
    request = Request(
        RESEND_EMAILS_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=20) as response:
            response.read()
    except HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Почтовый сервис отклонил письмо (код {error.code}): {details}") from None
    except (URLError, TimeoutError, OSError):
        raise RuntimeError("Не удалось подключиться к почтовому сервису по HTTPS.") from None


def _send_with_gmail_api(*, recipient, subject, text_body, html_body):
    credentials = {
        "client_id": settings.GMAIL_API_CLIENT_ID,
        "client_secret": settings.GMAIL_API_CLIENT_SECRET,
        "refresh_token": settings.GMAIL_API_REFRESH_TOKEN,
        "grant_type": "refresh_token",
    }
    token_request = Request(
        GMAIL_TOKEN_URL,
        data=urlencode(credentials).encode("ascii"),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urlopen(token_request, timeout=20) as response:
            token_data = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Google OAuth отклонил запрос (код {error.code}): {details}") from None
    except (URLError, TimeoutError, OSError, ValueError):
        raise RuntimeError("Не удалось получить токен Gmail API по HTTPS.") from None

    access_token = token_data.get("access_token")
    if not access_token:
        raise RuntimeError("Google OAuth не вернул токен доступа Gmail API.")

    message = EmailMessage()
    message["To"] = recipient
    message["From"] = settings.GMAIL_API_USER
    message["Subject"] = subject
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")
    raw_message = base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")
    send_request = Request(
        GMAIL_SEND_URL,
        data=json.dumps({"raw": raw_message}).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(send_request, timeout=20) as response:
            response.read()
    except HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Gmail API отклонил письмо (код {error.code}): {details}") from None
    except (URLError, TimeoutError, OSError):
        raise RuntimeError("Не удалось отправить письмо через Gmail API по HTTPS.") from None


def send_confirmation_mail(user, code, request=None):
    subject = "Подтверждение электронной почты — SG Learning Management System"
    text_body = (
        "Здравствуйте!\n\n"
        "Введите этот код на странице регистрации, чтобы подтвердить адрес "
        f"электронной почты: {code}\n\n"
        "Код действует 15 минут.\n\n"
        "Если вы не создавали аккаунт, просто проигнорируйте это письмо."
    )
    html_body = (
        "<!doctype html><html lang=\"ru\"><body style=\"margin:0;background:#f7f5fc;"
        "font-family:Arial,sans-serif;color:#28243a;padding:32px\"><main style=\"max-width:540px;"
        "margin:auto;background:#fff;border:1px solid #e9e4f2;border-radius:14px;padding:32px\">"
        "<div style=\"color:#7154c8;font-weight:700;letter-spacing:.04em\">SG LEARNING MANAGEMENT SYSTEM</div>"
        "<h1 style=\"font-size:24px;margin:26px 0 12px\">Подтверди электронную почту</h1>"
        "<p style=\"color:#716d80;line-height:1.7\">Введи этот код на странице регистрации, чтобы активировать аккаунт.</p>"
        f"<p style=\"margin:25px 0;padding:18px;border-radius:10px;background:#f3effc;color:#5c419f;"
        f"font-size:32px;font-weight:700;letter-spacing:.3em;text-align:center\">{escape(str(code))}</p>"
        "<p style=\"color:#898597;font-size:12px;line-height:1.6\">Код действует 15 минут. "
        "Если ты не создавал аккаунт, просто проигнорируй это письмо.</p>"
        "</main></body></html>"
    )

    if settings.RESEND_API_KEY:
        _send_with_resend(
            recipient=user.email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
        )
        return

    if settings.GMAIL_API_CLIENT_ID and settings.GMAIL_API_CLIENT_SECRET and settings.GMAIL_API_REFRESH_TOKEN:
        if not settings.GMAIL_API_USER:
            raise ImproperlyConfigured("Для Gmail API нужно задать GMAIL_API_USER.")
        _send_with_gmail_api(
            recipient=user.email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
        )
        return

    send_mail(
        subject=subject,
        message=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        html_message=html_body,
        fail_silently=False,
    )
