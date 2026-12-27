// דפי הסבר לטפסי הסכמה (פיילוט). התוכן בקובץ ולא במסד הנתונים, כדי לבדוק את הרעיון בלי מיגרציה.
// הכול טיוטה: ההסבר בעברית ממתין לאישור רופא/אחות, והתרגום ממתין למתורגמן.
import data from "@/data/form_guides.json";
import type { Lang } from "./types";

export type GuideText = Record<"he" | Lang, string>;
export type SectionKey = keyof typeof data.headings;

export interface GuideSection {
  key: SectionKey;
  items: GuideText[];
}

export interface Guide {
  slug: string;
  en: string;
  title: GuideText;
  keywords: string[];
  form: string;
  full?: boolean; // יש תרגום מלא של הטופס (PDF) ב-public/forms-full
  sections: GuideSection[];
}

interface ConsentItem extends GuideText {
  only?: string[]; // מופיע רק בטפסים האלה, לפי מה שכתוב בטופס המקורי
}

export const GUIDE_NOTICE: GuideText = data.notice;
export const GUIDE_HEADINGS: Record<SectionKey, GuideText> = data.headings;

const consent: ConsentItem[] = data.consent;

// "על מה חותמים" כמעט זהה בכל הטפסים, ולכן כתוב ומתורגם פעם אחת
export const GUIDES: Guide[] = data.guides.map((g) => ({
  ...g,
  sections: [
    ...(g.sections as GuideSection[]),
    { key: "consent", items: consent.filter((c) => !c.only || c.only.includes(g.slug)) },
  ],
}));

export function findGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

// נוצר מ-data/forms_full על ידי scripts/make_form_pdf.mjs
export function fullFormUrl(slug: string, lang: Lang): string {
  return `/forms-full/${slug}-${lang}.pdf`;
}
