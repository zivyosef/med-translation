-- =====================================================================
-- החלטת מנהלת הפרויקט (13.12.2026): בכרטיס המונח, במקום "הקשר קליני", מוצגת הגדרה מורחבת
-- של המונח: בעברית (terms.explain_he) ובשפת היעד (translations.explain).
-- להגדרה בשפת היעד יש סטטוס תיקוף משלה (explain_status), כדי שהגדרת AI חדשה
-- לא תוצג כמאומתת רק כי תרגום המונח עצמו כבר אומת.
-- review_translation: "אישור" מאשר גם את ההגדרה, "תיקון" יכול לתקן גם אותה.
-- להריץ אחרי 0006_forms.sql (אפשר להריץ שוב בלי נזק)
-- =====================================================================

alter table public.translations
  add column if not exists explain_status text not null default 'draft'
  check (explain_status in ('draft', 'verified', 'corrected'));

-- התצוגות. create or replace מרשה לשנות ביטוי של עמודה קיימת, ולהוסיף עמודות רק בסוף
create or replace view public.public_translations
with (security_invoker = false) as
  select id, term_id, lang, text,
         -- "מאומת בלבד" גם להגדרה: הגדרה שעוד לא אומתה לא יוצאת מכאן
         case when explain_status = 'draft' then '' else explain end as explain,
         clinical_context, translit_he, cultural_note,
         audio_path, status, reviewer_name, reviewed_at
  from public.translations
  where status in ('verified', 'corrected');

create or replace view public.reader_translations
with (security_invoker = false) as
  select id, term_id, lang, text, explain, clinical_context, translit_he, cultural_note,
         audio_path, status, confidence, reviewer_name, reviewed_at, explain_status
  from public.translations;

grant select on public.public_translations, public.reader_translations to anon, authenticated;

drop function if exists public.review_translation(bigint, text, text, text, text, text);

create or replace function public.review_translation(
  p_translation_id bigint,
  p_action text,
  p_text text default null,
  p_clinical_context text default null,
  p_cultural_note text default null,
  p_translit_he text default null,
  p_explain text default null
) returns public.translations
language plpgsql security definer set search_path = public as $$
declare
  v_before public.translations;
  v_after public.translations;
  v_name text;
begin
  if not public.is_validator() then
    raise exception 'not a validator';
  end if;
  if p_action not in ('approve', 'correct') then
    raise exception 'bad action';
  end if;
  if p_action = 'correct' and coalesce(btrim(p_text), '') = '' then
    raise exception 'corrected text is required';
  end if;

  select * into v_before from public.translations where id = p_translation_id for update;
  if not found then
    raise exception 'translation not found';
  end if;

  select display_name into v_name from public.profiles where id = auth.uid();

  update public.translations set
    text = case when p_action = 'correct' then btrim(p_text) else text end,
    clinical_context = case when p_action = 'correct' and p_clinical_context is not null
                            then btrim(p_clinical_context) else clinical_context end,
    explain = case when p_action = 'correct' and p_explain is not null
                   then btrim(p_explain) else explain end,
    -- אישור מאשר את ההגדרה כמו שהיא. תיקון: "תוקן" אם ההגדרה השתנתה, אחרת "אומת"
    explain_status = case
      when p_action = 'approve' then 'verified'
      when p_explain is not null and btrim(p_explain) <> explain then 'corrected'
      else 'verified' end,
    cultural_note = coalesce(nullif(btrim(p_cultural_note), ''), cultural_note),
    translit_he = coalesce(nullif(btrim(p_translit_he), ''), translit_he),
    status = case when p_action = 'approve' then 'verified' else 'corrected' end,
    reviewed_by = auth.uid(),
    reviewer_name = v_name,
    reviewed_at = now()
  where id = p_translation_id
  returning * into v_after;

  insert into public.translation_reviews (translation_id, reviewer, action, before, after)
  values (p_translation_id, auth.uid(), p_action, to_jsonb(v_before), to_jsonb(v_after));

  return v_after;
end $$;

revoke all on function public.review_translation(bigint, text, text, text, text, text, text) from public, anon;
grant execute on function public.review_translation(bigint, text, text, text, text, text, text) to authenticated;
