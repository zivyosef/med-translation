// טיפוסים משותפים לכל האפליקציה

export type Lang = "ti" | "am";
export type Status = "draft" | "verified" | "corrected";

export interface Topic {
  id: number;
  name_he: string;
  sort: number;
}

export interface Term {
  id: number;
  topic_id: number;
  he: string;
  en: string;
  aliases: string[];
  en_aliases: string[];
  explain_he: string;
  clinical_context_he: string;
  staff_says: string[];
  patient_says: string[];
  check_understanding: boolean;
  interpreter_note: string;
  cultural_note: string;
}

// מה שמתורגמן רואה (מהתצוגה reader_translations): מאומת, או טיוטת AI עם אזהרה
export interface PublicTranslation {
  id: number;
  term_id: number;
  lang: Lang;
  text: string;
  explain: string;
  clinical_context: string;
  translit_he: string;
  audio_path: string | null;
  cultural_note: string;
  status: Status;
  explain_status: Status; // סטטוס התיקוף של ההגדרה בשפת היעד (explain)
  confidence: "low" | "medium" | "high";
  reviewer_name: string | null;
  reviewed_at: string | null;
}

// מה שמתקף רואה: כולל טיוטות והערות המנסח
export interface Translation extends PublicTranslation {
  drafter_note_he: string;
}

// טפסים מתורגמים: טופס אחד (בעברית), וקובץ PDF לכל שפה
export type FormLang = "he" | Lang;

export interface MedForm {
  id: number;
  title_he: string;
  description_he: string;
  source: string;
  topic_id: number | null;
  sort: number;
}

export interface FormFile {
  id: number;
  form_id: number;
  lang: FormLang;
  file_path: string;
  translated_by: string;
  published: boolean;
  uploaded_at: string;
}
