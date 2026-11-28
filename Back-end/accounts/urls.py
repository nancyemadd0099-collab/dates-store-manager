from rest_framework.routers import SimpleRouter

from .views import ActivityLogViewSet

router = SimpleRouter()
router.register('activity', ActivityLogViewSet, basename='activity')


