import re
from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import User, VerificationCode

PASSWORD = 'Dates#2026x'
NEW_PASSWORD = 'NewPass#2026x'


def last_code():
    return re.search(r'\b(\d{6})\b', mail.outbox[-1].body).group(1)


@override_settings(PHONE_DEFAULT_REGION='EG')
class PasswordResetTests(APITestCase):

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            'nancy', email='nancy@gmail.com', password=PASSWORD, phone='01001234567')

    def tearDown(self):
        cache.clear()

    # ---------- الخطوات الثلاثة ----------
    def request_code(self, identifier='nancy@gmail.com'):
        return self.client.post(
            '/api/auth/password-reset/request/', {'identifier': identifier}, format='json')

    def verify(self, code, identifier='nancy@gmail.com'):
        return self.client.post(
            '/api/auth/password-reset/verify/',
            {'identifier': identifier, 'code': code}, format='json')

    def set_password(self, uid, token, password=NEW_PASSWORD, confirm=None):
        return self.client.post('/api/auth/password-reset/confirm/', {
            'uid': uid, 'token': token,
            'new_password': password, 'confirm_password': confirm or password,
        }, format='json')

    def get_token(self):
        """بيعدّي الخطوتين الأولانيين ويرجّع (uid, token)"""
        self.request_code()
        r = self.verify(last_code())
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['uid'], r.data['token']

    # ---------- الاختبارات ----------
    def test_full_flow(self):
        self.assertEqual(self.request_code().status_code, 200)
        self.assertEqual(mail.outbox[0].to, ['nancy@gmail.com'])
        code = last_code()
        self.assertNotEqual(VerificationCode.objects.get().code_hash, code)   # متخزن مشفّر

        r = self.verify(code)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['expires_in'], 600)

        done = self.set_password(r.data['uid'], r.data['token'])
        self.assertEqual(done.status_code, 200, done.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))

        login = self.client.post(
            '/api/auth/login/', {'username': 'nancy@gmail.com', 'password': NEW_PASSWORD},
            format='json')
        self.assertEqual(login.status_code, 200)
        # الكود والتوكن بيتستخدموا مرة واحدة
        self.assertEqual(self.verify(code).status_code, 400)
        self.assertEqual(self.set_password(r.data['uid'], r.data['token'], 'Another#2026x').status_code, 400)

    def test_wrong_code_gets_no_token(self):
        self.request_code()
        code = last_code()
        wrong = '000000' if code != '000000' else '111111'
        r = self.verify(wrong)
        self.assertEqual(r.status_code, 400)
        self.assertNotIn('token', r.data)

    def test_code_locks_after_five_wrong_attempts(self):
        self.request_code()
        code = last_code()
        wrong = '000000' if code != '000000' else '111111'
        for _ in range(5):
            self.assertEqual(self.verify(wrong).status_code, 400)
        self.assertEqual(self.verify(code).status_code, 400)                  # اتقفل حتى بالصح
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))

    def test_expired_code(self):
        self.request_code()
        code = last_code()
        VerificationCode.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(self.verify(code).status_code, 400)

    def test_weak_password_keeps_token_valid(self):
        uid, token = self.get_token()
        self.assertEqual(self.set_password(uid, token, password='12345678').status_code, 400)
        self.assertEqual(self.set_password(uid, token).status_code, 200)       # نفس التوكن لسه شغال

    def test_mismatched_passwords(self):
        uid, token = self.get_token()
        self.assertEqual(self.set_password(uid, token, confirm='Other#2026x').status_code, 400)

    def test_token_expires(self):
        uid, token = self.get_token()
        with self.settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.set_password(uid, token).status_code, 400)

    def test_tampered_token_and_other_user_rejected(self):
        uid, token = self.get_token()
        other = User.objects.create_user('other', email='other@gmail.com', password=PASSWORD)
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode
        other_uid = urlsafe_base64_encode(force_bytes(other.pk))
        self.assertEqual(self.set_password(uid, token + 'x').status_code, 400)
        self.assertEqual(self.set_password(other_uid, token).status_code, 400)
        self.assertEqual(self.set_password('###', token).status_code, 400)

    def test_reset_by_phone_sends_to_email(self):
        self.request_code('01001234567')
        self.assertEqual(mail.outbox[0].to, ['nancy@gmail.com'])

    def test_unknown_identifier_gets_same_answer(self):
        unknown = self.request_code('nobody@gmail.com')
        known = self.request_code()
        self.assertEqual(unknown.status_code, known.status_code)
        self.assertEqual(unknown.data, known.data)
        self.assertEqual(len(mail.outbox), 1)                                  # اتبعت للموجود بس
        self.assertEqual(self.verify('123456', 'nobody@gmail.com').status_code, 400)

    def test_resend_cooldown_and_old_code_invalidated(self):
        self.request_code()
        first = last_code()
        self.request_code()                        # بعدها على طول: مفيش رسالة جديدة
        self.assertEqual(len(mail.outbox), 1)
        VerificationCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
        self.request_code()
        self.assertEqual(len(mail.outbox), 2)
        second = last_code()
        if first != second:
            self.assertEqual(self.verify(first).status_code, 400)             # القديم اتلغى
        self.assertEqual(self.verify(second).status_code, 200)


