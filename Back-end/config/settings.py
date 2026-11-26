
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / '.env')


def env_bool(name, default=False):
    """بيقرأ قيمة True/False من .env"""
    return os.getenv(name, str(default)).strip().lower() in ('1', 'true', 'yes', 'on')


def env_list(name, default=''):
    """بيقرأ قايمة مفصولة بفواصل: a.com,b.com ← ['a.com', 'b.com']"""
    return [item.strip() for item in os.getenv(name, default).split(',') if item.strip()]


# ======================================================================
# أساسيات
# ======================================================================
SECRET_KEY = os.getenv('SECRET_KEY')
if not SECRET_KEY:
    raise RuntimeError('SECRET_KEY غير موجود في ملف .env')

# الافتراضي False (الأمان أولًا): لو ملف .env نسي يحدد DEBUG مش هيتفتح وضع التطوير بالغلط
DEBUG = env_bool('DEBUG', False)
ALLOWED_HOSTS = env_list('ALLOWED_HOSTS', 'localhost,127.0.0.1')
CSRF_TRUSTED_ORIGINS = env_list('CSRF_TRUSTED_ORIGINS')

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # مكتبات خارجية
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'django_filters',

    # تطبيقاتنا
    'accounts',
    'inventory',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

# ======================================================================
# قاعدة البيانات
# ======================================================================
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.getenv('DB_NAME'),
        'USER': os.getenv('DB_USER'),
        'PASSWORD': os.getenv('DB_PASSWORD'),
        'HOST': os.getenv('DB_HOST', 'localhost'),
        'PORT': os.getenv('DB_PORT', '5432'),
        # يخلي الاتصال بالداتابيز مفتوح N ثانية بدل ما يتفتح ويتقفل مع كل طلب (أسرع)
        'CONN_MAX_AGE': int(os.getenv('DB_CONN_MAX_AGE', '0')),
    }
}

# الكاش بيستخدمه نظام حماية الدخول (Throttling) لعدّ المحاولات.
# التطوير: كاش في الذاكرة. الإنتاج: كاش في الداتابيز (مشترك بين كل عمليات gunicorn)
if DEBUG:
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.db.DatabaseCache',
            'LOCATION': 'django_cache',   # بيتعمل بأمر createcachetable
        }
    }

# ======================================================================
# المستخدمون واللغة
# ======================================================================
AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'ar'
TIME_ZONE = 'Africa/Cairo'
USE_I18N = True
USE_TZ = True

# ======================================================================
# الملفات الثابتة (CSS) والمرفوعة (الشعار)
# ======================================================================
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'   # collectstatic بيجمّع الملفات هنا
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    # WhiteNoise: بيقدّم الملفات الثابتة مضغوطة من جوه Django
    'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedStaticFilesStorage'},
}

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ======================================================================
# الـ API
# ======================================================================
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'accounts.permissions.IsVerifiedUser',
    ),
    'DEFAULT_PAGINATION_CLASS': 'config.pagination.StandardPagination',
    'DEFAULT_THROTTLE_CLASSES': (
        'rest_framework.throttling.UserRateThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'user': '5000/hour',
        'login': '5/minute',
        'otp': '10/hour',
    },
        'DEFAULT_THROTTLE_RATES': {
        'user': '5000/hour',
        'login': '5/minute',
        'otp': '10/hour',          # طلب الكود
        'otp_verify': '30/hour',   # فحص الكود وكلمة المرور الجديدة
    },
    # عدد الـ proxies اللي قدام Django (Nginx = 1). مهم لحماية الدخول (اشرح تحت)
    'NUM_PROXIES': int(os.getenv('NUM_PROXIES', '0')),
}

if not DEBUG:
    # في الإنتاج: JSON بس (من غير صفحة Browsable API الـ HTML)
    REST_FRAMEWORK['DEFAULT_RENDERER_CLASSES'] = (
        'rest_framework.renderers.JSONRenderer',
    )

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'UPDATE_LAST_LOGIN': True,
}

# العناوين المسموح لها تكلم الـ API من متصفح (لو الفرونت على دومين تاني)
CORS_ALLOWED_ORIGINS = env_list(
    'CORS_ALLOWED_ORIGINS', 'http://localhost:5173,http://localhost:3000')

# ======================================================================
# الأمان (بيتفعّل في الإنتاج بس)
# ======================================================================
if not DEBUG:
    # Nginx بيبعت الهيدر ده عشان Django يعرف إن الطلب الأصلي كان HTTPS
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = env_bool('SECURE_SSL_REDIRECT', True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = int(os.getenv('HSTS_SECONDS', '3600'))

# ======================================================================
# السجلات (اللوج): بتطلع في الـ console، وعلى السيرفر systemd بيحفظها
# ======================================================================
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'simple': {'format': '{asctime} {levelname} {name}: {message}', 'style': '{'},
    },
    'handlers': {
        'console': {'class': 'logging.StreamHandler', 'formatter': 'simple'},
    },
    'root': {'handlers': ['console'], 'level': os.getenv('LOG_LEVEL', 'INFO')},
}

# ======================================================================
# تسجيل الدخول برقم الهاتف أو البريد أو اسم المستخدم
# ======================================================================
AUTHENTICATION_BACKENDS = ['accounts.backends.IdentifierBackend']
# الدولة اللي بتتفسّر بيها الأرقام المحلية (بدون +كود الدولة)
PHONE_DEFAULT_REGION = os.getenv('PHONE_DEFAULT_REGION', 'EG')



# ======================================================================
# البريد الإلكتروني (أكواد التأكيد واستعادة كلمة المرور)
# ======================================================================
# التطوير: الرسايل بتتطبع في الـ Terminal. الإنتاج: Gmail SMTP
EMAIL_BACKEND = os.getenv(
    'EMAIL_BACKEND',
    'django.core.mail.backends.console.EmailBackend' if DEBUG
    else 'django.core.mail.backends.smtp.EmailBackend',
)
EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_USE_TLS = env_bool('EMAIL_USE_TLS', True)
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
EMAIL_TIMEOUT = 10   # ثواني: لو Gmail مردّش مبنعلّقش الطلب
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', EMAIL_HOST_USER or 'noreply@localhost')
SITE_NAME = os.getenv('SITE_NAME', 'مخزن التمور')

# صلاحية توكن كلمة المرور الجديدة (بعد ما الكود يتأكد): 10 دقايق
PASSWORD_RESET_TIMEOUT = 600

