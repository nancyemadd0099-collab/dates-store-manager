# الشافعى للتمور: نظام إدارة المخزون

نظام لإدارة مخزن التمور: الوارد (بالريال) وتحويل الكراتين والصادر (بالجنيه) والتحصيلات والتقارير.
الباك اند: Django + DRF + PostgreSQL. الفرونت: React + TypeScript + Vite + Tailwind.

## قواعد العمل
- الماستر = 4 كراتين، والكرتونة الكبيرة 3.5 كجم، والتحويل ينتج كراتين 1 كجم.
- المخزن بيتتبّع لكل دفعة رصيدين: كراتين 3.5 كجم وكراتين 1 كجم.
- المستخدمان (مدير المخزن وشريكه) صلاحياتهم متساوية. الدخول باسم المستخدم، واستعادة كلمة المرور بالإيميل.
- كلمة المرور: 8 خانات على الأقل وفيها حروف وأرقام.

## تشغيل الباك اند
```powershell
cd Back-end
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
# أنشئ ملف .env (انظر .env.example) وأنشئ قاعدة بيانات PostgreSQL بنفس الاسم
python manage.py migrate
python manage.py seed_varieties
python manage.py createsuperuser   # اكتب إيميل صحيح لاستعادة كلمة المرور
python manage.py runserver
```
الاختبارات: `python manage.py test`

## تشغيل الفرونت
```powershell
cd Front-end
npm install
npm run dev      # http://localhost:5173 (والباك اند على 127.0.0.1:8000)
```
الفحص: `npm run typecheck` و`npm run lint` و`npm run build`

## قبل النشر
- `DEBUG=False` و`SECRET_KEY` طويل وعشوائي و`ALLOWED_HOSTS` و`CORS_ALLOWED_ORIGINS` و`CSRF_TRUSTED_ORIGINS`.
- بريد استعادة كلمة المرور: Gmail مع App Password (`EMAIL_HOST_USER` و`EMAIL_HOST_PASSWORD` و`DEFAULT_FROM_EMAIL`)، و`FRONTEND_URL` بالدومين الحقيقي.
- `python manage.py createcachetable` لو `DEBUG=False`.