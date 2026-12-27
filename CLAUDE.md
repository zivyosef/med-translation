@AGENTS.md

# Medical Interpreter Glossary (Hebrew ⇄ Tigrinya / Amharic, with English)

## Product
Mobile-first web app (installable PWA) that works like a translation app, scoped to medical interpreting.
An interpreter types a term (Hebrew, English, Tigrinya or Amharic), picks a target language, and gets a **human-validated** translation,
the clinical context of the situation, a plain-Hebrew explanation, how staff and patients say it, and interpreter/cultural notes.

- **Users (primary, owner decision 2026-12-13):** medical staff (doctors, nurses, clerks) with little time and a Tigrinya/Amharic-speaking patient in front of them. Search must be instant and forgiving; first run is one tap (pick the patient's language), no sign-in.
- **Users (secondary):** medical interpreters (Tigrinya, Amharic) who completed the course; often mid-call or at the bedside, one hand, poor connectivity.
- **Validators:** a small set of trusted interpreters who approve or correct entries.
- **Patients (bonus, post-MVP):** Tigrinya/Amharic speakers looking up a word they heard from staff. Not built now, but the base below is designed so adding them needs no schema or architecture change.
- **Core value vs. generic AI:** every translation carries a provenance status. AI output is never shown as verified.

## Scope
### MVP (build now)
1. **Search & term card**
   - Language selector (ti / am), persisted in `localStorage`. First run forces a choice.
   - Bidirectional search: query matches `terms.he`, `terms.aliases`, `terms.en`, and `translations.text` for the selected language. English is case-insensitive and also matches abbreviations (ER, ICU, IV). Normalize: strip niqqud, geresh/gershayim variants (״ ″ " '), whitespace; Ge'ez matched as-is (NFC).
   - Until the validation round is done (owner decision 2026-11-30), interpreters read `reader_translations`: verified/corrected rows **and AI drafts**, without drafter notes. A draft is always shown with a yellow warning "תרגום AI שעוד לא אומת על ידי מתורגמן" (icon + text), and marked in the results list. `public_translations` stays verified-only and is what patient mode will use.
   - Results list → term card: he, English (always shown, `dir="ltr" lang="en"`), translation (Ge'ez, `dir="ltr"`, `lang` set) with copy, clinical context (target language + Hebrew, each with copy), definition, cultural notes, validator + date. **Definition (owner decision 2026-12-13)** replaces clinical context on the card: an expanded definition of the term (e.g. בצום = not eating, sometimes not drinking, for some hours before a test), not an example sentence. Hebrew = `terms.explain_he`; target language = `translations.explain` with its own `explain_status` (a verified term with an unreviewed definition still shows the definition draft warning, and `public_translations` blanks unreviewed definitions). `clinical_context` stays in the DB but is not shown. (`staff_says` / `patient_says` stay in the DB but are not shown on the card: owner decision 2026-11-30.)
   - Empty result: "המונח עוד לא במאגר" + (later) "suggest a term".
   - Staff speed (2026-12-13): search box focused on open; forgiving match (typos by word length, final letters, full/defective spelling ו/י, Hebrew prefix letters ו/ה/ב/ל/מ/ש/כ; 1-2 letter queries match word starts only); Enter opens the first result; copy + play inline in each result row; "הצגה למטופל" full-screen view (translation + target-language clinical context, draft warning kept).
2. **Validator mode**
   - Supabase Auth (magic link, email only). Role stored in `profiles.role` (`validator` | `admin`).
   - Actions per (term, language): **approve** → `status='verified'`; **correct** → new text/clinical context/note, `status='corrected'`. Every action appends a row to `translation_reviews` (audit log; never update history in place).

3. **Check-understanding & numbers**
   - ~~Terms with `check_understanding=true` show a "לוודא הבנה" badge on the card.~~ Removed from the card (owner decision 2026-12-13); the field stays in the DB.
   - ~~A "מספרים ותאריכים" help card (from `data/numbers_he.json`, based on the course style sheet): correct Hebrew forms for counts by gender, dates, ordinals, fractions, temperatures. One tap from the search screen. Removed from the app (owner decision 2026-11-30); `data/numbers_he.json` kept for later.~~
4. **Phone-call mode** (most ti/am work is via the national phone interpreting line). **Toggle and bottom thumb-zone layout removed for now (owner decision 2026-11-30).** Still active: silent UI, live results, last 10 terms, screen wake lock on the term card.
   - One-handed: search field and primary actions in the bottom thumb zone; no action needs two hands or a long press.
   - Silent by default: no autoplay, no UI sounds, no vibration. Audio plays only on an explicit tap and stops when the app loses focus.
   - Fast: results update as you type (≤100 ms on the cached dataset), last 10 looked-up terms one tap away (stored locally only).
   - Screen stays on while a term card is open (Screen Wake Lock API, with graceful fallback).

5. **Translated medical forms** (owner decision 2026-12-13, scaffold now, files later): `/forms` lists forms with a PDF per language (`he` original, `ti`, `am`); missing languages show "בקרוב". Admin uploads/publishes/deletes in the same page. Only published files are shown.
   - **Explanation pages pilot (2026-12-27):** `/forms/[slug]` shows a short plain-language explanation of a Hebrew consent form (he + ti/am, "הצגה למטופל"), from `data/form_guides.json`. Explanation only: signing stays on the Hebrew original. Everything is an unreviewed draft (Hebrew needs a clinician, ti/am needs an interpreter) and carries a warning. If the pilot is approved, move the content to the DB with review statuses.
   - **Full form translation (owner decision 2026-12-27):** the top of each explanation page (moved from the bottom, same day) offers the full translated form as a PDF, view or download. Forms are translated one at a time, section by section (anesthesia first). Source `data/forms_full/{slug}.json` → `scripts/make_form_pdf.mjs` → `public/forms-full/{slug}-{lang}.pdf`. The PDF mirrors the layout of the Hebrew original (owner decision 2026-12-27), without the IMA/MRM logos. Reading aid only: draft warning on every page, and "do not sign here" on the signature page.

### Next
5a. Browse by topic (5 course topics) + deep link from the course site "מפת הדרכים לרפואה".
6. **Audio:** per (term, language) recording by a validator (MediaRecorder → Supabase Storage, `audio/webm;codecs=opus`, fallback `audio/mp4` on iOS Safari). Plus Hebrew-letter transliteration field for pronunciation. No TTS for ti/am: quality is not acceptable for this use.
7. Offline: cache the term dataset (service worker, stale-while-revalidate). Search must work with no network.

### Later
8. Printable pocket cards (PDF export per topic).

### Bonus: patient mode (after validation round)
- Separate entry point (`/patient`), UI fully in ti/am, same verified-only data as interpreters.
- Shows the target-language explanation + audio first; Hebrew term second (to show staff). No interpreter-only notes.
- Fixed safety banner in ti/am: "not medical advice; emergency → 101".

### Decisions in the base MVP that keep patient mode cheap
1. **i18n from day one:** every UI string in `lib/i18n/{he,ti,am,en}.ts`, no hard-coded copy in components. MVP ships `he` only.
2. **Target-language explanation:** `translations.explain` (plain explanation in ti/am) is part of the schema and validated like the translation, even if the interpreter UI shows the Hebrew one.
3. **Status is enforced server-side:** a `public_translations` view that returns verified/corrected rows only; every reader (interpreter or patient) reads from it, and only validators can select drafts (RLS).
4. **No accounts, no tracking for readers:** search queries are not logged or sent to analytics (a query can reveal a health condition). Validators are the only authenticated users.
5. **Reading level:** explanations written for low health literacy; audio is a first-class field, not an extra.

### Out of scope (do not build, even if it looks useful)
App-store builds, additional target languages beyond ti/am (English is a reference/search language, not a validated target), machine translation of terms not in the DB, any patient data.

## Data model (Supabase / Postgres)
```
topics(id, slug, name_he, sort)
terms(id, topic_id, he, aliases text[], en, en_aliases text[],
      explain_he,            -- plain explanation (interpreter's background knowledge)
      clinical_context_he,   -- what it means in practice in this situation; interpreter knows it and can explain context to the patient
      staff_says text[],     -- typical staff sentences containing the term (recognition)
      patient_says text[],   -- colloquial ways patients express it (ambiguity alerts)
      check_understanding boolean default false,
      interpreter_note, cultural_note, created_at)
translations(id, term_id, lang check (lang in ('ti','am')), text, translit_he, explain, clinical_context, cultural_note,
             status check (status in ('draft','verified','corrected')) default 'draft',
             reviewed_by uuid null, reviewed_at timestamptz null, audio_path text null,
             unique(term_id, lang))
translations.explain_status check (in draft/verified/corrected) default draft  -- 0007
translation_reviews(id, translation_id, reviewer uuid, action ('approve'|'correct'), before jsonb, after jsonb, created_at)
profiles(id uuid references auth.users, display_name, role ('validator'|'admin'))
forms(id, title_he, description_he, source, topic_id null, sort, created_at)
form_files(id, form_id, lang check (lang in ('he','ti','am')), file_path, translated_by, published bool default false,
           uploaded_by, uploaded_at, unique(form_id, lang))
```
- Seed data: `data/terms_he.json` (50 terms, Hebrew content) and `data/numbers_he.json`. AI-drafted ti/am rows are inserted with `status='draft'` only.
- Search: `pg_trgm` index on `terms.he` and `translations.text`, or client-side search over the cached dataset (≤ a few thousand rows). Prefer client-side for MVP: fewer moving parts and offline-friendly.
- Migrations live in `supabase/migrations`. Never edit the schema from the dashboard.

## Security (RLS on every table)
- `topics`, `terms`: `select` for everyone. `translations`: `select` for validators/admin only; readers use `public_translations` (verified/corrected only).
- `translations` `update`: no direct update policy at all. The only write path is the RPC `review_translation` (`security definer`, checks `is_validator()` first), which changes the status and inserts the review row in one transaction, so the audit log can't be skipped. (`security invoker` would need a direct update/insert policy for validators, which would let a client bypass the log.)
- `translation_reviews`: insert via the RPC only; select for validators/admin.
- `terms` insert/update/delete: `admin` only.
- Storage bucket `audio`: public read, write/delete for validators only, path `{lang}/{term_id}-{epoch_ms}.webm` (or `.m4a` from iOS Safari). A new name per recording so a re-recording is never served from cache; the old file is deleted after the new one is linked. Linking goes only through the RPC `set_translation_audio` (security definer, writes a `translation_reviews` row with action `audio`, does not change status). Max 10 s, term only (owner decision 2026-12-06).
- Browser uses `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` only. `service_role` is used only in local seed scripts, never in the app or CI logs.
- `forms`, `form_files`: `select` for everyone (form_files: `published` only, admin sees all); insert/update/delete admin only. Storage bucket `forms`: public read, PDF only, ≤10 MB, write/delete admin only, path `{form_id}/{lang}-{epoch_ms}.pdf`. No patient data in any form file.
- PII: validators' email + display name only. No patient information anywhere, including free-text notes (validators are told so in the UI).

## Stack & conventions
- Next.js (App Router) + TypeScript `strict`. Server Components by default; `"use client"` only where needed (search box, audio, validator actions).
- Styling: CSS variables in `app/globals.css` (design tokens from the chosen design option) + CSS Modules. No UI framework.
- Dependencies: `@supabase/supabase-js` (browser only; `@supabase/ssr` not needed while there is no server-side auth). Dev: `eslint` + `eslint-config-next` for `npm run lint`. Anything else needs a short justification and approval first.
- Structure: `app/` routes, `components/` UI, `lib/` (supabase clients, search, normalization), `supabase/` migrations + seed.
- Types generated from the DB (`supabase gen types typescript`) into `lib/database.types.ts`. No hand-written duplicates. (Until the Supabase project exists, `lib/types.ts` is hand-written; replace it after the first deploy.)
- Deploy: Vercel. Env vars in `.env.local` (git-ignored) and Vercel project settings.

## i18n / RTL
- `<html lang="he" dir="rtl">`. Ge'ez text in `<span lang="ti|am" dir="ltr">` (Tigrinya/Amharic are LTR).
- Fonts: Hebrew UI font + `Noto Sans Ethiopic` for Ge'ez. Verify rendering on iOS and Android.
- Use logical CSS properties (`margin-inline-start`, etc.), never left/right.

## Design tokens (option D2, "combined, soft")
- `--ground: #2c5d6b` (primary buttons, selected language, focus) · `--header: #e3edef` · `--bg: #f7f8f6` · `--surface: #ffffff` · `--ink: #14232b` · `--muted: #3d5257` · `--copy: #f1dcb4` (copy button, with `--ink`) · `--draft-fg: #7a3e0a` / `--draft-bg: #fbecd8`.
- Fonts: Heebo (he/en), Noto Sans Ethiopic (ti/am).
- Sizing from the accessible option: controls ≥ 56px tall, body 17–19px, term title 30px.
- Language names always in their own script (ትግርኛ / አማርኛ) with the Hebrew name below.
- Clinical context is shown in the target language and in Hebrew, each with its own copy button.
- Reference mockup: https://claude.ai/artifact/7gnBZgPG7XCEXkomZ6a3K5 (artboard "ד2. משולב, גוונים רכים").

## UX & accessibility
- Mobile first at 375px; touch targets ≥ 44px; body text ≥ 16px (prevents iOS zoom on inputs).
- WCAG 2.2 AA: contrast, visible focus, labels on all inputs, status not conveyed by color alone (badge text + icon).
- Every data view has loading, empty and error states with Hebrew copy.
- **Interpreters see verified translations, and AI drafts only with the yellow warning** (see MVP 1). Patients (later) see verified only. Drafter notes and confidence details stay in validator mode.

## Working agreement
- Before coding a feature: list files to add/change and the plan; ask instead of guessing on product questions.
- One feature per PR, small commits, conventional commit messages (`feat:`, `fix:`, `chore:`).
- Don't refactor or restyle unrelated code in the same change.
- Bugs: state the root cause before the fix. If the same fix fails twice, stop and propose two alternatives.
- Never swallow errors (no empty `catch`, no disabling tests or lint rules to get green).

## Definition of done
- `npm run lint`, `npm run typecheck` (`tsc --noEmit`) and `npm run build` pass.
- RLS policies covered by a test (anon cannot update; validator can; review row is written): `supabase/tests/rls_test.sql`, prints `RLS OK`.
- Manually checked at 375px in Safari iOS and Chrome Android emulation.
- PR description includes how to test in the browser.

## Git
- No force-push to `main`, no history rewrites. `.env*` never committed.
- New env var → add to `.env.example` and remind to set it in Vercel.
