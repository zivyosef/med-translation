-- =====================================================================
-- בדיקת הרשאות (RLS). אפשר להריץ ב-Supabase SQL Editor: הכול בתוך טרנזקציה
-- שמתבטלת בסוף (rollback), כך ששום דבר לא נשמר. אם הכול תקין: "RLS OK".
-- =====================================================================
begin;

-- משתמשי בדיקה: מתקף ומשתמש ממתין
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'validator@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'pending@test.local');
insert into public.profiles (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'בודקת', 'validator'),
  ('00000000-0000-0000-0000-0000000000b2', 'ממתין', 'pending')
on conflict (id) do update set role = excluded.role, display_name = excluded.display_name;

-- שני תרגומי טיוטה לבדיקה. נשמרים כהגדרה זמנית (לא טבלה) כדי שכל תפקיד יוכל לקרוא אותם
select set_config('test.id1', (select min(id) from public.translations where status = 'draft')::text, true),
       set_config('test.id2', (select min(id) from public.translations where status = 'draft'
                               and id > (select min(id) from public.translations where status = 'draft'))::text, true);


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

select 'RLS OK' as result;
rollback;
