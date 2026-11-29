// שמירה מקומית בטלפון בלבד (שפה נבחרת, 10 מונחים אחרונים). לא נשלח לשום שרת
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch (err) {
    console.warn("localStorage read failed", key, err);
    return fallback;
  }
}
export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // מצב גלישה פרטית: הבחירה לא תישמר, אבל האפליקציה ממשיכה לעבוד
    console.warn("localStorage write failed", key, err);
  }
}
