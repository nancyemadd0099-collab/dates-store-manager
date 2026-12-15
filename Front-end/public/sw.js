// Service Worker بسيط وآمن: بيخلّي المتصفح يقبل تثبيت التطبيق، ومش بيخزّن (cache) أي بيانات
// علشان ما يظهرش أبدًا مخزون أو أرقام قديمة. الحاجة الوحيدة: لو النت قاطع وفتحتي التطبيق، بيظهر رسالة واضحة.
const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Elshafei Dates</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#fbf8f0;color:#2d502e;text-align:center;padding:24px}button{margin-top:16px;padding:10px 22px;border:0;border-radius:10px;background:#2d502e;color:#fff;font-size:16px}</style></head><body><div><h2>لا يوجد اتصال بالإنترنت</h2><p>اتأكد من الاتصال وحاول تاني.</p><button onclick="location.reload()">إعادة المحاولة</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return; // باقي الطلبات (API وغيره) تروح للشبكة مباشرة
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    )
  );
});
