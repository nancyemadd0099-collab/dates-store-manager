// قواعد كلمة المرور (نفس قواعد السيرفر): 8 خانات على الأقل + حروف + أرقام
export const PASSWORD_MIN = 8;

export function passwordChecks(pw: string) {
  return {
    length: pw.length >= PASSWORD_MIN,
    letters: /\p{L}/u.test(pw),
    digits: /\p{Nd}/u.test(pw),
  };
}

/** رسالة الخطأ، أو null لو كلمة المرور مطابقة للقواعد */
export function validatePassword(pw: string): string | null {
  if (!pw) return 'اكتب كلمة المرور';
  const c = passwordChecks(pw);
  if (!c.length) return `كلمة المرور لازم تكون ${PASSWORD_MIN} خانات على الأقل`;
  if (!c.letters || !c.digits) return 'كلمة المرور لازم تحتوي على حروف وأرقام';
  return null;
}