from .models import ActivityLog


def log_activity(user, action, kind, reference='', description=''):
    """
    بيسجل إجراء في سجل النشاط.
    لو اتنفذ جوه transaction (زي الاعتماد) وفشلت العملية، السجل بيتلغي معاها.
    """
    ActivityLog.objects.create(
        user=user, action=action, kind=kind,
        reference=reference, description=description[:255],
    )