@override_settings(PHONE_DEFAULT_REGION='EG')
class EmailVerificationTests(APITestCase):

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            'nancy', email='nancy@gmail.com', password=PASSWORD,
            role=User.Role.WAREHOUSE_MANAGER)
        self.client.force_authenticate(self.user)

    def tearDown(self):
        cache.clear()

    def verify_email(self):
        self.assertEqual(self.client.post('/api/auth/verify-email/request/').status_code, 200)
        r = self.client.post(
            '/api/auth/verify-email/confirm/', {'code': last_code()}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r

    def test_verify_flow(self):
        me = self.client.get('/api/auth/me/').data
        self.assertTrue(me['needs_verification'])
        r = self.client.post('/api/auth/verify-email/request/')
        self.assertIn('n***@gmail.com', r.data['detail'])
        confirm = self.client.post('/api/auth/verify-email/confirm/', {'code': last_code()}, format='json')
        self.assertEqual(confirm.status_code, 200, confirm.data)
        self.assertTrue(confirm.data['email_verified'])
        self.assertFalse(self.client.get('/api/auth/me/').data['needs_verification'])

    def test_unverified_user_is_blocked_from_the_api(self):
        for url in ['/api/varieties/', '/api/dashboard/', '/api/customers/',
                    '/api/receipts/', '/api/reports/']:
            r = self.client.get(url)
            self.assertEqual(r.status_code, 403, url)
            self.assertEqual(r.data['code'], 'email_not_verified', url)
        # لكن شاشات التأكيد وبياناته شغالة
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 200)
        self.assertEqual(self.client.post('/api/auth/verify-email/request/').status_code, 200)

    def test_unverified_admin_is_blocked_too(self):
        boss = User.objects.create_user(
            'boss', email='boss@gmail.com', password=PASSWORD, role=User.Role.ADMIN)
        self.client.force_authenticate(boss)
        r = self.client.get('/api/users/')
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data['code'], 'email_not_verified')

    def test_verified_user_can_use_the_api(self):
        self.verify_email()
        self.assertEqual(self.client.get('/api/varieties/').status_code, 200)

    def test_user_without_email_is_not_blocked(self):
        phone_only = User.objects.create_user('phoneuser', password=PASSWORD, phone='01112345678')
        self.client.force_authenticate(phone_only)
        self.assertEqual(self.client.get('/api/varieties/').status_code, 200)
        self.assertEqual(self.client.post('/api/auth/verify-email/request/').status_code, 400)

    def test_login_works_but_api_is_locked_until_verified(self):
        self.client.force_authenticate(None)
        login = self.client.post(
            '/api/auth/login/', {'username': 'nancy@gmail.com', 'password': PASSWORD},
            format='json')
        self.assertEqual(login.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login.data["access"]}')
        self.assertTrue(self.client.get('/api/auth/me/').data['needs_verification'])
        self.assertEqual(self.client.get('/api/varieties/').status_code, 403)

    def test_changing_email_locks_again(self):
        self.verify_email()
        r = self.client.patch('/api/auth/me/', {'email': 'new@gmail.com'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['needs_verification'])
        self.assertEqual(self.client.get('/api/varieties/').status_code, 403)

    def test_code_is_bound_to_the_email_it_was_sent_to(self):
        self.client.post('/api/auth/verify-email/request/')
        code = last_code()
        self.client.patch('/api/auth/me/', {'email': 'new@gmail.com'}, format='json')
        r = self.client.post('/api/auth/verify-email/confirm/', {'code': code}, format='json')
        self.assertEqual(r.status_code, 400)


