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

// מה שקורא רגיל רואה: רק תרגום מאומת (מהתצוגה public_translations)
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
  status: Exclude<Status, "draft">;
  reviewer_name: string | null;
  reviewed_at: string | null;
}

// מה שמתקף רואה: כולל טיוטות והערות המנסח
export interface Translation extends Omit<PublicTranslation, "status"> {
  status: Status;
  confidence: "low" | "medium" | "high";
  drafter_note_he: string;
}
