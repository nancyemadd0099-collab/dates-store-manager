from django.db import connection
from django.http import JsonResponse


def health(request):
    """بيتأكد إن Django شغال وإن الاتصال بالداتابيز سليم"""
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')   # أبسط استعلام ممكن
    except Exception:
        return JsonResponse({'status': 'error'}, status=503)
    return JsonResponse({'status': 'ok'})

