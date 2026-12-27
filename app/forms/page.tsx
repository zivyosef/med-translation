"use client";
// טפסים רפואיים מתורגמים: רשימה עם חיפוש, ולכל טופס קישור ל-PDF בכל שפה שקיימת.
// השפה שנבחרה בדף הבית מוצגת ראשונה. admin רואה גם פאנל העלאה.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { he } from "@/lib/i18n/he";
import { supabase } from "@/lib/supabase";
import { load } from "@/lib/storage";
import { score } from "@/lib/normalize";
import { GUIDES } from "@/lib/guides";
import { FORM_LANGS, formUrl, loadForms } from "@/lib/forms";
import type { FormFile, FormLang, Lang, MedForm } from "@/lib/types";
import { BottomNav } from "@/components/BottomNav";
import { FormAdmin } from "@/components/FormAdmin";

const t = he.f;

function langLabel(l: FormLang): string {
  return l === "he" ? t.hebrew : `${he.langs[l].native} · ${he.langs[l].he}`;
}

export default function FormsPage() {
  const db = supabase();
  const [lang, setLang] = useState<Lang | null>(null);
  const [forms, setForms] = useState<MedForm[] | null>(null);
  const [files, setFiles] = useState<FormFile[]>([]);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  const reload = useCallback(async () => {
    try {
      const r = await loadForms();
      setForms(r.forms); setFiles(r.files); setError(false);
    } catch (err) {
      console.error("forms load failed", err);
      setError(true); setForms([]);
    }
  }, []);

  useEffect(() => {
    setLang(load<Lang | null>("lang", null));
    void reload();
    if (!db) return;
    db.rpc("my_role").then(({ data, error: err }) => {
      if (err) { console.warn("role check failed", err); return; }
      setIsAdmin(data === "admin");
    });
  }, [db, reload]);

  // השפה של המטופל קודם, אחר כך עברית, אחר כך השפה השנייה
  const order = useMemo<FormLang[]>(() => (lang ? [lang, "he", ...FORM_LANGS.filter((l) => l !== lang && l !== "he")] : FORM_LANGS), [lang]);

  const shown = useMemo(() => {
    if (!forms) return [];
    if (!query.trim()) return forms;
    return forms.filter((f) => score(query, [f.title_he, f.description_he]) > 0);
  }, [forms, query]);

  const guides = useMemo(
    () => (query.trim() ? GUIDES.filter((g) => score(query, [g.title.he, g.en, g.title.ti, g.title.am, ...g.keywords]) > 0) : GUIDES),
    [query],
  );

  let body: React.ReactNode;
  if (!db) body = <p className="notice">{t.notConfigured}</p>;
  else if (!forms) body = <p className="empty">{he.loading}</p>;
  else if (error) body = <p className="notice" role="alert">{t.loadError}</p>;
  else if (!forms.length) body = <p className="empty">{t.empty}</p>;
  else if (!shown.length) body = <p className="empty">{t.noMatch}</p>;
  else body = (
    <ul className="list">
      {shown.map((f) => (
        <li key={f.id} className="card form-item">
          <h2 className="form-title">{f.title_he}</h2>
          {(f.description_he || f.source) && <p className="form-desc">{[f.description_he, f.source].filter(Boolean).join(" · ")}</p>}
          <div className="form-langs">
            {order.map((l) => {
              const file = files.find((x) => x.form_id === f.id && x.lang === l && x.published);
              const url = file ? formUrl(file.file_path) : null;
              const label = <span lang={l === "he" ? undefined : l}>{langLabel(l)}</span>;
              if (!url) return <span key={l} className="form-lang missing">{label}<span>{t.soon}</span></span>;
              return (
                <a key={l} className={`form-lang${l === lang ? " selected" : ""}`} href={url} target="_blank" rel="noopener noreferrer"
                   aria-label={t.openPdf(l === "he" ? t.hebrewName : he.langs[l].he)}>
                  {label}<span>PDF</span>
                </a>
              );
            })}
          </div>
          {files.some((x) => x.form_id === f.id && x.published && x.translated_by) && (
            <span className="meta">{t.translatedBy} {files.filter((x) => x.form_id === f.id && x.published && x.translated_by).map((x) => x.translated_by).join(", ")}</span>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="shell">
      <header className="top">
        <span className="app-name">{t.title}</span>
        <p className="intro">{t.intro}</p>
        <label className="search">
          <span className="search-label">{t.filter}</span>
          <span className="search-box">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" enterKeyHint="search" />
          </span>
        </label>
      </header>
      <main>
        <h2 className="section-title">{he.g.listTitle}</h2>
        <p className="intro">{he.g.listSub}</p>
        {guides.length ? (
          <ul className="list">
            {guides.map((g) => (
              <li key={g.slug}>
                <Link href={`/forms/${g.slug}`} className="row row-link">
                  <span className="row-he">{g.title.he}</span>
                  {lang && <span lang={lang} dir="ltr" className="row-tr">{g.title[lang]}</span>}
                  <span className="row-draft">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 3l10 18H2z" /><path d="M12 10v5" /><path d="M12 18v.5" /></svg>
                    {he.g.draft}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="empty">{t.noMatch}</p>}
        <h2 className="section-title">{he.g.filesTitle}</h2>
        {body}
        {isAdmin && forms && <FormAdmin forms={forms} files={files} onChanged={reload} />}
      </main>
      <BottomNav active="forms" />
    </div>
  );
}
