-- =====================================================================
-- הרשאות גישה מפורשות לטבלאות. בפרויקטים חדשים של Supabase אין הרשאות ברירת מחדל,
-- ולכן כותבים כאן בדיוק מה מותר. RLS ממשיך לסנן שורות מעל זה.
-- להריץ אחרי 0001_init.sql (אפשר להריץ שוב בלי נזק)
-- =====================================================================

-- מתחילים מאפס: אף אחד מהאפליקציה לא כותב ישירות לטבלאות
revoke all on public.topics, public.terms, public.translations,
             public.translation_reviews, public.profiles from anon, authenticated;

-- כולם (גם בלי התחברות): קריאת נושאים, מונחים בעברית ותרגומים מאומתים בלבד
grant select on public.topics, public.terms to anon, authenticated;
grant select on public.public_translations to anon, authenticated;

-- משתמשים מחוברים: קריאה בלבד. RLS מחליט מה רואים (טיוטות ויומן רק למתקפים, פרופיל רק שלך)
grant select on public.translations, public.translation_reviews, public.profiles to authenticated;

-- עריכת מונחים: רק admin (מדיניות "terms admin write" ב-0001)
grant insert, update, delete on public.topics, public.terms to authenticated;

-- פונקציות שהמדיניות והאפליקציה קוראות להן
grant execute on function public.is_validator() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.my_role() to anon, authenticated;
grant execute on function public.review_translation(bigint, text, text, text, text) to authenticated;
