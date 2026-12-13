-- =====================================================================
-- בדיקת הרשאות (RLS). אפשר להריץ ב-Supabase SQL Editor: הכול בתוך טרנזקציה
-- שמתבטלת בסוף (rollback), כך ששום דבר לא נשמר. אם הכול תקין: "RLS OK".
-- =====================================================================
begin;

-- משתמשי בדיקה: מתקף ומשתמש ממתין
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'validator@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'pending@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'admin@test.local');
insert into public.profiles (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'בודקת', 'validator'),
  ('00000000-0000-0000-0000-0000000000b2', 'ממתין', 'pending'),
  ('00000000-0000-0000-0000-0000000000c3', 'מנהלת', 'admin')
on conflict (id) do update set role = excluded.role, display_name = excluded.display_name;

-- שני תרגומי טיוטה לבדיקה. נשמרים כהגדרה זמנית (לא טבלה) כדי שכל תפקיד יוכל לקרוא אותם
select set_config('test.id1', (select min(id) from public.translations where status = 'draft')::text, true),
       set_config('test.id2', (select min(id) from public.translations where status = 'draft'
                               and id > (select min(id) from public.translations where status = 'draft'))::text, true);
-- הגדרת AI לבדיקה על התרגום הראשון
update public.translations set explain = 'הגדרה לבדיקה', explain_status = 'draft' where id = current_setting('test.id1')::bigint;


-- 1. אנונימי: לא רואה טיוטות, לא יכול לעדכן, לא יכול להפעיל את פונקציית התיקוף
set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
declare n int;
begin
  -- "אין הרשאה" נחשב הצלחה: זה חוסם עוד יותר מ-RLS
  begin
    select count(*) into n from public.translations;
    if n <> 0 then raise exception 'FAIL: anon sees % draft rows', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    update public.translations set status = 'verified' where id in (current_setting('test.id1')::bigint, current_setting('test.id2')::bigint);
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: anon updated % rows', n; end if;
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.terms;
  if n = 0 then raise exception 'FAIL: anon cannot read terms'; end if;
  begin
    perform public.review_translation(current_setting('test.id1')::bigint, 'approve');
    raise exception 'FAIL: anon could call review_translation';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.public_translations where status = 'draft';
  if n <> 0 then raise exception 'FAIL: public view leaks drafts'; end if;
  -- reader_translations מציגה טיוטות בכוונה (עם אזהרה באפליקציה), אבל בלי הערות המנסח
  select count(*) into n from public.reader_translations where status = 'draft';
  if n = 0 then raise exception 'FAIL: readers do not get AI drafts'; end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'reader_translations' and column_name = 'drafter_note_he') then
    raise exception 'FAIL: reader view exposes drafter notes';
  end if;
end $$;
reset role;

-- 2. משתמש מחובר שעוד לא אושר: לא רואה טיוטות ולא יכול לתקף
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.translations;
  if n <> 0 then raise exception 'FAIL: pending user sees drafts'; end if;
  begin
    perform public.review_translation(current_setting('test.id1')::bigint, 'approve');
    raise exception 'FAIL: pending user could review';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;

-- 3. מתקף: רואה טיוטות, לא יכול לעדכן ישירות, כן יכול דרך הפונקציה, ונרשמת שורה ביומן
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
do $$
declare n int; v_id bigint; r public.translations;
begin
  v_id := current_setting('test.id1')::bigint;
  select count(*) into n from public.translations;
  if n = 0 then raise exception 'FAIL: validator sees no translations'; end if;
  begin
    update public.translations set status = 'verified' where id = v_id;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL: direct update bypassed the audit log'; end if;
  exception when insufficient_privilege then null;
  end;

  r := public.review_translation(v_id, 'approve');
  if r.status <> 'verified' or r.reviewer_name <> 'בודקת' then raise exception 'FAIL: approve did not apply'; end if;
  if r.explain_status <> 'verified' then raise exception 'FAIL: approve did not verify the definition'; end if;
  r := public.review_translation(current_setting('test.id2')::bigint, 'correct', 'טקסט מתוקן', 'הקשר מתוקן', null, 'הגייה');
  if r.status <> 'corrected' or r.text <> 'טקסט מתוקן' or r.translit_he <> 'הגייה' then raise exception 'FAIL: correct did not apply'; end if;

  select count(*) into n from public.translation_reviews where translation_id in (current_setting('test.id1')::bigint, current_setting('test.id2')::bigint);
  if n <> 2 then raise exception 'FAIL: expected 2 review rows, got %', n; end if;
  select count(*) into n from public.public_translations where id = v_id;
  if n <> 1 then raise exception 'FAIL: verified row not in public view'; end if;
  begin
    insert into public.translation_reviews (translation_id, reviewer, action, before, after)
      values (v_id, auth.uid(), 'approve', '{}', '{}');
    raise exception 'FAIL: validator inserted review row directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 4. הקלטות: רק מתקף מעלה קובץ ומקשר אותו, והקישור נרשם ביומן
