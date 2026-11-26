import phonenumbers
from django.conf import settings

# بنحوّل الأرقام العربية (٠١٢) والفارسية (۰۱۲) لأرقام إنجليزي قبل التحليل
_DIGITS = str.maketrans('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')


def normalize_phone(raw):
    """
    بيحوّل أي صيغة رقم للصيغة الدولية الموحّدة (+201001234567).
    بيرجّع None لو مش رقم هاتف صحيح.
    """
    if not raw:
        return None
    text = str(raw).translate(_DIGITS).strip()
    # الرقم مفيهوش حروف وفيه 7 أرقام على الأقل (يمنع تفسير اسم مستخدم كرقم)
    if any(ch.isalpha() for ch in text) or sum(ch.isdigit() for ch in text) < 7:
        return None
    try:
        number = phonenumbers.parse(text, settings.PHONE_DEFAULT_REGION)
    except phonenumbers.NumberParseException:
        return None
    if not phonenumbers.is_valid_number(number):
        return None
    return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)




