import re
from datetime import timedelta

from django.core import mail
from django.core.cache import cache
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from .models import ActivityLog, User

PASSWORD = 'Dates#2026x'
NEW_PASSWORD = 'NewPass#2026x'


class AuthBase(APITestCase):

    def setUp(self):
        cache.clear()  # نمسح عدّاد الحماية عشان الاختبارات متتأثرش ببعض
        self.user = User.objects.create_user('nancy', email='nancy@gmail.com', password=PASSWORD)
        self.partner = User.objects.create_user('saad', email='saad@gmail.com', password=PASSWORD)

    def tearDown(self):
        cache.clear()

    def login(self, username='nancy', password=PASSWORD, **extra):
        return self.client.post(
            '/api/auth/login/', {'username': username, 'password': password, **extra},
            format='json')


class LoginTests(AuthBase):

    def test_login_returns_working_tokens(self):
        r = self.login()
        self.assertEqual(r.status_code, 200, r.data)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {r.data["access"]}')
        me = self.client.get('/api/auth/me/')
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data['username'], 'nancy')

    def test_username_is_case_insensitive(self):
        self.assertEqual(self.login('NANCY').status_code, 200)

    def test_wrong_password_and_unknown_user(self):
        self.assertEqual(self.login(password='غلط').status_code, 401)
        self.assertEqual(self.login('nobody').status_code, 401)

    def test_inactive_user_cannot_login(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.login().status_code, 401)

    def test_email_is_not_a_login_name(self):
        self.assertEqual(self.login('nancy@gmail.com').status_code, 401)

    def test_login_is_throttled(self):
        codes = [self.login(password='غلط').status_code for _ in range(6)]
        self.assertEqual(codes[:5], [401] * 5)   # 5 محاولات: بيانات غلط
        self.assertEqual(codes[5], 429)          # السادسة: ممنوع مؤقتًا

    def test_remember_me_controls_session_length(self):
        def lifetime(refresh):
            token = RefreshToken(refresh)
            return token['exp'] - token['iat']

        default = self.login().data['refresh']
        short = self.login(remember=False).data['refresh']
        long = self.login(remember=True).data['refresh']
        self.assertEqual(lifetime(default), timedelta(days=1).total_seconds())
        self.assertEqual(lifetime(short), timedelta(days=1).total_seconds())
        self.assertEqual(lifetime(long), timedelta(days=30).total_seconds())


class ProfileTests(AuthBase):

    def test_me_requires_login(self):
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)

    def test_me_returns_data(self):
        self.client.force_authenticate(self.user)
        r = self.client.get('/api/auth/me/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data['username'], r.data['email']), ('nancy', 'nancy@gmail.com'))
        self.assertNotIn('password', r.data)

    def test_update_profile(self):
        self.client.force_authenticate(self.user)
        r = self.client.patch(
            '/api/auth/me/', {'display_name': 'نانسي', 'email': 'New@Gmail.com'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['display_name'], r.data['email']), ('نانسي', 'new@gmail.com'))

    def test_duplicate_email_rejected(self):
        self.client.force_authenticate(self.user)
        r = self.client.patch('/api/auth/me/', {'email': 'SAAD@gmail.com'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_change_password(self):
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/auth/change-password/', {
            'old_password': PASSWORD, 'new_password': NEW_PASSWORD,
            'confirm_password': NEW_PASSWORD}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.login(password=NEW_PASSWORD).status_code, 200)
        self.assertEqual(self.login(password=PASSWORD).status_code, 401)

    def test_change_password_wrong_old(self):
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/auth/change-password/', {
            'old_password': 'غلط', 'new_password': NEW_PASSWORD,
            'confirm_password': NEW_PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_change_password_mismatch(self):
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/auth/change-password/', {
            'old_password': PASSWORD, 'new_password': NEW_PASSWORD,
            'confirm_password': 'Other#2026x'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_change_password_weak(self):
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/auth/change-password/', {
            'old_password': PASSWORD, 'new_password': '12345678',
            'confirm_password': '12345678'}, format='json')
        self.assertEqual(r.status_code, 400)