set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
begin
  begin
    perform public.set_translation_audio(current_setting('test.id1')::bigint, null);
    raise exception 'FAIL: anon could call set_translation_audio';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('audio', 'ti/1-1.webm');
    raise exception 'FAIL: anon uploaded audio';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2"}', true);
do $$
begin
  begin
    insert into storage.objects (bucket_id, name) values ('audio', 'ti/1-1.webm');
    raise exception 'FAIL: pending user uploaded audio';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
do $$
declare n int; v_id bigint; v_path text; r public.translations;
begin
  v_id := current_setting('test.id1')::bigint;
  select lang || '/' || term_id || '-1700000000000.webm' into v_path from public.translations where id = v_id;
  begin
    insert into storage.objects (bucket_id, name) values ('audio', 'other/evil.webm');
    raise exception 'FAIL: validator uploaded outside ti/am';
  exception when insufficient_privilege then null;
  end;
  insert into storage.objects (bucket_id, name) values ('audio', v_path);
  begin
    perform public.set_translation_audio(v_id, 'ti/999999-1.webm');
    raise exception 'FAIL: audio path of another term was accepted';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  r := public.set_translation_audio(v_id, v_path);
  if r.audio_path is distinct from v_path then raise exception 'FAIL: audio path not saved'; end if;
  select count(*) into n from public.translation_reviews where translation_id = v_id and action = 'audio';
  if n <> 1 then raise exception 'FAIL: audio not logged'; end if;
  select count(*) into n from public.reader_translations where id = v_id and audio_path = v_path;
  if n <> 1 then raise exception 'FAIL: readers do not see the audio'; end if;
  r := public.set_translation_audio(v_id, null);
  if r.audio_path is not null then raise exception 'FAIL: audio not removed'; end if;
end $$;
reset role;

-- 5. טפסים: רק admin יוצר טופס ומעלה קובץ. כולם רואים רק קבצים שפורסמו
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3"}', true);
do $$
declare v_form bigint;
begin
  insert into public.forms (title_he) values ('טופס בדיקה') returning id into v_form;
  perform set_config('test.form', v_form::text, true);
  insert into storage.objects (bucket_id, name) values ('forms', v_form || '/ti-1700000000000.pdf');
  insert into public.form_files (form_id, lang, file_path, published) values (v_form, 'ti', v_form || '/ti-1700000000000.pdf', true);
  insert into public.form_files (form_id, lang, file_path, published) values (v_form, 'am', v_form || '/am-1700000000000.pdf', false);
  begin
    insert into storage.objects (bucket_id, name) values ('forms', 'evil.exe');
    raise exception 'FAIL: admin uploaded a bad form path';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
declare n int;
begin
  select count(*) into n from public.forms where id = current_setting('test.form')::bigint;
  if n <> 1 then raise exception 'FAIL: anon cannot read forms'; end if;
  select count(*) into n from public.form_files where form_id = current_setting('test.form')::bigint;
  if n <> 1 then raise exception 'FAIL: anon sees % form files, expected only the published one', n; end if;
  begin
    insert into public.forms (title_he) values ('זדוני');
    raise exception 'FAIL: anon created a form';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('forms', '1/ti-1.pdf');
    raise exception 'FAIL: anon uploaded a form';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- מתקף (לא admin): לא יוצר טופס, לא מעלה, לא משנה פרסום
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
do $$
declare n int;
begin
  begin
    insert into public.forms (title_he) values ('זדוני');
    raise exception 'FAIL: validator created a form';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('forms', '1/ti-1.pdf');
    raise exception 'FAIL: validator uploaded a form';
  exception when insufficient_privilege then null;
  end;
  update public.form_files set published = false where form_id = current_setting('test.form')::bigint;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: validator changed form publishing'; end if;
end $$;
reset role;

-- 6. הגדרה שלא אומתה לא יוצאת מהתצוגה הציבורית, גם כשתרגום המונח אומת
update public.translations set explain_status = 'draft' where id = current_setting('test.id1')::bigint;
do $$
declare n int;
begin
  select count(*) into n from public.public_translations where id = current_setting('test.id1')::bigint and explain <> '';
  if n <> 0 then raise exception 'FAIL: public view leaks an unreviewed definition'; end if;
  select count(*) into n from public.reader_translations where id = current_setting('test.id1')::bigint and explain_status = 'draft';
  if n <> 1 then raise exception 'FAIL: readers do not get the definition status'; end if;
end $$;

select 'RLS OK' as result;
rollback;
