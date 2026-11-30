-- =====================================================================
-- החלטה של מנהלת הפרויקט (30.11.2026): עד שהתיקוף יסתיים, מתורגמנים רואים גם את
-- טיוטת ה-AI, עם אזהרה צהובה ברורה שהיא לא אומתה.
-- התצוגה public_translations נשארת "מאומת בלבד" (לשימוש עתידי, למשל מצב מטופלים).
-- להריץ אחרי 0002_grants.sql
-- =====================================================================

create or replace view public.reader_translations
with (security_invoker = false) as
  select id, term_id, lang, text, explain, clinical_context, translit_he, cultural_note,
         audio_path, status, confidence, reviewer_name, reviewed_at
  from public.translations;
  -- בכוונה בלי drafter_note_he: הערות המנסח הן למתקפים בלבד

grant select on public.reader_translations to anon, authenticated;
