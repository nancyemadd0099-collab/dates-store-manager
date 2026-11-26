from django.contrib.auth.backends import ModelBackend

from .models import User
from .phone import normalize_phone


def find_user(identifier):
    """بيدوّر على المستخدم بالبريد الإلكتروني أو رقم الهاتف فقط (اسم المستخدم مش للدخول)"""
    identifier = (identifier or '').strip()
    if not identifier:
        return None
    if '@' in identifier:
        return User.objects.filter(email__iexact=identifier).first()
    phone = normalize_phone(identifier)
    if phone:
        return User.objects.filter(phone=phone).first()
    return None

class IdentifierBackend(ModelBackend):
    """
    بيستبدل طريقة Django الافتراضية (اسم المستخدم بس).
    SimpleJWT ولوحة الأدمن بيستخدموه تلقائيًا من AUTHENTICATION_BACKENDS.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        if username is None or password is None:
            return None
        user = find_user(username)
        if user is None:
            # بنشغّل التشفير برضو، عشان زمن الرد ميكشفش إن المستخدم مش موجود
            User().set_password(password)
            return None
        if user.check_password(password) and self.user_can_authenticate(user):
            return user  # user_can_authenticate بيرفض المستخدم المعطّل
        return None




