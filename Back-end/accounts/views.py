from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets

from .models import ActivityLog
from .permissions import IsSystemAdmin
from .serializers import ActivityLogSerializer

import logging

logger = logging.getLogger(__name__)


class ActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    """سجل النشاط: لمدير النظام فقط. ?user=1&action=confirm&kind=receipt"""
    queryset = ActivityLog.objects.select_related('user')
    serializer_class = ActivityLogSerializer
    permission_classes = [IsSystemAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['user', 'action', 'kind']
    search_fields = ['reference', 'description']


