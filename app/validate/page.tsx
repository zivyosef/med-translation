"use client";
// מסך מתקף: כניסה עם קישור במייל, ואז אישור או תיקון של כל טיוטה. כל פעולה נרשמת ביומן בשרת
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { he } from "@/lib/i18n/he";
import { supabase, isConfigured } from "@/lib/supabase";
import { load, save } from "@/lib/storage";
import type { Lang, Term, Translation } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const t = he.v;

export default function ValidatePage() {
  const db = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [lang, setLang] = useState<Lang>("ti");
  const [onlyDrafts, setOnlyDrafts] = useState(true);
  const [terms, setTerms] = useState<Term[]>([]);
  const [rows, setRows] = useState<Translation[]>([]);
  const [linkError, setLinkError] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setLang(load<Lang>("lang", "ti"));
    if (!db) return;
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [db]);

  // התפקיד נקבע בשרת. ממתין = עוד לא אושר כמתקף
  useEffect(() => {
    if (!db || !session) { setRole(null); return; }
    db.rpc("my_role").then(({ data }) => setRole(typeof data === "string" ? data : "pending"));
  }, [db, session]);

  const reload = useCallback(async () => {
    if (!db) return;
    const [tm, tr] = await Promise.all([
      db.from("terms").select("*").order("id"),
      db.from("translations").select("*").order("term_id"),
    ]);
    if (tm.error || tr.error) { console.error("validator load failed", tm.error ?? tr.error); setLoadError(true); return; }
    setLoadError(false);
    setTerms(tm.data as Term[]);
    setRows(tr.data as Translation[]);
  }, [db]);

  useEffect(() => { if (role === "validator" || role === "admin") void reload(); }, [role, reload]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/validate` } });
    if (error) { console.error("magic link failed", error); setLinkError(true); return; }
    setLinkError(false);
    setSent(true);
  }

  const visible = useMemo(
    () => rows.filter((r) => r.lang === lang && (!onlyDrafts || r.status === "draft")),
    [rows, lang, onlyDrafts],
  );
  const done = rows.filter((r) => r.lang === lang && r.status !== "draft").length;
  const all = rows.filter((r) => r.lang === lang).length;

  let content: React.ReactNode;
  if (!isConfigured || !db) content = <p className="notice">{he.notConfigured}</p>;
  else if (!session) {
    content = sent ? <p className="notice">{t.linkSent}</p> : (
      <form onSubmit={sendLink} className="card">
        <label className="field"><span>{t.email}</span>
          <input type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <button className="btn primary" type="submit">{t.sendLink}</button>
        {linkError && <p className="meta meta-lg" role="alert">{t.linkError}</p>}
      </form>
    );
  } else if (role === null) content = <p className="empty">{he.loading}</p>;
  else if (role !== "validator" && role !== "admin") content = <p className="notice">{t.pending}</p>;
  else {
    content = (
      <>
        <div className="langs" role="group" aria-label={he.langGroup}>
          {(["ti", "am"] as const).map((l) => (
            <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => { setLang(l); save("lang", l); }}>
              <span lang={l} className="lang-native">{he.langs[l].native}</span>
              <span className="lang-he">{he.langs[l].he}</span>
            </button>
          ))}
        </div>
        <p className="meta meta-lg">{t.progress(done, all)}</p>
        <div className="filters">
          <button type="button" className={onlyDrafts ? "btn primary" : "btn ghost"} onClick={() => setOnlyDrafts(true)}>{t.filterDrafts}</button>
          <button type="button" className={!onlyDrafts ? "btn primary" : "btn ghost"} onClick={() => setOnlyDrafts(false)}>{t.filterAll}</button>
        </div>
        {loadError && <p className="notice" role="alert">{t.loadError}</p>}
        {!loadError && visible.length === 0 && <p className="empty">{t.nothingLeft}</p>}
        {visible.map((r) => {
          const term = terms.find((x) => x.id === r.term_id);
          return term ? <ReviewItem key={r.id} row={r} term={term} onSaved={reload} /> : null;
        })}
      </>
    );
  }

  return (
    <div className="shell">
      <header className="top">
        <div className="top-row">
          <h1 className="app-name">{t.title}</h1>
          {session && <button type="button" className="phone-toggle" onClick={() => db?.auth.signOut()}>{t.signOut}</button>}
        </div>
        <p className="intro">{t.intro}</p>
      </header>
      <main>{content}</main>
      <nav className="nav" aria-label={he.navLabel}>
        <Link href="/">{he.nav.search}</Link>
        <Link href="/#topics">{he.nav.topics}</Link>
        <Link href="/validate" aria-current="page">{he.nav.validate}</Link>
      </nav>
    </div>
  );
}

// פריט אחד לתיקוף: המונח והקשר בעברית, הטיוטה, ושני כפתורים
function ReviewItem({ row, term, onSaved }: { row: Translation; term: Term; onSaved: () => Promise<void> }) {
  const db = supabase();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.text);
  const [ctx, setCtx] = useState(row.clinical_context);
  const [cultural, setCultural] = useState(row.cultural_note);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(action: "approve" | "correct") {
    if (!db) return;
    setBusy(true); setMsg("");
    const { error } = await db.rpc("review_translation", {
      p_translation_id: row.id,
      p_action: action,
      p_text: action === "correct" ? text : null,
      p_clinical_context: action === "correct" ? ctx : null,
      p_cultural_note: cultural,
    });
    setBusy(false);
    if (error) { console.error("review failed", error); setMsg(t.error); return; }
    setMsg(t.saved); setEditing(false);
    await onSaved();
  }

  return (
    <section className="card">
      <div className="card-top">
        <strong className="review-title">{term.he}</strong>
        <StatusBadge status={row.status} />
      </div>
      {term.en && <span lang="en" dir="ltr" className="term-en">{term.en}</span>}
      <div className="block"><h2>{he.clinicalContext}</h2><p>{term.clinical_context_he}</p></div>

      {!editing ? (
        <>
          <div className="block"><h2>{t.term}</h2><p lang={row.lang} dir="ltr" className="tr-main tr-review">{row.text}</p></div>
          <div className="block"><h2>{t.context}</h2><p lang={row.lang} dir="ltr" className="ctx-tr">{row.clinical_context}</p></div>
          {row.status === "draft" && (
            <p className="meta">{t.confidence[row.confidence]}{row.drafter_note_he ? `. ${t.drafterNote}: ${row.drafter_note_he}` : ""}</p>
          )}
          {row.reviewer_name && <p className="meta">{he.by} {row.reviewer_name}</p>}
          <label className="field"><span>{t.cultural}</span>
            <textarea value={cultural} onChange={(e) => setCultural(e.target.value)} aria-describedby={`np-${row.id}`} />
            <small id={`np-${row.id}`} className="meta">{t.noPatientInfo}</small>
          </label>
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy} onClick={() => submit("approve")}>{t.approve}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setEditing(true)}>{t.correct}</button>
          </div>
        </>
      ) : (
        <>
          <label className="field"><span>{t.term}</span>
            <input lang={row.lang} dir="ltr" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="field"><span>{t.context}</span>
            <textarea lang={row.lang} dir="ltr" value={ctx} onChange={(e) => setCtx(e.target.value)} />
          </label>
          <label className="field"><span>{t.cultural}</span>
            <textarea value={cultural} onChange={(e) => setCultural(e.target.value)} aria-describedby={`np-${row.id}`} />
            <small id={`np-${row.id}`} className="meta">{t.noPatientInfo}</small>
          </label>
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy || !text.trim()} onClick={() => submit("correct")}>{t.saveCorrection}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setEditing(false)}>{t.cancel}</button>
          </div>
        </>
      )}
      {msg && <p className="meta meta-lg" aria-live="polite">{msg}</p>}
    </section>
  );
}
