"use client";
// דף המתקף: רשימה עם סינון לפי נושא וסטטוס, תור "מונח אחרי מונח", ומסך תיקון.
// כל אישור או תיקון עובר דרך review_translation בשרת, שכותבת גם ליומן.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { he } from "@/lib/i18n/he";
import { supabase, isConfigured } from "@/lib/supabase";
import { load, save } from "@/lib/storage";
import type { Lang, Status, Term, Topic, Translation } from "@/lib/types";
import { AudioRecorder } from "@/components/AudioRecorder";
import styles from "./validate.module.css";

const t = he.v;
type Mode = { kind: "list" } | { kind: "queue"; ids: number[]; pos: number } | { kind: "edit"; id: number; back: Mode };

export default function ValidatePage() {
  const db = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [lang, setLang] = useState<Lang>("ti");
  const [topic, setTopic] = useState(0); // 0 = כל הנושאים
  const [status, setStatus] = useState<Status>("draft");
  const [open, setOpen] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [topics, setTopics] = useState<Topic[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [rows, setRows] = useState<Translation[]>([]);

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
    db.rpc("my_role").then(({ data, error }) => {
      if (error) console.warn("role check failed", error);
      setRole(typeof data === "string" ? data : "pending");
    });
  }, [db, session]);

  const reload = useCallback(async () => {
    if (!db) return;
    const [tp, tm, tr] = await Promise.all([
      db.from("topics").select("*").order("sort"),
      db.from("terms").select("*").order("id"),
      db.from("translations").select("*").order("term_id"),
    ]);
    if (tp.error || tm.error || tr.error) {
      console.error("validator load failed", tp.error ?? tm.error ?? tr.error);
      setLoadError(true);
      return;
    }
    setLoadError(false);
    setTopics(tp.data as Topic[]);
    setTerms(tm.data as Term[]);
    setRows(tr.data as Translation[]);
  }, [db]);

  const isValidator = role === "validator" || role === "admin";
  useEffect(() => { if (isValidator) void reload(); }, [isValidator, reload]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    const { error } = await db.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/validate` } });
    if (error) { console.error("magic link failed", error); setLinkError(true); return; }
    setLinkError(false);
    setSent(true);
  }

  const termById = useMemo(() => new Map(terms.map((x) => [x.id, x])), [terms]);
  const inLang = useMemo(() => rows.filter((r) => r.lang === lang), [rows, lang]);
  const inTopic = useMemo(
    () => inLang.filter((r) => topic === 0 || termById.get(r.term_id)?.topic_id === topic),
    [inLang, topic, termById],
  );
  const visible = useMemo(() => inTopic.filter((r) => r.status === status), [inTopic, status]);
  const done = inLang.filter((r) => r.status !== "draft").length;
  const count = (s: Status) => inTopic.filter((r) => r.status === s).length;

  // אחרי שמירה: טוענים מחדש, ובתור עוברים למונח הבא
  async function afterSave(from: Mode) {
    await reload();
    if (from.kind === "queue") {
      setMode(from.pos + 1 < from.ids.length ? { ...from, pos: from.pos + 1 } : { kind: "list" });
    } else {
      setMode({ kind: "list" });
    }
  }

  function chooseLang(l: Lang) { setLang(l); save("lang", l); setMode({ kind: "list" }); setOpen(null); }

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
  else if (!isValidator) content = <p className="notice">{t.pending}</p>;
  else if (loadError) content = <p className="notice" role="alert">{t.loadError}</p>;
  else if (mode.kind === "edit") {
    const row = rows.find((r) => r.id === mode.id);
    const term = row && termById.get(row.term_id);
    content = row && term
      ? <EditForm row={row} term={term} onCancel={() => setMode(mode.back)} onSaved={() => afterSave(mode.back)} onAudioChanged={reload} />
      : <p className="empty">{he.loading}</p>;
  } else if (mode.kind === "queue") {
    const row = rows.find((r) => r.id === mode.ids[mode.pos]);
    const term = row && termById.get(row.term_id);
    content = row && term ? (
      <QueueItem
        row={row} term={term} topicName={topics.find((x) => x.id === term.topic_id)?.name_he ?? ""}
        pos={mode.pos + 1} total={mode.ids.length}
        onApproved={() => afterSave(mode)}
        onCorrect={() => setMode({ kind: "edit", id: row.id, back: mode })}
        onSkip={() => setMode(mode.pos + 1 < mode.ids.length ? { ...mode, pos: mode.pos + 1 } : { kind: "list" })}
        onExit={() => setMode({ kind: "list" })}
      />
    ) : <p className="notice">{t.queueDone}</p>;
  } else {
    const drafts = inTopic.filter((r) => r.status === "draft").map((r) => r.id);
    content = (
      <>
        <div className={styles.chips} role="group" aria-label={he.nav.topics}>
          <button type="button" className={styles.chip} aria-pressed={topic === 0} onClick={() => setTopic(0)}>{t.allTopics}</button>
          {topics.map((tp) => (
            <button key={tp.id} type="button" className={styles.chip} aria-pressed={topic === tp.id} onClick={() => setTopic(tp.id)}>{tp.name_he}</button>
          ))}
        </div>
        <div className={styles.chips} role="group" aria-label="סטטוס">
          {(["draft", "verified", "corrected"] as const).map((s) => (
            <button key={s} type="button" className={styles.chip} aria-pressed={status === s} onClick={() => setStatus(s)}>{t.status[s]} ({count(s)})</button>
          ))}
        </div>
        {drafts.length > 0 && (
          <button type="button" className={`btn primary ${styles.btnFull}`} onClick={() => setMode({ kind: "queue", ids: drafts, pos: 0 })}>{t.startQueue}</button>
        )}
        {visible.length === 0 && <p className="empty">{t.nothingLeft}</p>}
        {visible.map((r) => {
          const term = termById.get(r.term_id);
          return term ? (
            <ListRow key={r.id} row={r} term={term} open={open === r.id}
              onToggle={() => setOpen(open === r.id ? null : r.id)}
              onApproved={() => afterSave({ kind: "list" })}
              onCorrect={() => setMode({ kind: "edit", id: r.id, back: { kind: "list" } })} />
          ) : null;
        })}
      </>
    );
  }

  const all = inLang.length;
  return (
    <div className="shell">
      <header className="top">
        <div className="top-row">
          <h1 className="app-name">{t.title}</h1>
          {session && <button type="button" className="phone-toggle" onClick={() => db?.auth.signOut()}>{t.signOut}</button>}
        </div>
        {isValidator ? (
          <>
            <div className="langs" role="group" aria-label={he.langGroup}>
              {(["ti", "am"] as const).map((l) => (
                <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => chooseLang(l)}>
                  <span lang={l} className="lang-native">{he.langs[l].native}</span>
                  <span className="lang-he">{he.langs[l].he}</span>
                </button>
              ))}
            </div>
            <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done}>
              <i style={{ width: all ? `${(done / all) * 100}%` : 0 }} />
            </div>
            <p className="meta meta-lg" style={{ margin: 0 }}>{t.progress(done, all, he.langs[lang].he)}</p>
          </>
        ) : (
          <p className="intro">{t.intro}</p>
        )}
      </header>
      <main>{content}</main>
      {/* בתור ובתיקון מסתירים את הניווט, כדי שכפתורי האישור יהיו ליד האגודל */}
      {mode.kind === "list" && (
        <nav className="nav" aria-label={he.navLabel}>
          <Link href="/">{he.nav.search}</Link>
          <Link href="/#topics">{he.nav.topics}</Link>
          <Link href="/validate" aria-current="page">{he.nav.validate}</Link>
        </nav>
      )}
    </div>
  );
}

// אישור מהיר. משותף לרשימה ולתור
function useApprove(row: Translation, onApproved: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function approve() {
    const db = supabase();
    if (!db) return;
    setBusy(true); setError(false);
    const { error: err } = await db.rpc("review_translation", { p_translation_id: row.id, p_action: "approve" });
    setBusy(false);
    if (err) { console.error("approve failed", err); setError(true); return; }
    await onApproved();
  }
  return { busy, error, approve };
}

function Pill({ row }: { row: Translation }) {
  if (row.status === "draft") return <span className={`${styles.pill} ${styles[row.confidence]}`}>{t.confidence[row.confidence]}</span>;
  return <span className={`${styles.pill} ${styles[row.status]}`}>✓ {row.status === "corrected" ? t.correctedBadge : t.verifiedBadge}</span>;
}

function DraftDetails({ row, term }: { row: Translation; term: Term }) {
  return (
    <>
      <p className={styles.label}>{t.hebrewContext}</p>
      <p style={{ margin: 0 }}>{term.clinical_context_he}</p>
      <p className={styles.label}>{t.context}</p>
      <p lang={row.lang} dir="ltr" className={styles.trCtx}>{row.clinical_context}</p>
      {row.status === "draft" && row.drafter_note_he && <p className={styles.note}>{t.drafterNote}: {row.drafter_note_he}</p>}
      {row.reviewer_name && <p className="meta">{he.by} {row.reviewer_name}</p>}
    </>
  );
}

function ListRow({ row, term, open, onToggle, onApproved, onCorrect }: {
  row: Translation; term: Term; open: boolean; onToggle: () => void; onApproved: () => Promise<void>; onCorrect: () => void;
}) {
  const { busy, error, approve } = useApprove(row, onApproved);
  return (
    <section className={`${styles.row} ${open ? styles.open : ""}`}>
      <button type="button" className={styles.rowHead} aria-expanded={open} onClick={onToggle}>
        <span className={styles.rowText}>
          <span className={styles.rowHe}>{term.he}</span>
          <span lang={row.lang} dir="ltr" className={styles.rowTr}>{row.text}</span>
        </span>
        <Pill row={row} />
      </button>
      {open && (
        <div className={styles.rowBody}>
          <DraftDetails row={row} term={term} />
          <div className={styles.two}>
            <button type="button" className={`btn primary ${styles.btnFull}`} disabled={busy} onClick={approve}>✓ {t.approveShort}</button>
            <button type="button" className={`btn ghost ${styles.btnFull}`} disabled={busy} onClick={onCorrect}>✎ {t.correct}</button>
          </div>
          {error && <p className="meta meta-lg" role="alert">{t.error}</p>}
        </div>
      )}
    </section>
  );
}

function QueueItem({ row, term, topicName, pos, total, onApproved, onCorrect, onSkip, onExit }: {
  row: Translation; term: Term; topicName: string; pos: number; total: number;
  onApproved: () => Promise<void>; onCorrect: () => void; onSkip: () => void; onExit: () => void;
}) {
  const { busy, error, approve } = useApprove(row, onApproved);
  return (
    <>
      <div className={styles.queueTop}>
        <button type="button" className="btn ghost" onClick={onExit}>{t.backToList}</button>
        <span className="meta meta-lg">{t.queuePos(pos, total)}</span>
      </div>
      <span className="topic-name">{topicName}</span>
      <h2 className={styles.queueTerm}>{term.he}</h2>
      <section className="card">
        <p className={styles.label}>{t.hebrewContext}</p>
        <p style={{ margin: 0 }}>{term.clinical_context_he}</p>
      </section>
      <section className={`card ${styles.draftCard}`}>
        <div className="card-top"><p className={styles.label}>{t.aiDraft}</p><Pill row={row} /></div>
        <p lang={row.lang} dir="ltr" className={styles.trBig}>{row.text}</p>
        <p lang={row.lang} dir="ltr" className={styles.trCtx}>{row.clinical_context}</p>
        {row.drafter_note_he && <p className={styles.note}>{t.drafterNote}: {row.drafter_note_he}</p>}
      </section>
      {error && <p className="notice" role="alert">{t.error}</p>}
      <div className={styles.footer}>
        <div className={styles.two}>
          <button type="button" className={`btn primary ${styles.btnFull}`} disabled={busy} onClick={approve}>✓ {t.approve}</button>
          <button type="button" className={`btn ghost ${styles.btnFull}`} disabled={busy} onClick={onCorrect}>✎ {t.correct}</button>
        </div>
        <button type="button" className={styles.skip} onClick={onSkip}>{t.skip} ←</button>
      </div>
    </>
  );
}

// מסך C: תיקון התרגום, ההקשר, ההגייה והערה תרבותית
function EditForm({ row, term, onCancel, onSaved, onAudioChanged }: {
  row: Translation; term: Term; onCancel: () => void; onSaved: () => Promise<void>; onAudioChanged: () => Promise<void>;
}) {
  const [text, setText] = useState(row.text);
  const [ctx, setCtx] = useState(row.clinical_context);
  const [translit, setTranslit] = useState(row.translit_he);
  const [cultural, setCultural] = useState(row.cultural_note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const db = supabase();
    if (!db) return;
    setBusy(true); setError(false);
    const { error: err } = await db.rpc("review_translation", {
      p_translation_id: row.id, p_action: "correct", p_text: text, p_clinical_context: ctx,
      p_cultural_note: cultural, p_translit_he: translit,
    });
    setBusy(false);
    if (err) { console.error("correction failed", err); setError(true); return; }
    await onSaved();
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className={styles.queueTop}>
        <h2 className={styles.queueTerm}>{t.editTitle}</h2>
        <button type="button" className="btn ghost" onClick={onCancel}>{t.cancel}</button>
      </div>
      <strong className="review-title">{term.he}</strong>
      <p className="meta meta-lg" style={{ margin: 0 }}>{term.clinical_context_he}</p>
      <label className="field"><span>{t.term}</span>
        <input lang={row.lang} dir="ltr" value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <label className="field"><span>{t.context}</span>
        <textarea lang={row.lang} dir="ltr" value={ctx} onChange={(e) => setCtx(e.target.value)} />
      </label>
      <label className="field"><span>{t.translit}</span>
        <input value={translit} onChange={(e) => setTranslit(e.target.value)} />
      </label>
      <AudioRecorder row={row} onChanged={onAudioChanged} />
      <label className="field"><span>{t.cultural}</span>
        <textarea value={cultural} onChange={(e) => setCultural(e.target.value)} aria-describedby={`np-${row.id}`} />
        <small id={`np-${row.id}`} className="meta">{t.noPatientInfo}</small>
      </label>
      <button type="submit" className={`btn primary ${styles.btnFull}`} disabled={busy || !text.trim()}>{t.saveCorrection}</button>
      {error && <p className="notice" role="alert">{t.error}</p>}
    </form>
  );
}
