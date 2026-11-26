from django.core.management.base import BaseCommand

from inventory.models import Supplier


class Command(BaseCommand):
    help = 'إضافة موردين تجريبيين (للتجربة فقط)'

    def handle(self, *args, **options):
        T = Supplier.SupplierType
        suppliers = [
            ('مزارع القصيم للتمور', T.FARM, 'السعودية', '0501234567'),
            ('مزرعة النخيل الذهبية', T.FARM, 'السعودية', '0502345678'),
            ('شركة المزارع المتحدة', T.COMPANY, 'السعودية', '0503456789'),
        ]
        for name, s_type, country, phone in suppliers:
            Supplier.objects.get_or_create(
                name=name,
                defaults=dict(
                    supplier_type=s_type, country=country,
                    contact_person='مسؤول المبيعات', phone=phone,
                ),
            )
        self.stdout.write(self.style.SUCCESS('تمت إضافة الموردين التجريبيين ✅'))