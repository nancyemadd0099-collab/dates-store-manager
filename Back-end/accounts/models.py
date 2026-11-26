from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models

from .phone import normalize_phone


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'admin', 'مدير النظام'
        WAREHOUSE_MANAGER = 'warehouse_manager', 'مدير المخزن'

    display_name = models.CharField('الاسم المعروض', max_length=150, blank=True)
    phone = models.CharField('رقم الهاتف', max_length=20, blank=True, default='')
    email_verified = models.BooleanField('البريد مؤكد', default=False)
    role = models.CharField(
        'الدور', max_length=20,
        choices=Role.choices, default=Role.WAREHOUSE_MANAGER,
    )

    class Meta:
        verbose_name = 'مستخدم'
        verbose_name_plural = 'المستخدمون'
        # فريد "لما يكون مكتوب" بس: أكتر من مستخدم يقدر يسيب الإيميل أو الرقم فاضي
        constraints = [
            models.UniqueConstraint(
                fields=['email'], condition=~models.Q(email=''),
                name='unique_user_email_when_set',
            ),
            models.UniqueConstraint(
                fields=['phone'], condition=~models.Q(phone=''),
                name='unique_user_phone_when_set',
            ),
        ]

    def clean(self):
        # بيتنفذ من لوحة الأدمن: بيتأكد إن الرقم صحيح وبيوحّد صيغته
        super().clean()
        if self.phone:
            normalized = normalize_phone(self.phone)
            if not normalized:
                raise ValidationError({'phone': 'رقم الهاتف غير صحيح'})
            self.phone = normalized

    def save(self, *args, **kwargs):
        # الإيميل دايمًا حروف صغيرة (عشان user@Gmail.com = user@gmail.com)
        self.email = (self.email or '').strip().lower()
        if self.phone:
            self.phone = normalize_phone(self.phone) or self.phone
        if not self.display_name:
            self.display_name = self.get_full_name() or self.username

        # لو البريد اتغيّر: التأكيد القديم مبقاش صالح
        update_fields = kwargs.get('update_fields')
        if self.pk and (update_fields is None or 'email' in update_fields):
            old = User.objects.filter(pk=self.pk).values_list('email', flat=True).first()
            if old is not None and old != self.email:
                self.email_verified = False
                if update_fields is not None:
                    kwargs['update_fields'] = [*update_fields, 'email_verified']
        super().save(*args, **kwargs)

    def __str__(self):
        return self.display_name or self.username

    @property
    def is_system_admin(self):
        """مدير النظام (أو superuser اللي إنتِ عملاه بـ createsuperuser)"""
        return self.is_superuser or self.role == self.Role.ADMIN


class ActivityLog(models.Model):
    """سجل النشاط: مين عمل إيه وإمتى"""

    class Action(models.TextChoices):
        CREATE = 'create', 'تسجيل'
        UPDATE = 'update', 'تعديل'
        CONFIRM = 'confirm', 'اعتماد'
        DELETE = 'delete', 'حذف'

    # SET_NULL: لو المستخدم اتمسح السجل يفضل موجود
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='activities',
    )
    action = models.CharField(max_length=10, choices=Action.choices)
    kind = models.CharField('النوع', max_length=20)  # receipt / issue / loss / user / settings
    reference = models.CharField('المرجع', max_length=50, blank=True)
    description = models.CharField('الوصف', max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'نشاط'
        verbose_name_plural = 'سجل النشاط'

    def __str__(self):
        return self.description


class VerificationCode(models.Model):
    """كود تأكيد من 6 أرقام (بيتخزن مشفّر، وبينتهي بعد 10 دقايق)"""

    class Purpose(models.TextChoices):
        VERIFY_EMAIL = 'verify_email', 'تأكيد البريد'
        RESET_PASSWORD = 'reset_password', 'استعادة كلمة المرور'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name='verification_codes',
    )
    purpose = models.CharField(max_length=20, choices=Purpose.choices)
    email = models.EmailField()   # البريد اللي اتبعت له الكود
    code_hash = models.CharField(max_length=64)
    attempts = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', 'purpose', 'created_at'])]


