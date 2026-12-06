from django.core.management.base import BaseCommand

from inventory.models import DateVariety

# أنواع التمور المعتمدة من العميل
# (الاسم بالعربي، الاسم بالإنجليزي، الرمز، الحد الأدنى بعدد كراتين 3.5 كجم)
# الرمز بيدخل في رمز الدفعة (SKRF-2611-01)
VARIETIES = [
    ('سكري ملكي فاخر', 'Sukkari Royal Premium', 'SKRF', 200),
    ('سكري درجة أولى', 'Sukkari First Grade', 'SKR1', 200),
    ('مفتل ملكي', 'Muftil Royal', 'MFTL', 200),
    ('عجوة المدينة', 'Ajwa Al-Madinah', 'AJWM', 40),
    ('رشودية', 'Rashoudiya', 'RSHD', 200),
    ('نبتة علي', 'Nabtat Ali', 'NBTA', 200),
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
        for name_ar, name_en, code, min_stock in VARIETIES:
            codes.append(code)
            # get_or_create: لو الصنف موجود مبيتكررش، فتقدري تشغّليه أكتر من مرة
            DateVariety.objects.get_or_create(
                code=code,
                defaults={
                    'name_ar': name_ar, 'name_en': name_en,
                    'min_stock': min_stock, 'status': DateVariety.Status.ACTIVE,
                },
            )

        if options['archive_others']:
            archived = (
                DateVariety.objects.exclude(code__in=codes)
                .exclude(status=DateVariety.Status.ARCHIVED)
                .update(status=DateVariety.Status.ARCHIVED)
            )
            self.stdout.write(f'تمت أرشفة {archived} صنف قديم')

        self.stdout.write(self.style.SUCCESS('تمت إضافة أنواع التمور ✅'))

