from django.core.management.base import BaseCommand

from inventory.models import DateVariety

# أنواع التمور المعتمدة من العميل
# (الاسم بالعربي، الاسم بالإنجليزي، الرمز). الرمز بيدخل في رمز الدفعة (SKRF-2611-01)
VARIETIES = [
    ('سكري ملكي فاخر', 'Sukkari Royal Premium', 'SKRF'),
    ('سكري درجة أولى', 'Sukkari First Grade', 'SKR1'),
    ('مفتل ملكي', 'Muftil Royal', 'MFTL'),
    ('عجوة المدينة', 'Ajwa Al-Madinah', 'AJWM'),
    ('رشودية', 'Rashoudiya', 'RSHD'),
    ('نبتة علي', 'Nabtat Ali', 'NBTA'),
]


class Command(BaseCommand):
    help = 'إضافة أنواع التمور المعتمدة من العميل'

    def add_arguments(self, parser):
        parser.add_argument(
            '--archive-others', action='store_true',
            help='أرشفة أي صنف تاني مش في القايمة (بدون حذف)',
        )

    def handle(self, *args, **options):
        codes = []
        for name_ar, name_en, code in VARIETIES:
            codes.append(code)
            # get_or_create: لو الصنف موجود مبيتكررش، فتقدري تشغّليه أكتر من مرة
            DateVariety.objects.get_or_create(
                code=code,
                defaults={
                    'name_ar': name_ar,
                    'name_en': name_en,
                    'status': DateVariety.Status.ACTIVE,
                },
            )

        if options['archive_others']:
            # الأصناف القديمة (التجريبية) بتتأرشف مش بتتمسح، لأن ممكن تكون
            # مستخدمة في إيصالات تجريبية. والأرشيف بيمنع استخدامها في أي إذن جديد
            archived = (
                DateVariety.objects.exclude(code__in=codes)
                .exclude(status=DateVariety.Status.ARCHIVED)
                .update(status=DateVariety.Status.ARCHIVED)
            )
            self.stdout.write(f'تمت أرشفة {archived} صنف قديم')

        self.stdout.write(self.style.SUCCESS('تمت إضافة أنواع التمور ✅'))