from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework.test import APITestCase

from .models import User


class PasswordRuleTests(APITestCase):

    def setUp(self):
        self.user = User.objects.create_user('nancy', email='nancy@gmail.com', password='Dates#2026x')
        self.other = User.objects.create_user('saad', email='saad@gmail.com', password='Dates#2026x')
        self.client.force_authenticate(self.user)

    def messages(self, password):
        try:
            validate_password(password)
        except ValidationError as e:
            return e.messages
        return []

    def test_letters_and_digits_are_accepted(self):
        for pw in ['Tamr2026Box', 'nakheel9876', 'كلمة12345']:
            self.assertEqual(self.messages(pw), [], pw)

    def test_digits_only_is_rejected(self):
        self.assertTrue(self.messages('12345678'))

    def test_letters_only_is_rejected(self):
        self.assertTrue(any('أرقام' in m for m in self.messages('TamrBoxNice')))

    def test_short_is_rejected(self):
        self.assertTrue(self.messages('ab12'))

    def test_api_enforces_the_rules(self):
        url = f'/api/users/{self.other.id}/set-password/'
        weak = self.client.post(
            url, {'new_password': 'TamrBoxNice', 'confirm_password': 'TamrBoxNice'}, format='json')
        self.assertEqual(weak.status_code, 400)
        ok = self.client.post(
            url, {'new_password': 'Tamr2026Box', 'confirm_password': 'Tamr2026Box'}, format='json')
        self.assertEqual(ok.status_code, 200, ok.data)

    def test_new_user_needs_a_strong_password(self):
        r = self.client.post('/api/users/', {
            'username': 'mona', 'email': 'mona@gmail.com', 'password': 'TamrBoxNice'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertFalse(User.objects.filter(username='mona').exists())
        