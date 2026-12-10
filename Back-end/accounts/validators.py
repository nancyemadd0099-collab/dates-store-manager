from django.core.exceptions import ValidationError


class LettersAndDigitsValidator:
    """كلمة المرور لازم فيها حرف واحد على الأقل ورقم واحد على الأقل"""

    def validate(self, password, user=None):
        has_letter = any(ch.isalpha() for ch in password)
        has_digit = any(ch.isdigit() for ch in password)
        if not (has_letter and has_digit):
            raise ValidationError(
                'كلمة المرور لازم تحتوي على حروف وأرقام',
                code='password_no_letters_and_digits',
            )

    def get_help_text(self):
        return 'كلمة المرور لازم تحتوي على حروف وأرقام.'
    