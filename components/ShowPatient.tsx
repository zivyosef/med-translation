"use client";
// מסך מלא להפנות אל המטופל: התרגום בגדול, וההגדרה בשפה שלו.
// טיוטת AI נשארת מסומנת גם כאן, כדי שהצוות לא יסמוך עליה בלי לבדוק.
import { useEffect, useRef } from "react";
import { he } from "@/lib/i18n/he";
import type { Lang, PublicTranslation } from "@/lib/types";

interface Props {
  termHe: string;
  lang: Lang;
  translation: PublicTranslation;
  onClose: () => void;
}

export function ShowPatient({ termHe, lang, translation, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);

  return (
    <dialog ref={ref} className="show" aria-label={he.showFor(he.langs[lang].he)} onClose={onClose}>
      <div className="show-inner">
        <p className="show-he">{termHe}</p>
        <p lang={lang} dir="ltr" className="show-tr">{translation.text}</p>
        {translation.explain && <p lang={lang} dir="ltr" className="show-ctx">{translation.explain}</p>}
        {translation.status === "draft" && <p className="warn" role="note">{he.aiWarning}</p>}
        {translation.status !== "draft" && translation.explain && translation.explain_status === "draft" && <p className="warn" role="note">{he.definitionDraft}</p>}
        <button type="button" className="btn primary show-close" onClick={() => ref.current?.close()}>{he.closeShow}</button>
      </div>
    </dialog>
  );
}
