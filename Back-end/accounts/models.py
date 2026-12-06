from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    display_name = models.CharField('الاسم المعروض', max_length=150, blank=True)

    class Meta:
        verbose_name = 'مستخدم'
        verbose_name_plural = 'المستخدمون'
        # الإيميل فريد لما يكون مكتوب
        constraints = [
            models.UniqueConstraint(
                fields=['email'], condition=~models.Q(email=''),
                name='unique_user_email_when_set',
            ),
        ]

    def save(self, *args, **kwargs):
        # اسم المستخدم والإيميل دايمًا حروف صغيرة (Ahmed = ahmed)
        self.username = (self.username or '').strip().lower()
        self.email = (self.email or '').strip().lower()
        if not self.display_name:
            self.display_name = self.get_full_name() or self.username
        super().save(*args, **kwargs)

    def __str__(self):
        return self.display_name or self.username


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
    kind = models.CharField('النوع', max_length=20)
    reference = models.CharField('المرجع', max_length=50, blank=True)
    description = models.CharField('الوصف', max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'نشاط'
        verbose_name_plural = 'سجل النشاط'

    def __str__(self):
        return self.description

