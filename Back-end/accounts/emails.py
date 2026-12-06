from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode


def reset_link(user):
    """رابط صفحة تغيير كلمة المرور في الفرونت (فيه uid والتوكن)"""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f'{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}'


def send_password_reset_email(user):
    link = reset_link(user)
    minutes = settings.PASSWORD_RESET_TIMEOUT // 60
    body = (
        f'أهلًا {user.display_name or user.username}،\n\n'
        f'وصلنا طلب لتغيير كلمة المرور لحسابك في {settings.SITE_NAME}.\n'
        f'اضغط على الرابط التالي لاختيار كلمة مرور جديدة (صالح لمدة {minutes} دقيقة):\n\n'
        f'{link}\n\n'
        'لو أنت مطلبتش ده، تجاهل الرسالة وكلمة المرور القديمة هتفضل شغالة.'
    )
    send_mail(
        f'{settings.SITE_NAME}: تغيير كلمة المرور', body,
        settings.DEFAULT_FROM_EMAIL, [user.email], fail_silently=False,
    )
