import { he } from "@/lib/i18n/he";
import type { Lang, PublicTranslation, Term } from "@/lib/types";
import { CopyButton } from "./CopyButton";
import { StatusBadge } from "./StatusBadge";

interface Props {
  term: Term;
  topicName: string;
  lang: Lang;
  translation?: PublicTranslation;
}

// כרטיס מונח: התרגום המאומת למעלה, ההקשר הקליני מיד אחריו, ואז הרקע למתורגמן
export function TermCard({ term, topicName, lang, translation }: Props) {
  const native = he.langs[lang].native;
  return (
    <article className="stack">
      <div className="term-head">
        <span className="topic-name">{topicName}</span>
        <h1 className="term-he">{term.he}</h1>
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
          {translation && <StatusBadge status={translation.status} />}
        </div>
        {translation ? (
          <>
            <div className="tr-line">
              <span lang={lang} dir="ltr" className="tr-main">{translation.text}</span>
              <CopyButton text={translation.text} label={`${he.copy} ${he.langs[lang].he}`} />
            </div>
            {translation.translit_he && <span className="row-sub">{translation.translit_he}</span>}
            {translation.reviewer_name && (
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
        {term.staff_says.length > 0 && (
          <div className="block"><h2>{he.staffSays}</h2><ul>{term.staff_says.map((s) => <li key={s}>{s}</li>)}</ul></div>
        )}
        {term.patient_says.length > 0 && (
          <div className="block"><h2>{he.patientSays}</h2><ul>{term.patient_says.map((s) => <li key={s}>{s}</li>)}</ul></div>
        )}
        {term.interpreter_note && <div className="block"><h2>{he.interpreterNote}</h2><p>{term.interpreter_note}</p></div>}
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
