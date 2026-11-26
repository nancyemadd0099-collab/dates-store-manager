
from django.contrib.auth import authenticate
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import User

PASSWORD = 'Dates#2026x'


class AccountsTests(APITestCase):

    def setUp(self):
        cache.clear()  # نمسح عدّاد الحماية عشان الاختبارات متتأثرش ببعض
        self.admin = User.objects.create_user(
            'admin1', password='Pass#12345x', role=User.Role.ADMIN)
        self.client.force_authenticate(self.admin)

    def tearDown(self):
        cache.clear()

    def test_create_user_never_returns_password(self):
        r = self.client.post('/api/users/', {
            'display_name': 'سعد', 'email': 'saad@example.com',
            'role': 'warehouse_manager', 'password': PASSWORD,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('password', r.data)
        self.assertEqual(r.data['username'], 'saad')  # اتولد تلقائي من الإيميل
        self.assertTrue(User.objects.get(email='saad@example.com').check_password(PASSWORD))

    def test_weak_password_rejected(self):
        r = self.client.post('/api/users/', {
            'email': 'saad@example.com', 'role': 'warehouse_manager',
            'password': '12345678',
        }, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertFalse(User.objects.filter(email='saad@example.com').exists())

    def test_admin_cannot_deactivate_self(self):
        r = self.client.patch(
            f'/api/users/{self.admin.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_change_password(self):
        wrong = self.client.post('/api/auth/change-password/', {
            'old_password': 'غلط', 'new_password': 'NewPass#2026x',
            'confirm_password': 'NewPass#2026x',
        }, format='json')
        self.assertEqual(wrong.status_code, 400)

        ok = self.client.post('/api/auth/change-password/', {
            'old_password': 'Pass#12345x', 'new_password': 'NewPass#2026x',
            'confirm_password': 'NewPass#2026x',
        }, format='json')
        self.assertEqual(ok.status_code, 200, ok.data)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password('NewPass#2026x'))

    def test_login_is_throttled(self):
        self.client.force_authenticate(None)  # نتصرف كزائر مش مسجل
        codes = [
            self.client.post(
                '/api/auth/login/', {'username': 'admin1', 'password': 'غلط'},
                format='json').status_code
            for _ in range(6)
        ]
        self.assertEqual(codes[:5], [401] * 5)  # 5 محاولات: بيانات غلط
        self.assertEqual(codes[5], 429)         # السادسة: ممنوع مؤقتًا

    # ---------------------------------------------- إدارة بيانات التواصل
    def test_contact_is_required(self):
        r = self.client.post('/api/users/', {
            'display_name': 'بدون تواصل', 'role': 'warehouse_manager',
            'password': PASSWORD,
        }, format='json')
        self.assertEqual(r.status_code, 400)

    @override_settings(PHONE_DEFAULT_REGION='EG')
    def test_duplicates_and_invalid_phone_rejected(self):
        base = {'role': 'warehouse_manager', 'password': PASSWORD}
        ok = self.client.post('/api/users/', {
            **base, 'email': 'a@gmail.com', 'phone': '01001234567'}, format='json')
        self.assertEqual(ok.status_code, 201, ok.data)
        # نفس الإيميل بحروف كبيرة
        dup_email = self.client.post('/api/users/', {
            **base, 'email': 'A@Gmail.com'}, format='json')
        self.assertEqual(dup_email.status_code, 400)
        # نفس الرقم بصيغة دولية
        dup_phone = self.client.post('/api/users/', {
            **base, 'phone': '+201001234567'}, format='json')
        self.assertEqual(dup_phone.status_code, 400)
        # رقم غير صحيح
        bad = self.client.post('/api/users/', {**base, 'phone': '123'}, format='json')
        self.assertEqual(bad.status_code, 400)

    def test_users_without_email_do_not_conflict(self):
        User.objects.create_user('u1', password=PASSWORD)
        User.objects.create_user('u2', password=PASSWORD)  # الإيميل فاضي عند الاتنين: عادي


@override_settings(PHONE_DEFAULT_REGION='EG')
class LoginIdentifierTests(APITestCase):

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            'nancy', email='Nancy@Gmail.com', password=PASSWORD, phone='01001234567')

    def tearDown(self):
        cache.clear()

    def test_stored_values_are_normalized(self):
        self.assertEqual(self.user.email, 'nancy@gmail.com')
        self.assertEqual(self.user.phone, '+201001234567')

    def test_login_with_email_any_case(self):
        r = self.client.post(
            '/api/auth/login/', {'username': 'NANCY@gmail.com', 'password': PASSWORD},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn('access', r.data)

    def test_login_with_phone_via_api(self):
        r = self.client.post(
            '/api/auth/login/', {'username': '01001234567', 'password': PASSWORD},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_phone_formats_all_match(self):
        for identifier in ['01001234567', '+201001234567', '٠١٠٠١٢٣٤٥٦٧', '0100 123 4567']:
            user = authenticate(username=identifier, password=PASSWORD)
            self.assertEqual(user, self.user, identifier)

    def test_username_login_is_rejected(self):
        # الدخول باسم المستخدم ممنوع، بريد أو رقم فقط
        self.assertIsNone(authenticate(username='nancy', password=PASSWORD))

    def test_wrong_password_and_unknown_user(self):
        self.assertIsNone(authenticate(username='nancy@gmail.com', password='غلط'))
        self.assertIsNone(authenticate(username='nobody@gmail.com', password=PASSWORD))

    def test_inactive_user_cannot_login(self):
        self.user.is_active = False
        self.user.save()
        self.assertIsNone(authenticate(username='nancy@gmail.com', password=PASSWORD))



