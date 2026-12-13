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

      {/* הגדרה מורחבת של המונח, בשפת היעד ובעברית (במקום "הקשר קליני": החלטת מנהלת הפרויקט, 13.12.2026) */}
      <section className="card">
        <div className="block"><h2>{he.definition}</h2></div>
        {translation?.explain && (
          <>
            <div className="tr-line">
              <p lang={lang} dir="ltr" className="ctx-tr">{translation.explain}</p>
              <CopyButton text={translation.explain} label={`${he.copy} ${he.definition} ${he.langs[lang].he}`} />
            </div>
            {translation.explain_status === "draft" && translation.status !== "draft" && (
              <p className="warn" role="note">{he.definitionDraft}</p>
            )}
          </>
        )}
        {term.explain_he && (
          <div className="tr-line">
            <p className="ctx-tr">{term.explain_he}</p>
            <CopyButton text={term.explain_he} label={`${he.copy} ${he.definition}`} />
          </div>
        )}
      </section>

      {/* "לוודא הבנה" הוסר מהכרטיס (החלטת מנהלת הפרויקט, 13.12.2026). השדה נשאר במסד */}
      {(term.cultural_note || translation?.cultural_note) && (
        <section className="card">
          <div className="block">
            <h2>{he.culturalNote}</h2>
            {term.cultural_note && <p>{term.cultural_note}</p>}
            {translation?.cultural_note && <p>{translation.cultural_note}</p>}
          </div>
        </section>
      )}
    </article>
  );
}