class UserManagementTests(AuthBase):

    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.user)

    def new_user(self, **extra):
        return self.client.post('/api/users/', {
            'username': 'Mona', 'email': 'Mona@Gmail.com', 'display_name': 'منى',
            'password': PASSWORD, **extra}, format='json')

    def test_anonymous_cannot_list_users(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/users/').status_code, 401)

    def test_list_users(self):
        r = self.client.get('/api/users/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 2)

    def test_create_user_never_returns_password(self):
        r = self.new_user()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('password', r.data)
        self.assertEqual((r.data['username'], r.data['email']), ('mona', 'mona@gmail.com'))
        self.client.force_authenticate(None)
        self.assertEqual(self.login('mona').status_code, 200)

    def test_email_and_password_are_required(self):
        r = self.client.post('/api/users/', {
            'username': 'mona', 'password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)
        r = self.client.post('/api/users/', {
            'username': 'mona', 'email': 'mona@gmail.com'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_duplicates_rejected(self):
        self.assertEqual(self.new_user().status_code, 201)
        self.assertEqual(self.new_user(email='other@gmail.com', username='MONA').status_code, 400)
        self.assertEqual(self.new_user(username='mona2').status_code, 400)   # نفس الإيميل

    def test_weak_password_rejected(self):
        r = self.new_user(password='12345678')
        self.assertEqual(r.status_code, 400)
        self.assertFalse(User.objects.filter(username='mona').exists())

    def test_edit_other_user(self):
        r = self.client.patch(
            f'/api/users/{self.partner.id}/', {'display_name': 'سعد'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['display_name'], 'سعد')

    def test_password_cannot_be_changed_by_patch(self):
        r = self.client.patch(
            f'/api/users/{self.partner.id}/', {'password': NEW_PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_deactivate_rules(self):
        own = self.client.patch(
            f'/api/users/{self.user.id}/', {'is_active': False}, format='json')
        self.assertEqual(own.status_code, 400)                    # مينفعش تعطّلي نفسك
        other = self.client.patch(
            f'/api/users/{self.partner.id}/', {'is_active': False}, format='json')
        self.assertEqual(other.status_code, 200, other.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.login('saad').status_code, 401)     # المعطّل مبيدخلش

    def test_set_password_for_another_user(self):
        url = f'/api/users/{self.partner.id}/set-password/'
        ok = self.client.post(
            url, {'new_password': NEW_PASSWORD, 'confirm_password': NEW_PASSWORD}, format='json')
        self.assertEqual(ok.status_code, 200, ok.data)
        bad = self.client.post(
            url, {'new_password': NEW_PASSWORD, 'confirm_password': 'x'}, format='json')
        self.assertEqual(bad.status_code, 400)
        weak = self.client.post(
            url, {'new_password': '12345678', 'confirm_password': '12345678'}, format='json')
        self.assertEqual(weak.status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.login('saad', NEW_PASSWORD).status_code, 200)

    def test_users_cannot_be_deleted(self):
        self.assertEqual(self.client.delete(f'/api/users/{self.partner.id}/').status_code, 405)

    def test_activity_is_logged(self):
        self.new_user()
        self.assertTrue(ActivityLog.objects.filter(kind='user', action='create').exists())
        self.assertEqual(self.client.get('/api/activity/').status_code, 200)


class PasswordResetTests(AuthBase):

    def request_reset(self, email='nancy@gmail.com'):
        return self.client.post(
            '/api/auth/password-reset/request/', {'email': email}, format='json')

    def confirm(self, uid, token, password=NEW_PASSWORD, confirm=None):
        return self.client.post('/api/auth/password-reset/confirm/', {
            'uid': uid, 'token': token,
            'new_password': password, 'confirm_password': confirm or password,
        }, format='json')

    def link_parts(self):
        match = re.search(r'uid=([\w-]+)&token=([\w-]+)', mail.outbox[-1].body)
        return match.group(1), match.group(2)

    def test_request_sends_link_by_email(self):
        self.assertEqual(self.request_reset().status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['nancy@gmail.com'])
        self.assertIn('/reset-password?uid=', mail.outbox[0].body)

    def test_unknown_email_gets_same_answer(self):
        unknown = self.request_reset('nobody@gmail.com')
        known = self.request_reset()
        self.assertEqual(unknown.status_code, known.status_code)
        self.assertEqual(unknown.data, known.data)
        self.assertEqual(len(mail.outbox), 1)          # اتبعت للموجود بس

    def test_inactive_user_gets_no_email(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.request_reset().status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_full_flow(self):
        self.request_reset()
        uid, token = self.link_parts()
        r = self.confirm(uid, token)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.login(password=NEW_PASSWORD).status_code, 200)
        self.assertEqual(self.login(password=PASSWORD).status_code, 401)
        # الرابط بيتستخدم مرة واحدة
        self.assertEqual(self.confirm(uid, token, 'Another#2026x').status_code, 400)

    def test_weak_password_keeps_link_valid(self):
        self.request_reset()
        uid, token = self.link_parts()
        self.assertEqual(self.confirm(uid, token, password='12345678').status_code, 400)
        self.assertEqual(self.confirm(uid, token).status_code, 200)    # نفس الرابط لسه شغال

    def test_mismatched_passwords(self):
        self.request_reset()
        uid, token = self.link_parts()
        self.assertEqual(self.confirm(uid, token, confirm='Other#2026x').status_code, 400)

    def test_tampered_link_rejected(self):
        self.request_reset()
        uid, token = self.link_parts()
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode
        other_uid = urlsafe_base64_encode(force_bytes(self.partner.pk))
        self.assertEqual(self.confirm(uid, token + 'x').status_code, 400)
        self.assertEqual(self.confirm(other_uid, token).status_code, 400)
        self.assertEqual(self.confirm('###', token).status_code, 400)

    def test_link_expires(self):
        self.request_reset()
        uid, token = self.link_parts()
        with self.settings(PASSWORD_RESET_TIMEOUT=-1):
            self.assertEqual(self.confirm(uid, token).status_code, 400)

    def test_request_is_throttled(self):
        codes = [self.request_reset('nobody@gmail.com').status_code for _ in range(6)]
        self.assertEqual(codes[:5], [200] * 5)
        self.assertEqual(codes[5], 429)
