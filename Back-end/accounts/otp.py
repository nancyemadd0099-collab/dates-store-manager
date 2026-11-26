import hashlib
import hmac
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from .models import VerificationCode

CODE_TTL = timedelta(minutes=10)            # صلاحية الكود
MAX_ATTEMPTS = 5                            # محاولات غلط قبل ما الكود يتقفل
RESEND_COOLDOWN = timedelta(seconds=60)     # أقل مدة بين طلبين
MAX_REQUESTS_PER_HOUR = 5

Purpose = VerificationCode.Purpose


def _hash(user_id, purpose, code):
    """بنخزن بصمة الكود مش الكود نفسه (لو الداتابيز اتسربت الأكواد متتقرأش)"""
    msg = f'{user_id}:{purpose}:{code}'.encode()
    return hmac.new(settings.SECRET_KEY.encode(), msg, hashlib.sha256).hexdigest()


def seconds_to_wait(user, purpose):
    """0 لو مسموح تطلب كود جديد، وإلا عدد الثواني اللي لازم تستناها"""
    now = timezone.now()
    qs = VerificationCode.objects.filter(user=user, purpose=purpose)
    last = qs.first()  # الأحدث (ordering = -created_at)
    if last and now - last.created_at < RESEND_COOLDOWN:
        return int((RESEND_COOLDOWN - (now - last.created_at)).total_seconds()) + 1
    if qs.filter(created_at__gte=now - timedelta(hours=1)).count() >= MAX_REQUESTS_PER_HOUR:
        return 3600
    return 0


def create_code(user, purpose, email):
    """بيعمل كود جديد ويلغي القديم. بيرجّع الكود نفسه (مرة واحدة بس، عشان يتبعت)"""
    now = timezone.now()
    VerificationCode.objects.filter(
        user=user, purpose=purpose, used_at__isnull=True).update(used_at=now)
    code = f'{secrets.randbelow(10 ** 6):06d}'   # 6 أرقام عشوائية آمنة
    VerificationCode.objects.create(
        user=user, purpose=purpose, email=email,
        code_hash=_hash(user.pk, purpose, code), expires_at=now + CODE_TTL,
    )
    return code


def check_code(user, purpose, code, email=None):
    """
    بيتأكد من الكود. لو صح بيحرقه (مينفعش يتستخدم تاني).
    لو غلط بيزوّد عدّاد المحاولات، ولما يوصل 5 الكود بيتقفل.
    """
    with transaction.atomic():
        record = (
            VerificationCode.objects.select_for_update()
            .filter(user=user, purpose=purpose, used_at__isnull=True,
                    expires_at__gt=timezone.now())
            .first()
        )
        if record is None or record.attempts >= MAX_ATTEMPTS:
            return False
        if email is not None and record.email != email:
            return False   # البريد اتغيّر بعد طلب الكود
        if hmac.compare_digest(record.code_hash, _hash(user.pk, purpose, code)):
            record.used_at = timezone.now()
            record.save(update_fields=['used_at'])
            return True
        record.attempts += 1
        record.save(update_fields=['attempts'])
        return False


def send_code_email(email, code, purpose):
    what = 'تأكيد بريدك الإلكتروني' if purpose == Purpose.VERIFY_EMAIL else 'استعادة كلمة المرور'
    body = (
        f'كود {what} في {settings.SITE_NAME}:\n\n{code}\n\n'
        'الكود صالح لمدة 10 دقايق. لا تشاركه مع أي حد.\n'
        'لو أنت مطلبتش ده، تجاهل الرسالة.'
    )
    send_mail(
        f'{settings.SITE_NAME}: كود {what}', body,
        settings.DEFAULT_FROM_EMAIL, [email], fail_silently=False,
    )


def mask_email(email):
    """nancy@gmail.com ← n***@gmail.com"""
    name, _, domain = email.partition('@')
    return f'{name[:1]}***@{domain}'


