from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models



class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'admin', 'مدير النظام'
        WAREHOUSE_MANAGER = 'warehouse_manager', 'مدير المخزن'

    display_name = models.CharField('الاسم المعروض', max_length=150, blank=True)
    email_verified = models.BooleanField('البريد مؤكد', default=False)
    role = models.CharField(
        'الدور', max_length=20,
        choices=Role.choices, default=Role.WAREHOUSE_MANAGER,
    )

    class Meta:
        verbose_name = 'مستخدم'
        verbose_name_plural = 'المستخدمون'
        # فريد "لما يكون مكتوب" بس: أكتر من مستخدم يقدر يسيب الإيميل 
        constraints = [
            models.UniqueConstraint(
                fields=['email'], condition=~models.Q(email=''),
                name='unique_user_email_when_set',
            ),
        ]


    def save(self, *args, **kwargs):
        self.email = (self.email or '').strip().lower()

        if not self.display_name:
            self.display_name = self.get_full_name() or self.username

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


