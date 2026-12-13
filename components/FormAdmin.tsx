"use client";
// העלאת טפסים (admin בלבד; RLS בשרת חוסם כל אחד אחר).
// בוחרים טופס קיים או יוצרים חדש, בוחרים שפה ו-PDF, ומעלים. קובץ קודם באותה שפה מוחלף ונמחק.
import { useState } from "react";
import { he } from "@/lib/i18n/he";
import { supabase } from "@/lib/supabase";
import { FORMS_BUCKET, FORM_LANGS, MAX_FORM_BYTES, formPath } from "@/lib/forms";
import type { FormFile, FormLang, MedForm } from "@/lib/types";

const t = he.f;
const NEW = 0;

function langName(l: FormLang): string {
  return l === "he" ? t.hebrewName : he.langs[l].he;
}

export function FormAdmin({ forms, files, onChanged }: { forms: MedForm[]; files: FormFile[]; onChanged: () => Promise<void> }) {
  const db = supabase();
  const [formId, setFormId] = useState<number>(forms[0]?.id ?? NEW);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [source, setSource] = useState("");
  const [lang, setLang] = useState<FormLang>("ti");
  const [translator, setTranslator] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  if (!db) return null;

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!db || !file) return;
    if (file.type !== "application/pdf") { setMsg({ ok: false, text: t.notPdf }); return; }
    if (file.size > MAX_FORM_BYTES) { setMsg({ ok: false, text: t.tooBig }); return; }
    setBusy(true); setMsg(null);
    try {
      let id = formId;
      if (id === NEW) {
        const { data, error } = await db.from("forms")
          .insert({ title_he: title.trim(), description_he: desc.trim(), source: source.trim() })
          .select("id").single();
        if (error) throw error;
        id = (data as { id: number }).id;
      }
      const path = formPath(id, lang);
      const up = await db.storage.from(FORMS_BUCKET).upload(path, file, { contentType: "application/pdf" });
      if (up.error) throw up.error;
      const old = files.find((x) => x.form_id === id && x.lang === lang);
      const { error } = await db.from("form_files").upsert(
        { form_id: id, lang, file_path: path, translated_by: translator.trim(), published: publish, uploaded_at: new Date().toISOString() },
        { onConflict: "form_id,lang" },
      );
      if (error) {
        // הקובץ עלה אבל לא קושר: מוחקים אותו כדי לא להשאיר קובץ יתום
        const rm = await db.storage.from(FORMS_BUCKET).remove([path]);
        if (rm.error) console.error("orphan form file not removed", path, rm.error);
        throw error;
      }
      if (old && old.file_path !== path) {
        const rm = await db.storage.from(FORMS_BUCKET).remove([old.file_path]);
        if (rm.error) console.warn("old form file not removed", old.file_path, rm.error);
      }
      setFormId(id); setTitle(""); setDesc(""); setSource(""); setFile(null);
      setMsg({ ok: true, text: t.uploaded });
      await onChanged();
    } catch (err) {
      console.error("form upload failed", err);
      setMsg({ ok: false, text: t.uploadError });
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(f: FormFile) {
    if (!db) return;
    const { error } = await db.from("form_files").update({ published: !f.published }).eq("id", f.id);
    if (error) { console.error("publish toggle failed", error); setMsg({ ok: false, text: t.actionError }); return; }
    await onChanged();
  }

  async function removeFile(f: FormFile) {
    if (!db) return;
    const { error } = await db.from("form_files").delete().eq("id", f.id);
    if (error) { console.error("form file delete failed", error); setMsg({ ok: false, text: t.actionError }); return; }
    const rm = await db.storage.from(FORMS_BUCKET).remove([f.file_path]);
    if (rm.error) console.warn("form file not removed from storage", f.file_path, rm.error);
    await onChanged();
  }

  return (
    <section className="card" aria-labelledby="form-admin-title">
      <h2 id="form-admin-title" className="form-title">{t.admin}</h2>
      <p className="form-desc">{t.adminHint}</p>
      <form className="stack" onSubmit={upload}>
        <label className="field">
          <span>{t.pickForm}</span>
          <select value={formId} onChange={(e) => setFormId(Number(e.target.value))}>
            {forms.map((f) => <option key={f.id} value={f.id}>{f.title_he}</option>)}
            <option value={NEW}>{t.newForm}</option>
          </select>
        </label>
        {formId === NEW && (
          <>
            <label className="field"><span>{t.newTitle}</span><input required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="field"><span>{t.newDesc}</span><input value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
            <label className="field"><span>{t.source}</span><input value={source} onChange={(e) => setSource(e.target.value)} /></label>
          </>
        )}
        <label className="field">
          <span>{t.lang}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as FormLang)}>
            {FORM_LANGS.map((l) => <option key={l} value={l}>{langName(l)}</option>)}
          </select>
        </label>
        <label className="field"><span>{t.translator}</span><input value={translator} onChange={(e) => setTranslator(e.target.value)} /></label>
        <label className="field">
          <span>{t.file}</span>
          <input type="file" accept="application/pdf" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label className="check-line"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />{t.publishNow}</label>
        <button type="submit" className="btn primary" disabled={busy || !file}>{busy ? t.uploading : t.upload}</button>
        {msg && <p className={msg.ok ? "notice" : "warn"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      </form>

      {files.length > 0 && (
        <ul className="list">
          {files.map((f) => (
            <li key={f.id} className="form-admin-row">
              <span>{forms.find((x) => x.id === f.form_id)?.title_he} · {langName(f.lang)}{f.published ? "" : ` · ${t.notPublished}`}</span>
              <button type="button" className="btn ghost" onClick={() => togglePublish(f)}>{f.published ? t.unpublish : t.publish}</button>
              {confirming === f.id ? (
                <>
                  <span>{t.removeAsk}</span>
                  <button type="button" className="btn" onClick={() => { setConfirming(null); void removeFile(f); }}>{t.removeYes}</button>
                  <button type="button" className="btn ghost" onClick={() => setConfirming(null)}>{t.removeNo}</button>
                </>
              ) : (
                <button type="button" className="btn ghost" onClick={() => setConfirming(f.id)}>{t.remove}</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
