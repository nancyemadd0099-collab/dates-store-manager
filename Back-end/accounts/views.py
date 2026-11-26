from django.db.models import Count
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .activity import log_activity
from .models import ActivityLog, User
from .permissions import IsSystemAdmin
from .serializers import (
    ActivityLogSerializer, ChangePasswordSerializer, ProfileSerializer,
    UserAdminSerializer, UserSerializer, PasswordResetConfirmSerializer, PasswordResetRequestSerializer,
        VerifyCodeSerializer, check_password_strength, PasswordResetVerifySerializer
)

from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

import logging

from rest_framework.exceptions import APIException, Throttled, ValidationError
from rest_framework.permissions import AllowAny

from . import otp
from .backends import find_user

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

logger = logging.getLogger(__name__)

class LoginView(TokenObtainPairView):
    """تسجيل الدخول، بحد 5 محاولات في الدقيقة (حماية من تخمين كلمات المرور)"""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'   # بيدور على الرقم 5/minute في إعدادات 'login'


class MeView(APIView):
    """GET: بيانات حسابي | PATCH: تعديل الاسم والإيميل"""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        return Response({'detail': 'تم تغيير كلمة المرور'})


class UserViewSet(viewsets.ModelViewSet):
    """إدارة المستخدمين: لمدير النظام فقط. مفيش حذف، التعطيل بـ is_active"""
    serializer_class = UserAdminSerializer
    permission_classes = [IsSystemAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['role', 'is_active']
    search_fields = ['username', 'display_name', 'email', 'phone']
    ordering_fields = ['date_joined', 'last_login', 'username']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_queryset(self):
        # عدد المستندات اللي كل مستخدم عملها (وارد / صادر / فاقد)
        return User.objects.annotate(
            receipts_count=Count('receipts', distinct=True),
            issues_count=Count('issues', distinct=True),
            # losses_count=Count('loss_records', distinct=True),
        ).order_by('date_joined')

    def perform_create(self, serializer):
        user = serializer.save()
        log_activity(self.request.user, 'create', 'user', user.username,
                     f'أضاف المستخدم {user.username}')

    def perform_update(self, serializer):
        user = serializer.save()
        log_activity(self.request.user, 'update', 'user', user.username,
                     f'عدّل بيانات المستخدم {user.username}')


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    """سجل النشاط: لمدير النظام فقط. ?user=1&action=confirm&kind=receipt"""
    queryset = ActivityLog.objects.select_related('user')
    serializer_class = ActivityLogSerializer
    permission_classes = [IsSystemAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['user', 'action', 'kind']
    search_fields = ['reference', 'description']


GENERIC_RESET_MESSAGE = (
    'لو الحساب موجود وعليه بريد إلكتروني، هيوصلك كود التأكيد خلال دقيقة')


class EmailServiceDown(APIException):
    status_code = 503
    default_detail = 'تعذّر إرسال البريد الآن. حاول بعد قليل'


class PasswordResetRequestView(APIView):
    """بيبعت كود 6 أرقام على البريد المسجل. الرد واحد دايمًا (مبنكشفش مين موجود)"""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = find_user(serializer.validated_data['identifier'])
        purpose = otp.Purpose.RESET_PASSWORD
        if user and user.is_active and user.email and not otp.seconds_to_wait(user, purpose):
            code = otp.create_code(user, purpose, user.email)
            try:
                otp.send_code_email(user.email, code, purpose)
            except Exception:
                logger.exception('فشل إرسال كود الاستعادة')   # من غير ما نكشف للمستخدم
        return Response({'detail': GENERIC_RESET_MESSAGE})


INVALID_CODE_MESSAGE = 'الكود غير صحيح أو منتهي. اطلب كود جديد'


class PasswordResetVerifyView(APIView):
    """
    الخطوة 2: فحص الكود لوحده. لو صح بيتحرق، وبيرجّع توكن قصير الصلاحية
    (10 دقايق، استخدام واحد) تتبعته شاشة كلمة المرور في الخطوة 3.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp_verify'

    def post(self, request):
        serializer = PasswordResetVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = find_user(data['identifier'])
        if (
            user is None or not user.is_active
            or not otp.check_code(user, otp.Purpose.RESET_PASSWORD, data['code'])
        ):
            raise ValidationError({'code': INVALID_CODE_MESSAGE})
        return Response({
            'uid': urlsafe_base64_encode(force_bytes(user.pk)),
            'token': default_token_generator.make_token(user),
            'expires_in': settings.PASSWORD_RESET_TIMEOUT,
        })


class PasswordResetConfirmView(APIView):
    """
    الخطوة 3: التوكن + كلمة المرور الجديدة وتأكيدها.
    التوكن بيبطل أول ما كلمة المرور تتغير (يعني مينفعش يتستخدم مرتين).
    كلمة المرور الضعيفة بتترفض من غير ما تحرق التوكن.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp_verify'

    @staticmethod
    def _user_from_uid(uid):
        try:
            return User.objects.filter(pk=force_str(urlsafe_base64_decode(uid))).first()
        except (ValueError, TypeError, OverflowError, UnicodeDecodeError):
            return None

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = self._user_from_uid(data['uid'])
        if (
            user is None or not user.is_active
            or not default_token_generator.check_token(user, data['token'])
        ):
            raise ValidationError(
                {'token': 'انتهت صلاحية الخطوة. ابدأ من الأول واطلب كود جديد'})
        check_password_strength(data['new_password'], user)

        user.set_password(data['new_password'])
        user.save(update_fields=['password'])
        log_activity(user, 'update', 'user', user.username, 'استعاد كلمة المرور بكود التأكيد')
        return Response({'detail': 'تم تغيير كلمة المرور. سجّل الدخول بالكلمة الجديدة'})


class VerifyEmailRequestView(APIView):
    """المستخدم المسجّل: ابعتلي كود تأكيد على بريدي"""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp'

    def post(self, request):
        user = request.user
        if not user.email:
            raise ValidationError('مفيش بريد إلكتروني على حسابك. أضفه من إعدادات الحساب')
        if user.email_verified:
            return Response({'detail': 'بريدك مؤكد بالفعل'})
        wait = otp.seconds_to_wait(user, otp.Purpose.VERIFY_EMAIL)
        if wait:
            raise Throttled(wait=wait, detail=f'استنى {wait} ثانية قبل طلب كود جديد')
        code = otp.create_code(user, otp.Purpose.VERIFY_EMAIL, user.email)
        try:
            otp.send_code_email(user.email, code, otp.Purpose.VERIFY_EMAIL)
        except Exception:
            logger.exception('فشل إرسال كود تأكيد البريد')
            raise EmailServiceDown()
        return Response({'detail': f'اتبعت كود على {otp.mask_email(user.email)}'})


class VerifyEmailConfirmView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp'

    def post(self, request):
        serializer = VerifyCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        ok = otp.check_code(
            user, otp.Purpose.VERIFY_EMAIL, serializer.validated_data['code'],
            email=user.email)
        if not ok:
            raise ValidationError({'code': 'الكود غير صحيح أو منتهي. اطلب كود جديد'})
        user.email_verified = True
        user.save(update_fields=['email_verified'])
        return Response(UserSerializer(user).data)


