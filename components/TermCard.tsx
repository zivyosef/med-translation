"use client";
import { useState } from "react";
import { he } from "@/lib/i18n/he";
import type { Lang, PublicTranslation, Term } from "@/lib/types";
import { audioUrl } from "@/lib/audio";
import { CopyButton } from "./CopyButton";
import { PlayButton } from "./PlayButton";
import { StatusBadge } from "./StatusBadge";
import { ShowPatient } from "./ShowPatient";

interface Props {
  term: Term;
  topicName: string;
  lang: Lang;
  translation?: PublicTranslation;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}

// כרטיס מונח: התרגום המאומת למעלה, ההקשר הקליני מיד אחריו, ואז הרקע למתורגמן
export function TermCard({ term, topicName, lang, translation, isFavorite, onToggleFavorite }: Props) {
  const native = he.langs[lang].native;
  const audio = translation?.audio_path ? audioUrl(translation.audio_path) : null;
  const [showing, setShowing] = useState(false);
  return (
    <article className="stack">
      <div className="term-head">
        <span className="topic-name">{topicName}</span>
        <div className="term-title-row">
          <h1 className="term-he">{term.he}</h1>
          <button type="button" className="fav" aria-pressed={isFavorite} aria-label={isFavorite ? he.favRemove : he.favAdd} onClick={onToggleFavorite}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>
          </button>
        </div>
        {term.en && <span lang="en" dir="ltr" className="term-en">{term.en}</span>}
      </div>

      {term.check_understanding && (
        <p className="check" role="note">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true" className="no-shrink"><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16v.5" /></svg>
          {he.checkUnderstanding}
        </p>
      )}

      <section className="card" aria-label={native}>
        <div className="card-top">
          <span lang={lang} className="card-lang">{native}</span>
          {translation && translation.status !== "draft" && <StatusBadge status={translation.status} />}
        </div>
        {translation ? (
          <>
            <div className="tr-line">
              <span lang={lang} dir="ltr" className="tr-main">{translation.text}</span>
              <CopyButton text={translation.text} label={`${he.copy} ${he.langs[lang].he}`} />
            </div>
            {(translation.translit_he || audio) && (
              <div className="pron-line">
                {audio && <PlayButton src={audio} label={`${he.audio.pronunciation} ${he.langs[lang].he}`} />}
                {translation.translit_he && <span className="row-sub">{translation.translit_he}</span>}
              </div>
            )}
            {translation.status === "draft" && (
              <p className="warn" role="note">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true" className="no-shrink"><path d="M12 3l10 18H2z" /><path d="M12 10v5" /><path d="M12 18v.5" /></svg>
                {he.aiWarning}
              </p>
            )}
            <button type="button" className="btn ghost show-btn" onClick={() => setShowing(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
              {he.showPatient}
            </button>
            {showing && <ShowPatient termHe={term.he} lang={lang} translation={translation} onClose={() => setShowing(false)} />}
            {translation.status !== "draft" && translation.reviewer_name && (
              <span className="meta">{he.by} {translation.reviewer_name}{translation.reviewed_at ? `, ${new Date(translation.reviewed_at).toLocaleDateString("he-IL")}` : ""}</span>
            )}
          </>
        ) : (
          <p className="empty">{he.noVerified}</p>
        )}
      </section>

      <section className="card">
        <div className="block">
          <h2>{he.clinicalContext}</h2>
          <p>{term.clinical_context_he}</p>
        </div>
        {translation?.clinical_context && (
          <div className="tr-line">
            <p lang={lang} dir="ltr" className="ctx-tr">{translation.clinical_context}</p>
            <CopyButton text={translation.clinical_context} label={`${he.copy} ${he.clinicalContext}`} />
          </div>
        )}
      </section>

      <section className="card">
        <div className="block"><h2>{he.explain}</h2><p>{term.explain_he}</p></div>
        {(term.cultural_note || translation?.cultural_note) && (
          <div className="block">
            <h2>{he.culturalNote}</h2>
            {term.cultural_note && <p>{term.cultural_note}</p>}
            {translation?.cultural_note && <p>{translation.cultural_note}</p>}
          </div>
        )}
      </section>
    </article>
  );
}
