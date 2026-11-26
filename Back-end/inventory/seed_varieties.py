from django.core.management.base import BaseCommand

from inventory.models import DateVariety

# (الاسم بالعربي، الاسم بالإنجليزي، الرمز، الحد الأدنى بالكراتين)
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

    def handle(self, *args, **options):
        for name_ar, name_en, code, min_stock in VARIETIES:
            DateVariety.objects.get_or_create(
                code=code,
                defaults={
                    'name_ar': name_ar, 'name_en': name_en,
                    'min_stock': min_stock, 'status': DateVariety.Status.ACTIVE,
                },
            )
        self.stdout.write(self.style.SUCCESS('تمت إضافة أنواع التمور ✅'))



