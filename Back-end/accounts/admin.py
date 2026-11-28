from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import ActivityLog, User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'display_name', 'email', 'role', 'is_active')
    search_fields = ('username', 'display_name', 'email')
    fieldsets = UserAdmin.fieldsets + (
        ('بيانات إضافية', {'fields': ('display_name', 'role')}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('بيانات إضافية', {'fields': ('display_name', 'email', 'role')}),
    )


@admin.register(ActivityLog)
class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'user', 'action', 'description')
    list_filter = ('action', 'kind')
    search_fields = ('description', 'reference')

    


