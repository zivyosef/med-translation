# מילון רפואי למתורגמנים

אפליקציית ווב לטלפון: מונחים רפואיים בעברית, טיגרית ואמהרית, עם תיקוף של מתורגמנים.
הכללים המלאים לפיתוח: `CLAUDE.md`.

## הקמה (פעם אחת)
1. **Supabase**: לפתוח פרויקט חדש. ב-SQL Editor להריץ לפי הסדר:
   - `supabase/migrations/0001_init.sql` (מבנה והרשאות)
   - `supabase/migrations/0002_grants.sql` (הרשאות גישה מפורשות לטבלאות)
   - `supabase/migrations/0003_reader_drafts.sql` (מתורגמנים רואים גם טיוטות AI, עם אזהרה)
   - `supabase/migrations/0004_review_translit.sql` (שמירת הגייה בעברית במסך התיקון)
   - `supabase/migrations/0005_audio.sql` (הקלטות הגייה: מקום אחסון והרשאות)
   - `supabase/migrations/0006_forms.sql` (טפסים מתורגמים: טבלאות, מקום אחסון והרשאות)
   - `supabase/migrations/0007_definition.sql` (הגדרה מורחבת במקום הקשר קליני, עם סטטוס תיקוף משלה)
   - `supabase/definitions_draft.sql` (טיוטות AI של ההגדרה בטיגרית ובאמהרית. לא דורס הגדרה קיימת)
   - `supabase/seed.sql` (50 מונחים ו-100 טיוטות, כולן בסטטוס טיוטה)
   - `supabase/tests/rls_test.sql` (בדיקת הרשאות. צריך לראות `RLS OK`. לא שומר כלום)
2. **מפתחות**: ב-Supabase, Project Settings > API. להעתיק את ה-URL ואת ה-anon key לקובץ `.env.local` (לפי `.env.example`). לא להשתמש ב-service_role.
3. **Vercel**: לייבא את הריפו מ-GitHub ולהוסיף את שני המשתנים מ-`.env.example`.
4. **Auth**: ב-Supabase, Authentication > URL Configuration, להוסיף את כתובת האתר ב-Vercel ל-Site URL ול-Redirect URLs.

## להפוך מישהו למתקף
המתורגמן נכנס פעם אחת במסך "מתקף" עם המייל שלו. אחר כך ב-SQL Editor:
```sql
update public.profiles set role = 'validator', display_name = 'השם שיופיע'
where id = (select id from auth.users where email = 'המייל שלו');
```

## להעלות טופס מתורגם
1. להפוך את עצמך ל-admin (פעם אחת): כמו למעלה, עם `role = 'admin'`.
2. להיכנס עם המייל במסך "תיקוף", ואז לעבור ל"טפסים". בתחתית יש "העלאת טופס".
3. לבחור טופס קיים או "טופס חדש", שפה (עברית, טיגרית, אמהרית) וקובץ PDF. "לפרסם מיד" = הצוות רואה אותו מיד.
העלאה חוזרת באותה שפה מחליפה את הקובץ הקודם.

## פיתוח מקומי
```
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm run build   # לפני כל push
npm run seed       # יוצר מחדש את seed.sql מקבצי data/
```
בלי `.env.local` האפליקציה עולה ומציגה רק את המונחים בעברית.
