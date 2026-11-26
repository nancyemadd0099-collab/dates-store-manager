from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

NOT_VERIFIED = {
    'detail': 'لازم تأكد بريدك الإلكتروني أولًا',
    'code': 'email_not_verified',   # الفرونت بيقرأه ويفتح شاشة التأكيد
}


def is_verified(user):
    """اللي عليه بريد لازم يكون مؤكد. واللي معاه رقم بس مفيش وسيلة تأكيد له"""
    return not (user.email and not user.email_verified)


def verified_user_or_none(request):
    """المستخدم المسجّل (أو None لو مش مسجّل). وبيرفض اللي بريده مش مؤكد"""
    user = request.user
    if not (user and user.is_authenticated):
        return None
    if not is_verified(user):
        raise PermissionDenied(NOT_VERIFIED)
    return user


class IsVerifiedUser(BasePermission):
    """الافتراضي لكل الـ API: مسجّل + بريده مؤكد"""

    def has_permission(self, request, view):
        return verified_user_or_none(request) is not None


class IsSystemAdmin(BasePermission):
    """مدير النظام فقط (للقراءة والكتابة)"""
    message = 'هذه الصلاحية لمدير النظام فقط'

    def has_permission(self, request, view):
        user = verified_user_or_none(request)
        return bool(user and user.is_system_admin)


class IsAdminOrReadOnly(BasePermission):
    """أي مستخدم يقرأ، لكن الإضافة والتعديل لمدير النظام فقط"""
    message = 'التعديل لمدير النظام فقط'

    def has_permission(self, request, view):
        user = verified_user_or_none(request)
        if not user:
            return False
        return request.method in SAFE_METHODS or user.is_system_admin


class AdminCanModify(BasePermission):
    """أي مستخدم يقرأ ويضيف، لكن التعديل والحذف لمدير النظام فقط"""
    message = 'التعديل والحذف لمدير النظام فقط'

    def has_permission(self, request, view):
        user = verified_user_or_none(request)
        if not user:
            return False
        return (
            request.method in SAFE_METHODS
            or request.method == 'POST'
            or user.is_system_admin
        )




