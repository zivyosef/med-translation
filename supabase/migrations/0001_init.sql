-- =====================================================================
-- מילון רפואי למתורגמנים: מבנה מסד הנתונים, הרשאות (RLS) ופונקציית תיקוף
-- להריץ פעם אחת ב-Supabase: SQL Editor > New query > להדביק > Run
-- =====================================================================

-- ---------- טבלאות ----------

-- נושאי הקורס
create table if not exists public.topics (
  id smallint primary key,
  slug text not null default '',
  name_he text not null,
  sort smallint not null default 0
);

-- מונחים בעברית (התוכן העברי, לא עובר תיקוף בשפות היעד)
create table if not exists public.terms (
  id integer primary key,
  topic_id smallint not null references public.topics(id),
  he text not null,
  en text not null default '',
  aliases text[] not null default '{}',
  en_aliases text[] not null default '{}',   -- קיצורים באנגלית: ER, ICU, IV
  explain_he text not null default '',
  clinical_context_he text not null default '',
  staff_says text[] not null default '{}',
  patient_says text[] not null default '{}',
  check_understanding boolean not null default false,
  interpreter_note text not null default '',
  cultural_note text not null default '',
  created_at timestamptz not null default now()
);

-- תרגום לכל מונח ולכל שפה (טיגרית / אמהרית), עם סטטוס תיקוף
create table if not exists public.translations (
  id bigint generated always as identity primary key,
  term_id integer not null references public.terms(id) on delete cascade,
  lang text not null check (lang in ('ti', 'am')),
  text text not null,
  explain text not null default '',          -- הסבר פשוט בשפת היעד (למצב מטופלים בהמשך)
  clinical_context text not null default '',
  translit_he text not null default '',      -- הגייה באותיות עבריות
  audio_path text,                           -- הקלטה של מתקף (בשלב הבא)
  cultural_note text not null default '',
  status text not null default 'draft' check (status in ('draft', 'verified', 'corrected')),
  confidence text not null default 'low' check (confidence in ('low', 'medium', 'high')),
  drafter_note_he text not null default '',
  reviewed_by uuid references auth.users(id),
  reviewer_name text,
  reviewed_at timestamptz,
  unique (term_id, lang)
);

-- יומן תיקופים: כל אישור או תיקון נרשם כשורה חדשה, ולא נמחק
create table if not exists public.translation_reviews (
  id bigint generated always as identity primary key,
  translation_id bigint not null references public.translations(id) on delete cascade,
  reviewer uuid not null references auth.users(id),
  action text not null check (action in ('approve', 'correct')),
  before jsonb not null,
  after jsonb not null,
  created_at timestamptz not null default now()
);

-- פרופיל של מי שנכנס עם מייל. רק role = validator או admin יכולים לתקף
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role text not null default 'pending' check (role in ('pending', 'validator', 'admin'))
);

-- כל משתמש חדש מקבל פרופיל "ממתין". מנהלת הפרויקט מעלה אותו ל-validator
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- האם המשתמש הנוכחי מתקף?
create or replace function public.is_validator()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('validator', 'admin')
  );
$$;

-- ---------- תצוגה ציבורית: רק תרגומים מאומתים ----------
-- כל מי שמשתמש באפליקציה קורא רק מכאן. טיוטות לא יוצאות מהשרת.
create or replace view public.public_translations
with (security_invoker = false) as
  select id, term_id, lang, text, explain, clinical_context, translit_he, cultural_note,
         audio_path, status, reviewer_name, reviewed_at
  from public.translations
  where status in ('verified', 'corrected');

-- ---------- RLS ----------
alter table public.topics enable row level security;
alter table public.terms enable row level security;
alter table public.translations enable row level security;
alter table public.translation_reviews enable row level security;
alter table public.profiles enable row level security;

-- נושאים ומונחים בעברית: כולם קוראים, אף אחד לא כותב מהאפליקציה
drop policy if exists "topics read" on public.topics;
create policy "topics read" on public.topics for select using (true);
drop policy if exists "terms read" on public.terms;
create policy "terms read" on public.terms for select using (true);

-- הוספה, עריכה ומחיקה של מונחים: רק admin
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
drop policy if exists "terms admin write" on public.terms;
create policy "terms admin write" on public.terms
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "topics admin write" on public.topics;
create policy "topics admin write" on public.topics
  for all using (public.is_admin()) with check (public.is_admin());

-- תרגומים (כולל טיוטות): רק מתקפים קוראים.
-- אין מדיניות update/insert בכלל: השינוי היחיד האפשרי הוא דרך review_translation,
-- שהיא security definer, כך שאי אפשר לשנות תרגום בלי שתיכתב שורה ביומן
drop policy if exists "translations validators read" on public.translations;
create policy "translations validators read" on public.translations
  for select using (public.is_validator());

-- יומן תיקופים: רק מתקפים קוראים
drop policy if exists "reviews validators read" on public.translation_reviews;
create policy "reviews validators read" on public.translation_reviews
  for select using (public.is_validator());

-- פרופיל: כל משתמש קורא את הפרופיל שלו בלבד, ויכול לעדכן רק את השם
drop policy if exists "profile self read" on public.profiles;
create policy "profile self read" on public.profiles
  for select using (id = auth.uid());

-- התצוגה הציבורית פתוחה לקריאה לכולם
grant select on public.public_translations to anon, authenticated;

-- ---------- פונקציית תיקוף ----------
-- אישור או תיקון, וכתיבה ליומן באותה פעולה, כך שאי אפשר לדלג על היומן
create or replace function public.review_translation(
  p_translation_id bigint,
  p_action text,
  p_text text default null,
  p_clinical_context text default null,
  p_cultural_note text default null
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

revoke all on function public.review_translation(bigint, text, text, text, text) from public, anon;
grant execute on function public.review_translation(bigint, text, text, text, text) to authenticated;

-- מאפשר למשתמש מחובר לראות את התפקיד שלו
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anonymous');
$$;
grant execute on function public.my_role() to anon, authenticated;
