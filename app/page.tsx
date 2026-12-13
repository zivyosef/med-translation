"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { he } from "@/lib/i18n/he";
import { searchTerms } from "@/lib/search";
import { audioUrl } from "@/lib/audio";
import { load, save } from "@/lib/storage";
import { useGlossary } from "@/lib/useGlossary";
import type { Lang, PublicTranslation, Term } from "@/lib/types";
import { TermCard } from "@/components/TermCard";
import { Welcome } from "@/components/Welcome";
import { BottomNav } from "@/components/BottomNav";
import { CopyButton } from "@/components/CopyButton";
import { PlayButton } from "@/components/PlayButton";
import { supabase } from "@/lib/supabase";

// ניווט פשוט לפי ה-hash בכתובת, כך שכפתור "חזרה" של הטלפון עובד
type View = { kind: "search" } | { kind: "term"; id: number } | { kind: "topics" } | { kind: "topic"; id: number };
function readHash(): View {
  const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  const [k, v] = h.split("=");
  if (k === "t" && Number(v)) return { kind: "term", id: Number(v) };
  if (k === "topic" && Number(v)) return { kind: "topic", id: Number(v) };
  if (k === "topics") return { kind: "topics" };
  return { kind: "search" };
}

export default function Home() {
  const { data, error } = useGlossary();
  const [lang, setLang] = useState<Lang | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ kind: "search" });
  const [recent, setRecent] = useState<number[]>([]);
  const [favs, setFavs] = useState<number[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // טעינת הבחירות שנשמרו בטלפון
  useEffect(() => {
    setLang(load<Lang | null>("lang", null));
    setRecent(load<number[]>("recent", []));
    setFavs(load<number[]>("favs", []));
    setView(readHash());
    // מתורגמן שחזר מהקישור במייל: מדלגים ישר לבחירת שפה
    const db = supabase();
    if (db) {
      db.auth.getSession()
        .then(({ data: s }) => setSignedIn(Boolean(s.session)))
        .catch((err: unknown) => console.warn("session check failed", err))
        .finally(() => setReady(true));
    } else {
      setReady(true);
    }
    const onHash = () => setView(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function chooseLang(l: Lang) { setLang(l); save("lang", l); }

  // מסך החיפוש נפתח עם הסמן בתיבה: מקלידים מיד, בלי לחיצה נוספת
  const onSearchScreen = ready && Boolean(lang) && view.kind === "search";
  useEffect(() => {
    if (onSearchScreen) searchRef.current?.focus({ preventScroll: true });
  }, [onSearchScreen]);

  // המסך לא נכבה כל עוד כרטיס מונח פתוח (Wake Lock). בדפדפן שלא תומך, פשוט לא קורה כלום
  const cardOpen = view.kind === "term";
  useEffect(() => {
    if (!cardOpen || !("wakeLock" in navigator)) return;
    const request = () => {
      navigator.wakeLock.request("screen")
        .then((lock) => { wakeLock.current = lock; })
        .catch((err: unknown) => console.info("wake lock unavailable", err));
    };
    request();
    // הנעילה משתחררת כשיוצאים מהאפליקציה. מבקשים שוב כשחוזרים
    const onVis = () => { if (document.visibilityState === "visible") request(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      wakeLock.current?.release().catch((err: unknown) => console.info("wake lock release", err));
      wakeLock.current = null;
    };
  }, [cardOpen]);

  const trByTerm = useMemo(() => {
    const m = new Map<number, PublicTranslation>();
    data?.translations.filter((t) => t.lang === lang).forEach((t) => m.set(t.term_id, t));
    return m;
  }, [data, lang]);

  const topicName = (id: number) => data?.topics.find((t) => t.id === id)?.name_he ?? "";

  // חיפוש דו-כיווני וסלחני (שגיאות כתיב, כתיב מלא/חסר, אותיות שימוש), תוך כדי הקלדה
  const results = useMemo(() => (data ? searchTerms(query, data.terms, trByTerm) : []), [data, query, trByTerm]);

  // התפקיד נקבע בשרת: מתקף רואה כמה טיוטות מחכות לו
  useEffect(() => {
    const db = supabase();
    if (!db || !signedIn) { setRole(null); return; }
    db.rpc("my_role").then(({ data: r, error: err }) => {
      if (err) { console.warn("role check failed", err); return; }
      setRole(typeof r === "string" ? r : null);
    });
  }, [signedIn]);

  // מועדפים: נשמרים רק בטלפון
  function toggleFav(id: number) {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs];
    setFavs(next); save("favs", next);
  }

  async function signOut() {
    await supabase()?.auth.signOut().catch((err: unknown) => console.warn("sign out failed", err));
    setSignedIn(false);
  }

  function openTerm(id: number) {
    const next = [id, ...recent.filter((r) => r !== id)].slice(0, 10);
    setRecent(next); save("recent", next);
    window.location.hash = `t=${id}`;
  }

  if (!ready) return null;

  // מסך פתיחה: מתורגמן או אורח, ואז בחירת שפה
  if (!lang) return <Welcome signedIn={signedIn} onDone={chooseLang} />;

  // שורת תוצאה: התרגום, העתקה והשמעה כבר בשורה, כדי שלא צריך לפתוח את הכרטיס
  const row = (t: Term) => {
    const tr = trByTerm.get(t.id);
    const audio = tr?.audio_path ? audioUrl(tr.audio_path) : null;
    return (
      <li key={t.id} className="row quick">
        <button type="button" className="row-main" onClick={() => openTerm(t.id)}>
          <span className="row-he">{t.he}</span>
          {tr ? <span lang={lang} dir="ltr" className="row-tr">{tr.text}</span> : null}
          {tr?.status === "draft" && (
            <span className="row-draft">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="no-shrink"><path d="M12 3l10 18H2z" /><path d="M12 10v5" /><path d="M12 18v.5" /></svg>
              {he.notVerifiedShort}
            </span>
          )}
          {t.en && <span lang="en" dir="ltr" className="row-sub">{t.en}</span>}
        </button>
        {tr && (
          <span className="row-actions">
            <CopyButton text={tr.text} label={`${he.copy} ${t.he} ${he.langs[lang].he}`} />
            {audio && <PlayButton src={audio} label={`${he.audio.pronunciation} ${t.he}`} />}
          </span>
        )}
      </li>
    );
  };

  let body: React.ReactNode;
  if (!data) body = <p className="empty">{he.loading}</p>;
  else if (view.kind === "term") {
    const t = data.terms.find((x) => x.id === view.id);
    body = t
      ? <TermCard term={t} topicName={topicName(t.topic_id)} lang={lang} translation={trByTerm.get(t.id)} isFavorite={favs.includes(t.id)} onToggleFavorite={() => toggleFav(t.id)} />
      : <p className="empty">{he.noResults}</p>;
  } else if (view.kind === "topics") {
    body = (
      <>
        <h1 className="section-title">{he.nav.topics}</h1>
        <ul className="list">
          {data.topics.map((tp) => (
            <li key={tp.id}><a className="row row-link" href={`#topic=${tp.id}`}>
              <span className="row-he">{tp.name_he}</span>
              <span className="row-sub">{he.termsCount(data.terms.filter((t) => t.topic_id === tp.id).length)}</span>
            </a></li>
          ))}
        </ul>
      </>
    );
  } else if (view.kind === "topic") {
    body = (
      <>
        <h1 className="section-title">{topicName(view.id)}</h1>
        <ul className="list">{data.terms.filter((t) => t.topic_id === view.id).map(row)}</ul>
      </>
    );
  } else if (query.trim()) {
    body = results.length ? <ul className="list">{results.map(row)}</ul> : <p className="empty">{he.noResults}</p>;
  } else {
    const pick = (ids: number[]) => ids.map((id) => data.terms.find((t) => t.id === id)).filter((t): t is Term => Boolean(t));
    const topicCards = (
      <>
        <h2 className="section-title">{he.nav.topics}</h2>
        <ul className="topic-grid">
          {data.topics.map((tp, i) => (
            <li key={tp.id}>
              <a className={`topic-card tone-${i % 3}`} href={`#topic=${tp.id}`}>
                <span className="topic-card-name">{tp.name_he}</span>
                <span className="topic-card-count">{he.termsCount(data.terms.filter((t) => t.topic_id === tp.id).length)}</span>
              </a>
            </li>
          ))}
        </ul>
      </>
    );
    if (signedIn) {
      // מסך אישי למתורגמן מחובר
      const drafts = data.translations.filter((t) => t.lang === lang && t.status === "draft").length;
      body = (
        <>
          <div className="hello-row">
            <span className="hello">{he.hello}</span>
            <button type="button" className="phone-toggle" onClick={signOut}>{he.signOut}</button>
          </div>
          {(role === "validator" || role === "admin") && (
            <section className="card validate-card">
              <h2 className="section-title">{he.myValidation}</h2>
              <p className="validate-count">{he.pendingCount(drafts, he.langs[lang].he)}</p>
              <Link href="/validate" className="btn primary">{he.goValidate}</Link>
            </section>
          )}
          {role === "pending" && <p className="notice">{he.accountPending}</p>}
          <h2 className="section-title">{he.favorites}</h2>
          {favs.length ? <ul className="list">{pick(favs).map(row)}</ul> : <p className="empty">{he.noFavorites}</p>}
          {recent.length > 0 && (<><h2 className="section-title">{he.recent}</h2><ul className="list">{pick(recent).map(row)}</ul></>)}
          {topicCards}
        </>
      );
    } else {
      // מסך ראשי לצוות: החיפוש למעלה, ומתחתיו מה שחוזרים אליו (אחרונים), טפסים ונושאים
      body = (
        <>
          {recent.length > 0 && (<><h2 className="section-title">{he.recent}</h2><ul className="list">{pick(recent).slice(0, 5).map(row)}</ul></>)}
          <Link href="/forms" className="forms-teaser">
            <span className="topic-card-name">{he.formsTeaser}</span>
            <span className="topic-card-count">{he.formsTeaserSub}</span>
          </Link>
          {topicCards}
        </>
      );
    }
  }

  return (
    <div className="shell">
      <header className="top">
        <div className="top-row">
          <span className="app-name">{he.appName}</span>
          <LangButtons lang={lang} onChange={chooseLang} />
        </div>
        <label className="search">
          <span className="search-label">{he.searchLabel(he.langs[lang].native)}</span>
          <span className="search-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input
              ref={searchRef} type="search" value={query} placeholder={he.searchPlaceholder} enterKeyHint="search"
              autoComplete="off" autoCorrect="off" spellCheck={false} aria-describedby="search-hint"
              onKeyDown={(e) => {
                // Enter פותח מיד את התוצאה הראשונה
                if (e.key === "Enter" && results[0]) { e.preventDefault(); searchRef.current?.blur(); openTerm(results[0].id); }
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                // הקלדה תמיד מחזירה למסך התוצאות
                if (view.kind !== "search") { history.replaceState(null, "", window.location.pathname); setView({ kind: "search" }); }
              }}
            />
            {query && <button type="button" className="clear" aria-label={he.clearSearch} onClick={() => { setQuery(""); searchRef.current?.focus(); }}>×</button>}
          </span>
          <span id="search-hint" className="sr-only">{he.searchHint}. {he.openFirst}</span>
        </label>
      </header>

      <main>
        {data?.offline && !error && <p className="notice">{he.notConfigured}</p>}
        {error && <p className="notice" role="alert">{he.loadError}</p>}
        {view.kind !== "search" && <a href="#" className="btn ghost back" onClick={(e) => { e.preventDefault(); history.back(); }}>{he.back}</a>}
        {body}
      </main>

      <BottomNav active={view.kind === "topics" || view.kind === "topic" ? "topics" : "search"} onHome />
    </div>
  );
}

function LangButtons({ lang, onChange }: { lang: Lang | null; onChange: (l: Lang) => void }) {
  return (
    <div className="langs compact" role="group" aria-label={he.langGroup}>
      {(["ti", "am"] as const).map((l) => (
        <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => onChange(l)}>
          <span lang={l} className="lang-native">{he.langs[l].native}</span>
          <span className="lang-he">{he.langs[l].he}</span>
        </button>
      ))}
    </div>
  );
}
