-- =====================================================================
-- הקלטת הגייה: מתקף מקליט את המונח בשפת היעד, וכל המתורגמנים יכולים להשמיע.
-- - מקום אחסון ציבורי לקריאה בשם audio. רק מתקפים מעלים או מוחקים.
-- - הקישור בין התרגום להקלטה נשמר רק דרך set_translation_audio, שכותבת גם ליומן,
--   בדיוק כמו review_translation. ההקלטה לא משנה את סטטוס התרגום.
-- - כל הקלטה נשמרת בשם חדש: {lang}/{term_id}-{זמן}.webm (או .m4a מאייפון),
--   כדי שהקלטה חדשה לא תיתקע במטמון של הדפדפן או של Supabase.
-- להריץ אחרי 0004_review_translit.sql (אפשר להריץ שוב בלי נזק)
-- =====================================================================

-- ---------- מקום האחסון ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', true, 1048576, array['audio/webm', 'audio/mp4'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- כל אחד יכול להשמיע דרך הקישור הציבורי. כתיבה ומחיקה: רק מתקפים, ורק בתיקייה של ti או am
drop policy if exists "audio validators read" on storage.objects;
create policy "audio validators read" on storage.objects
  for select to authenticated
  using (bucket_id = 'audio' and public.is_validator());

drop policy if exists "audio validators upload" on storage.objects;
create policy "audio validators upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'audio' and public.is_validator()
              and name ~ '^(ti|am)/[0-9]+-[0-9]+\.(webm|m4a)$');

drop policy if exists "audio validators delete" on storage.objects;
create policy "audio validators delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'audio' and public.is_validator());

-- ---------- יומן: סוג פעולה חדש "audio" ----------
alter table public.translation_reviews drop constraint if exists translation_reviews_action_check;
alter table public.translation_reviews add constraint translation_reviews_action_check
  check (action in ('approve', 'correct', 'audio'));

-- ---------- קישור הקלטה לתרגום (או הסרה עם null) ----------
create or replace function public.set_translation_audio(
  p_translation_id bigint,
  p_audio_path text
) returns public.translations
language plpgsql security definer set search_path = public as $$
declare
  v_before public.translations;
  v_after public.translations;
begin
  if not public.is_validator() then
    raise exception 'not a validator';
  end if;

  select * into v_before from public.translations where id = p_translation_id for update;
  if not found then
    raise exception 'translation not found';
  end if;

  if p_audio_path is not null then
    -- הקובץ חייב להיות של אותו מונח ואותה שפה, וחייב להיות קיים באחסון
    if p_audio_path !~ ('^' || v_before.lang || '/' || v_before.term_id || '-[0-9]+\.(webm|m4a)$') then
      raise exception 'audio path does not match this translation';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'audio' and name = p_audio_path) then
      raise exception 'audio file not found';
    end if;
  end if;

  update public.translations set audio_path = p_audio_path
  where id = p_translation_id
  returning * into v_after;

  insert into public.translation_reviews (translation_id, reviewer, action, before, after)
  values (p_translation_id, auth.uid(), 'audio', to_jsonb(v_before), to_jsonb(v_after));

  return v_after;
end $$;

revoke all on function public.set_translation_audio(bigint, text) from public, anon;
grant execute on function public.set_translation_audio(bigint, text) to authenticated;
