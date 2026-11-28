
from rest_framework import serializers

from .models import ActivityLog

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
