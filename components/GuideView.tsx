"use client";
// דף הסבר לטופס הסכמה: כל משפט בשפת המטופל ומתחתיו בעברית, כדי שהצוות יידע מה הוא מראה
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { he } from "@/lib/i18n/he";
import { load, save } from "@/lib/storage";
import { GUIDE_HEADINGS, GUIDE_NOTICE, fullFormUrl, type Guide } from "@/lib/guides";
import type { Lang } from "@/lib/types";
import { BottomNav } from "./BottomNav";

const t = he.g;
const LANGS: Lang[] = ["ti", "am"];

function Warning() {
  return (
    <p className="warn" role="note">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true" className="no-shrink"><path d="M12 3l10 18H2z" /><path d="M12 10v5" /><path d="M12 18v.5" /></svg>
      {t.warning}
    </p>
  );
}

export function GuideView({ guide }: { guide: Guide }) {
  const [lang, setLang] = useState<Lang | null>(null);
  const [showing, setShowing] = useState(false);

  useEffect(() => { setLang(load<Lang | null>("lang", null)); }, []);

  function choose(l: Lang) {
    setLang(l);
    save("lang", l);
  }

  return (
    <div className="shell">
      <header className="top">
        <div className="top-row">
          <Link href="/forms" className="btn ghost back">{he.back}</Link>
          <div className="langs compact" role="group" aria-label={he.langGroup}>
            {LANGS.map((l) => (
              <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => choose(l)}>
                <span className="lang-native" lang={l}>{he.langs[l].native}</span>
                <span className="lang-he">{he.langs[l].he}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="term-head">
          <h1 className="term-he">{guide.title.he}</h1>
          {lang && <span lang={lang} dir="ltr" className="guide-title-tr">{guide.title[lang]}</span>}
          <span lang="en" dir="ltr" className="term-en">{guide.en}</span>
        </div>
      </header>
      <main>
        <Warning />
        {lang ? (
          <button type="button" className="btn primary guide-show" onClick={() => setShowing(true)}>{he.showPatient}</button>
        ) : (
          <p className="notice">{t.pickLang}</p>
        )}
        {guide.sections.map((s) => (
          <section key={s.key} className="card">
            <h2 className="guide-h">
              {GUIDE_HEADINGS[s.key].he}
              {lang && <span lang={lang} dir="ltr">{GUIDE_HEADINGS[s.key][lang]}</span>}
            </h2>
            <ul className="guide-items">
              {s.items.map((it) => (
                <li key={it.he}>
                  {lang && <p lang={lang} dir="ltr" className="guide-tr">{it[lang]}</p>}
                  <p className={lang ? "guide-he" : "guide-tr"}>{it.he}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="notice">{GUIDE_NOTICE.he}</p>
        <section className="card">
          <h2 className="guide-h">{t.fullTitle}</h2>
          {guide.full ? (
            <>
              <p className="warn" role="note">{t.fullNote}</p>
              {(lang ? [lang] : LANGS).map((l) => (
                <div key={l} className="guide-full">
                  <span className="guide-full-lang"><span lang={l}>{he.langs[l].native}</span> · {he.langs[l].he}</span>
                  <div className="guide-full-actions">
                    <a className="btn primary" href={fullFormUrl(guide.slug, l)} target="_blank" rel="noopener noreferrer" aria-label={t.fullShowIn(he.langs[l].he)}>{t.fullShow}</a>
                    <a className="btn ghost" href={fullFormUrl(guide.slug, l)} download={`${guide.slug}-${l}-draft.pdf`} aria-label={t.fullDownloadIn(he.langs[l].he)}>{t.fullDownload}</a>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <p className="empty">{t.fullSoon}</p>
          )}
        </section>
        <p className="meta">{t.basedOn} {guide.form}</p>
      </main>
      <BottomNav active="forms" />
      {lang && showing && <GuidePatient guide={guide} lang={lang} onClose={() => setShowing(false)} />}
    </div>
  );
}

// מסך מלא למטופל: רק השפה שלו, בגדול. האזהרה לצוות נשארת למעלה
function GuidePatient({ guide, lang, onClose }: { guide: Guide; lang: Lang; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);

  return (
    <dialog ref={ref} className="show" aria-label={he.showFor(he.langs[lang].he)} onClose={onClose}>
      <div className="show-inner guide-patient">
        <Warning />
        <div lang={lang} dir="ltr" className="guide-patient-body">
          <h1>{guide.title[lang]}</h1>
          <p className="guide-patient-notice">{GUIDE_NOTICE[lang]}</p>
          {guide.sections.map((s) => (
            <section key={s.key}>
              <h2>{GUIDE_HEADINGS[s.key][lang]}</h2>
              <ul>{s.items.map((it) => <li key={it.he}>{it[lang]}</li>)}</ul>
            </section>
          ))}
        </div>
        <button type="button" className="btn primary show-close guide-close" onClick={() => ref.current?.close()}>{he.closeShow}</button>
      </div>
    </dialog>
  );
}
