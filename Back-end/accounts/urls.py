from django.urls import path
from rest_framework.routers import SimpleRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    ActivityLogViewSet, ChangePasswordView, LoginView, MeView,
    PasswordResetConfirmView, PasswordResetRequestView, UserViewSet,
    VerifyEmailConfirmView, VerifyEmailRequestView, PasswordResetVerifyView,
)

auth_urlpatterns = [
    path('login/', LoginView.as_view(), name='login'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('me/', MeView.as_view(), name='me'),
    path('change-password/', ChangePasswordView.as_view(), name='change-password'),
    path('password-reset/request/', PasswordResetRequestView.as_view(), name='password-reset-request'),
    path('password-reset/verify/', PasswordResetVerifyView.as_view(), name='password-reset-verify'),
    path('password-reset/confirm/', PasswordResetConfirmView.as_view(), name='password-reset-confirm'),
    path('verify-email/request/', VerifyEmailRequestView.as_view(), name='verify-email-request'),
    path('verify-email/confirm/', VerifyEmailConfirmView.as_view(), name='verify-email-confirm'),
]

router = SimpleRouter()
router.register('users', UserViewSet, basename='user')
router.register('activity', ActivityLogViewSet, basename='activity')


