const ACCESS_KEY = "dsm_access";
const REFRESH_KEY = "dsm_refresh";

// التوكن محفوظ في أنهي مخزن؟ (حسب اختيار "تذكّرني" وقت الدخول)
function storageHoldingRefresh(): Storage | null {
  if (localStorage.getItem(REFRESH_KEY)) return localStorage;
  if (sessionStorage.getItem(REFRESH_KEY)) return sessionStorage;
  return null;
}

function clearTokens() {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem(ACCESS_KEY);
    storage.removeItem(REFRESH_KEY);
  }
}

export const tokenStore = {
  getAccess: () =>
    localStorage.getItem(ACCESS_KEY) ?? sessionStorage.getItem(ACCESS_KEY),
  getRefresh: () =>
    localStorage.getItem(REFRESH_KEY) ?? sessionStorage.getItem(REFRESH_KEY),
  hasTokens: () => storageHoldingRefresh() !== null,

  /** حفظ التوكنين بعد الدخول: remember=true ← localStorage، وإلا sessionStorage */
  set(access: string, refresh: string, remember: boolean) {
    clearTokens();
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(ACCESS_KEY, access);
    storage.setItem(REFRESH_KEY, refresh);
  },

  /** بعد تجديد التوكن: بنحدّث الـ access في نفس المخزن اللي فيه الـ refresh */
  setAccess(access: string) {
    (storageHoldingRefresh() ?? sessionStorage).setItem(ACCESS_KEY, access);
  },

  clear: clearTokens,
};



