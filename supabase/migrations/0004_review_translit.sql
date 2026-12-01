-- =====================================================================
-- מסך התיקון החדש: המתקף יכול לשמור גם הגייה באותיות עבריות (translit_he).
-- מחליפים את review_translation בגרסה עם פרמטר נוסף. כל השאר זהה ל-0001.
-- להריץ אחרי 0003_reader_drafts.sql
-- =====================================================================

drop function if exists public.review_translation(bigint, text, text, text, text);

create or replace function public.review_translation(
  p_translation_id bigint,
  p_action text,
  p_text text default null,
  p_clinical_context text default null,
  p_cultural_note text default null,
  p_translit_he text default null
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

revoke all on function public.review_translation(bigint, text, text, text, text, text) from public, anon;
grant execute on function public.review_translation(bigint, text, text, text, text, text) to authenticated;
