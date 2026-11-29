# יוצר את supabase/seed.sql מתוך קבצי הנתונים (להריץ: python3 scripts/make_seed.py)
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
terms = json.loads((root / "data/terms_he.json").read_text("utf-8"))
drafts = json.loads((root / "data/translations_draft.json").read_text("utf-8"))

def q(s):  # מחרוזת SQL בטוחה
    return "'" + str(s).replace("'", "''") + "'"
def arr(xs):
    return "array[" + ",".join(q(x) for x in xs) + "]::text[]" if xs else "'{}'::text[]"

topics = []
for t in terms:
    if t["topic"] not in topics:
        topics.append(t["topic"])
tid = {name: i + 1 for i, name in enumerate(topics)}

out = ["-- נוצר אוטומטית מ-scripts/make_seed.py. להריץ אחרי 0001_init.sql", "begin;"]
for name, i in tid.items():
    out.append(f"insert into public.topics (id, name_he, sort) values ({i}, {q(name)}, {i}) on conflict (id) do update set name_he = excluded.name_he;")
for t in terms:
    out.append(
        "insert into public.terms (id, topic_id, he, en, explain_he, clinical_context_he, staff_says, patient_says, check_understanding, interpreter_note, cultural_note) values ("
        f"{t['id']}, {tid[t['topic']]}, {q(t['he'])}, {q(t['en'])}, {q(t['explain'])}, {q(t['clinical_context'])}, "
        f"{arr(t['staff_says'])}, {arr(t['patient_says'])}, {'true' if t['check_understanding'] else 'false'}, "
        f"{q(t['interpreter_note'])}, {q(t['cultural_note'])}) on conflict (id) do nothing;")
rank = {"low": 0, "medium": 1, "high": 2}
for d in drafts:
    conf = min(d["confidence_term"], d["confidence_context"], key=lambda c: rank[c])
    note = d["drafter_note_he"]
    out.append(
        "insert into public.translations (term_id, lang, text, clinical_context, status, confidence, drafter_note_he) values ("
        f"{d['term_id']}, {q(d['lang'])}, {q(d['text'])}, {q(d['clinical_context'])}, 'draft', {q(conf)}, {q(note)}) on conflict (term_id, lang) do nothing;")
out.append("commit;")
(root / "supabase/seed.sql").write_text("\n".join(out) + "\n", "utf-8")
print(len(topics), "topics,", len(terms), "terms,", len(drafts), "translations")
