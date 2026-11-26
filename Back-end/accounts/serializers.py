import re

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import ActivityLog, User
from .phone import normalize_phone


def check_password_strength(password, user=None):
    """بيطبق قواعد Django لقوة كلمة المرور (طول، مش شائعة، مش أرقام بس...)"""
    try:
        password_validation.validate_password(password, user)
    except DjangoValidationError as e:
        raise serializers.ValidationError(list(e.messages))


def clean_email(value, instance=None):
    """بيوحّد الإيميل (حروف صغيرة) ويمنع التكرار"""
    email = (value or '').strip().lower()
    if email:
        taken = User.objects.filter(email=email).exclude(pk=getattr(instance, 'pk', None))
        if taken.exists():
            raise serializers.ValidationError('هذا البريد الإلكتروني مستخدم بالفعل')
    return email


def clean_phone(value, instance=None):
    """بيتأكد إن الرقم صحيح، وبيوحّد صيغته، ويمنع التكرار"""
    raw = (value or '').strip()
    if not raw:
        return ''
    phone = normalize_phone(raw)
    if not phone:
        raise serializers.ValidationError(
            'رقم الهاتف غير صحيح. اكتبه بالصيغة المحلية أو الدولية (مثال: +966501234567)')
    if User.objects.filter(phone=phone).exclude(pk=getattr(instance, 'pk', None)).exists():
        raise serializers.ValidationError('هذا الرقم مستخدم بالفعل')
    return phone


def generate_username(email, phone):
    """اسم مستخدم داخلي بيتولد تلقائي (العميل مبيشوفوش ولا بيكتبه)"""
    source = email.split('@')[0] if email else (phone or '').lstrip('+')
    base = re.sub(r'[^\w.@+-]', '', source)[:30] or 'user'
    username, n = base, 1
    while User.objects.filter(username__iexact=username).exists():
        n += 1
        username = f'{base}{n}'
    return username


class UserSerializer(serializers.ModelSerializer):
    """بيانات المستخدم الحالي (للقراءة)"""
    is_system_admin = serializers.BooleanField(read_only=True)
    needs_verification = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'phone', 'display_name', 'role',
            'is_system_admin', 'email_verified', 'needs_verification',
            'is_active', 'last_login', 'date_joined',
        )
        read_only_fields = fields
    
    def get_needs_verification(self, obj):
        return bool(obj.email) and not obj.email_verified

class ProfileSerializer(serializers.ModelSerializer):
    """اللي المستخدم يقدر يعدله في حسابه (وده بيغيّر بيانات دخوله)"""

    class Meta:
        model = User
        fields = ('display_name', 'email', 'phone')

    def validate_email(self, value):
        return clean_email(value, self.instance)

    def validate_phone(self, value):
        return clean_phone(value, self.instance)

    def validate(self, attrs):
        email = attrs.get('email', self.instance.email)
        phone = attrs.get('phone', self.instance.phone)
        if not email and not phone:
            raise serializers.ValidationError(
                'لازم يفضل عندك بريد إلكتروني أو رقم هاتف عشان تقدر تسجل الدخول')
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('كلمة المرور الحالية غير صحيحة')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError(
                {'confirm_password': 'كلمتا المرور غير متطابقتين'}
            )
        check_password_strength(attrs['new_password'], self.context['request'].user)
        return attrs


class UserAdminSerializer(serializers.ModelSerializer):
    """إدارة المستخدمين (لمدير النظام فقط)"""
    # write_only: بتتبعت من الفرونت بس ومبترجعش في الرد أبدًا
    password = serializers.CharField(
        write_only=True, required=False, style={'input_type': 'password'},
    )
    # الأعداد دي جاية من annotate في الـ view: عدد المستندات اللي المستخدم عملها
    receipts_count = serializers.IntegerField(read_only=True)
    issues_count = serializers.IntegerField(read_only=True)
    losses_count = serializers.IntegerField(read_only=True)
    total_operations = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'phone', 'display_name', 'role',
            'is_active', 'last_login', 'date_joined', 'password',
            'receipts_count', 'issues_count', 'losses_count', 'total_operations', 'email_verified',
        )
        read_only_fields = ('id', 'last_login', 'date_joined', 'email_verified')
        extra_kwargs = {'username': {'required': False}}  # بيتولد تلقائي

    def get_total_operations(self, obj):
        return (
            getattr(obj, 'receipts_count', 0)
            + getattr(obj, 'issues_count', 0)
            + getattr(obj, 'losses_count', 0)
        )

    def validate_password(self, value):
        check_password_strength(value)
        return value

    def validate_email(self, value):
        return clean_email(value, self.instance)

    def validate_phone(self, value):
        return clean_phone(value, self.instance)

    def validate(self, attrs):
        me = self.context['request'].user
        # حماية من إن الأدمن يقفل على نفسه
        if self.instance and self.instance.pk == me.pk:
            if attrs.get('is_active') is False:
                raise serializers.ValidationError('لا يمكنك تعطيل حسابك بنفسك')
            if 'role' in attrs and attrs['role'] != User.Role.ADMIN and not me.is_superuser:
                raise serializers.ValidationError('لا يمكنك تغيير دورك بنفسك')

        # لازم بريد أو هاتف (عشان يقدر يسجل دخول)
        email = attrs.get('email', self.instance.email if self.instance else '')
        phone = attrs.get('phone', self.instance.phone if self.instance else '')
        if not email and not phone:
            raise serializers.ValidationError(
                'أدخل البريد الإلكتروني أو رقم الهاتف (واحد منهم على الأقل)')

        if not self.instance and not attrs.get('username'):
            attrs['username'] = generate_username(email, phone)
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password', None)
        if not password:
            raise serializers.ValidationError({'password': 'كلمة المرور مطلوبة'})
        # create_user بيشفّر كلمة المرور (مبنخزنهاش نص عادي أبدًا)
        return User.objects.create_user(password=password, **validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        user = super().update(instance, validated_data)
        if password:
            user.set_password(password)
            user.save(update_fields=['password'])
        return user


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


class PasswordResetRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField()


class PasswordResetVerifySerializer(serializers.Serializer):
    """الخطوة 2: فحص الكود لوحده"""
    identifier = serializers.CharField()
    code = serializers.RegexField(r'^\d{6}$', error_messages={'invalid': 'الكود 6 أرقام'})


class PasswordResetConfirmSerializer(serializers.Serializer):
    """الخطوة 3: التوكن اللي رجع من الخطوة 2 + كلمة المرور الجديدة"""
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError(
                {'confirm_password': 'كلمتا المرور غير متطابقتين'})
        return attrs


class VerifyCodeSerializer(serializers.Serializer):
    code = serializers.RegexField(r'^\d{6}$', error_messages={'invalid': 'الكود 6 أرقام'})

