from datetime import timedelta

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import ActivityLog, User

# مدة الجلسة لو المستخدم ما اختارش "تذكّرني"
SHORT_SESSION = timedelta(days=1)


def check_password_strength(password, user=None):
    """بيطبق قواعد Django لقوة كلمة المرور (طول، مش شائعة، مش أرقام بس...)"""
    try:
        password_validation.validate_password(password, user)
    except DjangoValidationError as e:
        raise serializers.ValidationError(list(e.messages))


def clean_email(value, instance=None):
    """بيوحّد الإيميل (حروف صغيرة) ويمنع التكرار"""
    email = (value or '').strip().lower()
    taken = User.objects.filter(email__iexact=email).exclude(pk=getattr(instance, 'pk', None))
    if taken.exists():
        raise serializers.ValidationError('هذا البريد الإلكتروني مستخدم بالفعل')
    return email


# ------------------------------------------------------------ الدخول
class LoginSerializer(TokenObtainPairSerializer):
    """اسم مستخدم + كلمة مرور + remember (تذكّرني: جلسة 30 يوم، وإلا يوم واحد)"""
    remember = serializers.BooleanField(default=False)
    default_error_messages = {
        'no_active_account': 'اسم المستخدم أو كلمة المرور غير صحيحة',
    }

    def validate(self, attrs):
        attrs['username'] = attrs['username'].strip().lower()
        remember = attrs.pop('remember', False)
        data = super().validate(attrs)
        if not remember:
            refresh = self.get_token(self.user)
            refresh.set_exp(lifetime=SHORT_SESSION)
            data['refresh'] = str(refresh)
            data['access'] = str(refresh.access_token)
        return data


# ------------------------------------------------------------ المستخدمون
class UserSerializer(serializers.ModelSerializer):
    """بيانات المستخدم الحالي (للقراءة)"""

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'display_name',
            'is_active', 'last_login', 'date_joined',
        )
        read_only_fields = fields


class ProfileSerializer(serializers.ModelSerializer):
    """اللي المستخدم يقدر يعدله في حسابه"""

    class Meta:
        model = User
        fields = ('display_name', 'email')

    def validate_email(self, value):
        return clean_email(value, self.instance)


class PasswordPairSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError(
                {'confirm_password': 'كلمتا المرور غير متطابقتين'})
        return attrs


class SetPasswordSerializer(PasswordPairSerializer):
    """تعيين كلمة مرور جديدة لمستخدم (بيفحص القوة)"""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        check_password_strength(attrs['new_password'], self.context.get('user'))
        return attrs


class ChangePasswordSerializer(SetPasswordSerializer):
    old_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('كلمة المرور الحالية غير صحيحة')
        return value


class UserManageSerializer(serializers.ModelSerializer):
    """إدارة المستخدمين: أي مستخدم مسجّل يضيف ويعدّل ويعطّل"""
    email = serializers.EmailField()
    # write_only: بتتبعت بس وما بترجعش في الرد أبدًا. مطلوبة عند الإنشاء فقط
    password = serializers.CharField(
        write_only=True, required=False, style={'input_type': 'password'})

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'display_name', 'is_active',
            'last_login', 'date_joined', 'password',
        )
        read_only_fields = ('id', 'last_login', 'date_joined')

    def validate_username(self, value):
        username = value.strip().lower()
        taken = User.objects.filter(username__iexact=username).exclude(
            pk=getattr(self.instance, 'pk', None))
        if taken.exists():
            raise serializers.ValidationError('اسم المستخدم مستخدم بالفعل')
        return username

    def validate_email(self, value):
        return clean_email(value, self.instance)

    def validate(self, attrs):
        me = self.context['request'].user
        if self.instance is None:
            password = attrs.get('password')
            if not password:
                raise serializers.ValidationError({'password': 'كلمة المرور مطلوبة'})
            temp = User(username=attrs.get('username', ''), email=attrs.get('email', ''))
            try:
                check_password_strength(password, temp)
            except serializers.ValidationError as e:
                raise serializers.ValidationError({'password': e.detail})
        else:
            if 'password' in attrs:
                raise serializers.ValidationError(
                    {'password': 'لتغيير كلمة المرور استخدمي "تعيين كلمة مرور جديدة"'})
            # حماية: ما تقفليش على نفسك
            if self.instance.pk == me.pk and attrs.get('is_active') is False:
                raise serializers.ValidationError('لا يمكنك تعطيل حسابك بنفسك')
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        # create_user بيشفّر كلمة المرور (مبنخزنهاش نص عادي أبدًا)
        return User.objects.create_user(password=password, **validated_data)


# ------------------------------------------------------------ نسيت كلمة المرور
class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(PasswordPairSerializer):
    uid = serializers.CharField()
    token = serializers.CharField()


# ------------------------------------------------------------ سجل النشاط
class ActivityLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.display_name', read_only=True, default='')
    action_display = serializers.CharField(source='get_action_display', read_only=True)

    class Meta:
        model = ActivityLog
        fields = (
            'id', 'user', 'user_name', 'action', 'action_display',
            'kind', 'reference', 'description', 'created_at',
        )
        read_only_fields = fields
