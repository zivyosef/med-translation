// טפסים מתורגמים: טעינה, נתיב קובץ וקישור ציבורי
import { supabase } from "./supabase";
import type { FormFile, FormLang, MedForm } from "./types";

export const FORMS_BUCKET = "forms";
export const MAX_FORM_BYTES = 10 * 1024 * 1024;
export const FORM_LANGS: FormLang[] = ["he", "ti", "am"];

// שם חדש לכל העלאה, כדי שגרסה מתוקנת לא תיתקע במטמון
export function formPath(formId: number, lang: FormLang): string {
  return `${formId}/${lang}-${Date.now()}.pdf`;
}

export function formUrl(path: string): string | null {
  const db = supabase();
  if (!db) return null;
  return db.storage.from(FORMS_BUCKET).getPublicUrl(path).data.publicUrl;
}

// RLS קובעת מה חוזר: לכולם רק קבצים שפורסמו, ל-admin גם טיוטות
export async function loadForms(): Promise<{ forms: MedForm[]; files: FormFile[] }> {
  const db = supabase();
  if (!db) return { forms: [], files: [] };
  const [f, ff] = await Promise.all([
    db.from("forms").select("id, title_he, description_he, source, topic_id, sort").order("sort").order("title_he"),
    db.from("form_files").select("id, form_id, lang, file_path, translated_by, published, uploaded_at"),
  ]);
  if (f.error) throw f.error;
  if (ff.error) throw ff.error;
  return { forms: f.data as MedForm[], files: ff.data as FormFile[] };
}
