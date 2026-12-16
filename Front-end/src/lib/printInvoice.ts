/** بيطبع الفاتورة بس: بيخفي باقي الصفحة وقت الطباعة وبيشيل الإخفاء بعدها */
export function printInvoice() {
  const cls = 'printing-invoice';
  const cleanup = () => {
    document.body.classList.remove(cls);
    window.removeEventListener('afterprint', cleanup);
  };
  document.body.classList.add(cls);
  window.addEventListener('afterprint', cleanup);
  window.print();
}
