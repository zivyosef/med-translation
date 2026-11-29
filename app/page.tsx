"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { he } from "@/lib/i18n/he";
import { score } from "@/lib/normalize";
import { load, save } from "@/lib/storage";
import { useGlossary } from "@/lib/useGlossary";
import type { Lang, PublicTranslation, Term } from "@/lib/types";
import { TermCard } from "@/components/TermCard";
import { NumbersCard } from "@/components/NumbersCard";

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
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ kind: "search" });
  const [recent, setRecent] = useState<number[]>([]);
  const [phone, setPhone] = useState(false);
  const wakeLock = useRef<WakeLockSentinel | null>(null);

  // טעינת הבחירות שנשמרו בטלפון
  useEffect(() => {
    setLang(load<Lang | null>("lang", null));
    setRecent(load<number[]>("recent", []));
    setPhone(load<boolean>("phone", false));
    setView(readHash());
    setReady(true);
    const onHash = () => setView(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function chooseLang(l: Lang) { setLang(l); save("lang", l); }

  // מצב שיחה: החיפוש עובר למטה, לאזור האגודל, לעבודה ביד אחת
  function togglePhone() {
    setPhone((p) => { save("phone", !p); return !p; });
  }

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

  // חיפוש דו-כיווני: עברית, אנגלית, ורק התרגומים המאומתים בשפה הנבחרת
  const results = useMemo(() => {
    if (!data || !query.trim()) return [];
    return data.terms
      .map((t) => {
        const tr = trByTerm.get(t.id);
        const s = Math.max(score(query, [t.he, ...t.aliases]) + 0.5, score(query, [t.en, ...t.en_aliases, tr?.text ?? ""]));
        return { t, s: s > 0.5 ? s : 0 };
      })
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || a.t.id - b.t.id)
      .map((r) => r.t);
  }, [data, query, trByTerm]);

  function openTerm(id: number) {
    const next = [id, ...recent.filter((r) => r !== id)].slice(0, 10);
    setRecent(next); save("recent", next);
    window.location.hash = `t=${id}`;
  }

  if (!ready) return null;

  // מסך ראשון: בחירת שפה לפני הכול
  if (!lang) {
    return (
      <div className="shell">
        <div className="top welcome">
          <h1 className="app-name">{he.appName}</h1>
          <p>{he.chooseLang}</p>
          <LangButtons lang={null} onChange={chooseLang} />
        </div>
      </div>
    );
  }

  const row = (t: Term) => {
    const tr = trByTerm.get(t.id);
    return (
      <li key={t.id}>
        <button type="button" className="row" onClick={() => openTerm(t.id)}>
          <span className="row-he">{t.he}</span>
          {tr ? <span lang={lang} dir="ltr" className="row-tr">{tr.text}</span> : null}
          {t.en && <span lang="en" dir="ltr" className="row-sub">{t.en}</span>}
        </button>
      </li>
    );
  };

  let body: React.ReactNode;
  if (!data) body = <p className="empty">{he.loading}</p>;
  else if (view.kind === "term") {
    const t = data.terms.find((x) => x.id === view.id);
    body = t ? <TermCard term={t} topicName={topicName(t.topic_id)} lang={lang} translation={trByTerm.get(t.id)} /> : <p className="empty">{he.noResults}</p>;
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
        <NumbersCard />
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
    const rec = recent.map((id) => data.terms.find((t) => t.id === id)).filter((t): t is Term => Boolean(t));
    body = (
      <>
        {rec.length > 0 && (<><h2 className="section-title">{he.recent}</h2><ul className="list">{rec.map(row)}</ul></>)}
        <NumbersCard />
      </>
    );
  }

  return (
    <div className={`shell${phone ? " phone" : ""}`}>
      <header className="top">
        <div className="top-row">
          <span className="app-name">{he.appName}</span>
          <button type="button" className="phone-toggle" aria-pressed={phone} onClick={togglePhone}>{he.phoneMode}</button>
        </div>
        {!phone && <LangButtons lang={lang} onChange={chooseLang} />}
        <label className="search">
          <span className="search-label">{he.searchLabel(he.langs[lang].native)}</span>
          <span className="search-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input
              type="search" value={query} placeholder={he.searchPlaceholder} enterKeyHint="search" autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value);
                // הקלדה תמיד מחזירה למסך התוצאות
                if (view.kind !== "search") { history.replaceState(null, "", window.location.pathname); setView({ kind: "search" }); }
              }}
            />
            {query && <button type="button" className="clear" aria-label={he.clearSearch} onClick={() => setQuery("")}>×</button>}
          </span>
        </label>
      </header>

      <main>
        {data?.offline && !error && <p className="notice">{he.notConfigured}</p>}
        {error && <p className="notice" role="alert">{he.loadError}</p>}
        {view.kind !== "search" && <a href="#" className="btn ghost back" onClick={(e) => { e.preventDefault(); history.back(); }}>{he.back}</a>}
        {body}
      </main>

      <nav className="nav" aria-label={he.navLabel}>
        <a href="#" aria-current={view.kind === "search" || view.kind === "term" ? "page" : undefined}>{he.nav.search}</a>
        <a href="#topics" aria-current={view.kind === "topics" || view.kind === "topic" ? "page" : undefined}>{he.nav.topics}</a>
        <Link href="/validate">{he.nav.validate}</Link>
      </nav>
    </div>
  );
}

function LangButtons({ lang, onChange }: { lang: Lang | null; onChange: (l: Lang) => void }) {
  return (
    <div className="langs" role="group" aria-label={he.langGroup}>
      {(["ti", "am"] as const).map((l) => (
        <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => onChange(l)}>
          <span lang={l} className="lang-native">{he.langs[l].native}</span>
          <span className="lang-he">{he.langs[l].he}</span>
        </button>
      ))}
    </div>
  );
}
