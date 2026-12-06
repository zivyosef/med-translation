// הקלטות הגייה: בחירת פורמט לפי הדפדפן, שם קובץ, וקישור ציבורי להשמעה
import { supabase } from "./supabase";

export const AUDIO_BUCKET = "audio";
export const MAX_SECONDS = 10;

export interface AudioFormat {
  mimeType: string; // מה שמבקשים מ-MediaRecorder
  contentType: string; // מה ששומרים באחסון (בלי codecs)
  ext: "webm" | "m4a";
}

// כרום ואנדרואיד: webm/opus. אייפון (ספארי): mp4
export function pickFormat(): AudioFormat | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
    return { mimeType: "audio/webm;codecs=opus", contentType: "audio/webm", ext: "webm" };
  }
  if (MediaRecorder.isTypeSupported("audio/mp4")) {
    return { mimeType: "audio/mp4", contentType: "audio/mp4", ext: "m4a" };
  }
  return null;
}

// כל הקלטה בשם חדש, כדי שהקלטה מתוקנת לא תיתקע במטמון
export function audioPath(lang: string, termId: number, ext: string): string {
  return `${lang}/${termId}-${Date.now()}.${ext}`;
}

export function audioUrl(path: string): string | null {
  const db = supabase();
  if (!db) return null;
  return db.storage.from(AUDIO_BUCKET).getPublicUrl(path).data.publicUrl;
}
