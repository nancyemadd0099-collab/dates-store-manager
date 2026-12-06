import logging

from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .activity import log_activity
from .emails import send_password_reset_email
from .models import ActivityLog, User
from .serializers import (
    ActivityLogSerializer, ChangePasswordSerializer, LoginSerializer,
    PasswordResetConfirmSerializer, PasswordResetRequestSerializer,
    ProfileSerializer, SetPasswordSerializer, UserManageSerializer,
    UserSerializer, check_password_strength,
)

logger = logging.getLogger(__name__)

GENERIC_RESET_MESSAGE = 'لو البريد ده مسجّل عندنا، هيوصلك رابط تغيير كلمة المرور خلال دقيقة'
INVALID_LINK_MESSAGE = 'الرابط غير صالح أو انتهت صلاحيته. اطلبي رابط جديد'


class LoginView(TokenObtainPairView):
    """تسجيل الدخول، بحد 5 محاولات في الدقيقة (حماية من تخمين كلمات المرور)"""
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'


class MeView(APIView):
    """GET: بيانات حسابي | PATCH: تعديل الاسم والإيميل"""

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    """تغيير كلمة المرور وإنتِ داخلة (بتكتبي القديمة والجديدة)"""

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={'request': request, 'user': request.user})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        return Response({'detail': 'تم تغيير كلمة المرور'})


class UserViewSet(viewsets.ModelViewSet):
    """إدارة المستخدمين: أي مستخدم مسجّل. مفيش حذف، التعطيل بـ is_active"""
    serializer_class = UserManageSerializer
    queryset = User.objects.order_by('date_joined')
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['is_active']
    search_fields = ['username', 'display_name', 'email']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def perform_create(self, serializer):
        user = serializer.save()
        log_activity(self.request.user, 'create', 'user', user.username,
                     f'أضاف المستخدم {user.username}')

    def perform_update(self, serializer):
        user = serializer.save()
        log_activity(self.request.user, 'update', 'user', user.username,
                     f'عدّل بيانات المستخدم {user.username}')

    @action(detail=True, methods=['post'], url_path='set-password')
    def set_password(self, request, pk=None):
        """تعيين كلمة مرور جديدة لمستخدم (لو نسيها)"""
        user = self.get_object()
        serializer = SetPasswordSerializer(data=request.data, context={'user': user})
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        log_activity(request.user, 'update', 'user', user.username,
                     f'عيّن كلمة مرور جديدة للمستخدم {user.username}')
        return Response({'detail': 'تم تعيين كلمة المرور الجديدة'})


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    """سجل النشاط. ?user=1&action=confirm&kind=receipt"""
    queryset = ActivityLog.objects.select_related('user')
    serializer_class = ActivityLogSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['user', 'action', 'kind']
    search_fields = ['reference', 'description']


class PasswordResetRequestView(APIView):
    """بيبعت رابط تغيير كلمة المرور على الإيميل. الرد واحد دايمًا (مبنكشفش مين مسجّل)"""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip().lower()
        user = User.objects.filter(email=email, is_active=True).first()
        if user:
            try:
                send_password_reset_email(user)
            except Exception:
                logger.exception('فشل إرسال رابط استعادة كلمة المرور')  # من غير ما نكشف للمستخدم
        return Response({'detail': GENERIC_RESET_MESSAGE})


class PasswordResetConfirmView(APIView):
    """
    الرابط (uid + token) + كلمة المرور الجديدة وتأكيدها.
    الرابط بيبطل أول ما كلمة المرور تتغير (يعني مينفعش يتستخدم مرتين).
    كلمة المرور الضعيفة بتترفض من غير ما تحرق الرابط.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_confirm'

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
            raise ValidationError({'token': INVALID_LINK_MESSAGE})
        try:
            check_password_strength(data['new_password'], user)
        except ValidationError as e:
            raise ValidationError({'new_password': e.detail})

        user.set_password(data['new_password'])
        user.save(update_fields=['password'])
        log_activity(user, 'update', 'user', user.username, 'استعاد كلمة المرور بالرابط')
        return Response({'detail': 'تم تغيير كلمة المرور. سجّلي الدخول بالكلمة الجديدة'})
