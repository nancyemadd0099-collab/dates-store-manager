from io import StringIO

from django.core.management import call_command
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.views import APIView

from accounts.activity import log_activity
from accounts.permissions import IsAdminOrReadOnly, IsSystemAdmin

from .models import AppSettings
from .serializers import AppSettingsSerializer


class AppSettingsView(generics.RetrieveUpdateAPIView):
    """GET: أي مستخدم مسجل | PATCH: مدير النظام فقط (بيدعم رفع الشعار multipart)"""
    serializer_class = AppSettingsSerializer
    permission_classes = [IsAdminOrReadOnly]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_object(self):
        return AppSettings.load()

    def perform_update(self, serializer):
        serializer.save()
        log_activity(self.request.user, 'update', 'settings', '', 'عدّل إعدادات النظام')


class BackupExportView(APIView):
    """نسخة احتياطية JSON من كل بيانات المخزن (لمدير النظام فقط)"""
    permission_classes = [IsSystemAdmin]

    def get(self, request):
        buffer = StringIO()
        # dumpdata أمر جاهز في Django بيطلّع بيانات الجداول كـ JSON
        # (بنستثني المستخدمين عشان كلمات المرور المشفرة متطلعش في ملف)
        call_command('dumpdata', 'inventory', indent=2, stdout=buffer)
        response = HttpResponse(
            buffer.getvalue(), content_type='application/json; charset=utf-8',
        )
        response['Content-Disposition'] = (
            f'attachment; filename="backup-{timezone.localdate()}.json"'
        )
        return response