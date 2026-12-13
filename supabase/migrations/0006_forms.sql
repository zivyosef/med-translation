-- =====================================================================
-- טפסים רפואיים מתורגמים.
-- - forms: הטופס עצמו (שם בעברית, תיאור, מקור, נושא).
-- - form_files: קובץ PDF אחד לכל טופס ולכל שפה (he = המקור, ti, am).
-- - כולם קוראים טפסים וקבצים שפורסמו. רק admin מעלה, מפרסם או מוחק.
-- - הקבצים במקום אחסון ציבורי בשם forms, בנתיב {form_id}/{lang}-{זמן}.pdf.
--   שם חדש לכל העלאה, כדי שגרסה מתוקנת לא תיתקע במטמון.
--   שימו לב: מקום האחסון ציבורי, כך שקובץ שעוד לא פורסם נגיש למי שיודע את הכתובת המדויקת.
--   האפליקציה לא מציגה אותו. אין להעלות שום טופס עם פרטי מטופל.
-- להריץ אחרי 0005_audio.sql (אפשר להריץ שוב בלי נזק)
-- =====================================================================

create table if not exists public.forms (
  id bigint generated always as identity primary key,
  title_he text not null check (length(trim(title_he)) > 0),
  description_he text not null default '',
  source text not null default '',            -- מי הוציא את הטופס (משרד הבריאות, בית חולים...)
  topic_id smallint null references public.topics(id),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.form_files (
  id bigint generated always as identity primary key,
  form_id bigint not null references public.forms(id) on delete cascade,
  lang text not null check (lang in ('he', 'ti', 'am')),
  file_path text not null check (file_path ~ '^[0-9]+/(he|ti|am)-[0-9]+\.pdf$'),
  translated_by text not null default '',
  published boolean not null default false,
  uploaded_by uuid null references auth.users(id) on delete set null default auth.uid(),
  uploaded_at timestamptz not null default now(),
  unique (form_id, lang)
);

alter table public.forms enable row level security;
alter table public.form_files enable row level security;

drop policy if exists "forms read" on public.forms;
create policy "forms read" on public.forms for select using (true);
drop policy if exists "forms admin write" on public.forms;
create policy "forms admin write" on public.forms
  for all using (public.is_admin()) with check (public.is_admin());

-- קבצים: כולם רואים רק מה שפורסם. admin רואה הכול
drop policy if exists "form files read published" on public.form_files;
create policy "form files read published" on public.form_files
  for select using (published or public.is_admin());
drop policy if exists "form files admin write" on public.form_files;
create policy "form files admin write" on public.form_files
  for all using (public.is_admin()) with check (public.is_admin());

grant select on public.forms, public.form_files to anon, authenticated;
grant insert, update, delete on public.forms, public.form_files to authenticated;

-- ---------- מקום האחסון ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('forms', 'forms', true, 10485760, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "forms admin read" on storage.objects;
create policy "forms admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'forms' and public.is_admin());

drop policy if exists "forms admin upload" on storage.objects;
create policy "forms admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'forms' and public.is_admin()
              and name ~ '^[0-9]+/(he|ti|am)-[0-9]+\.pdf$');

drop policy if exists "forms admin delete" on storage.objects;
create policy "forms admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'forms' and public.is_admin());
