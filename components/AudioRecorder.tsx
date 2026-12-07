"use client";
// הקלטת הגייה במסך התיקון (למתקפים בלבד). עד 10 שניות, רק המונח.
// שמירה = העלאה לאחסון ואז set_translation_audio בשרת, שכותבת גם ליומן.
import { useEffect, useRef, useState } from "react";
import { he } from "@/lib/i18n/he";
import { supabase } from "@/lib/supabase";
import { AUDIO_BUCKET, MAX_SECONDS, audioPath, audioUrl, pickFormat, type AudioFormat } from "@/lib/audio";
import type { Translation } from "@/lib/types";
import { PlayButton } from "./PlayButton";

const t = he.audio;
type State =
  | { kind: "idle" }
  | { kind: "recording"; seconds: number }
  | { kind: "recorded"; blob: Blob; url: string }
  | { kind: "saving" };

export function AudioRecorder({ row, onChanged }: { row: Translation; onChanged: () => Promise<void> }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [format, setFormat] = useState<AudioFormat | null>(null);
  const [supported, setSupported] = useState(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const previewUrl = useRef<string | null>(null);

  useEffect(() => {
    const f = pickFormat();
    setFormat(f);
    setSupported(Boolean(f && navigator.mediaDevices?.getUserMedia));
  }, []);

  function releaseMic() {
    if (timer.current !== null) { window.clearInterval(timer.current); timer.current = null; }
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
  }

  function clearPreview() {
    if (previewUrl.current) { URL.revokeObjectURL(previewUrl.current); previewUrl.current = null; }
  }

  // יוצאים מהמסך או מהאפליקציה באמצע הקלטה: עוצרים ומשחררים את המיקרופון
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden" && recorder.current?.state === "recording") recorder.current.stop(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (recorder.current?.state === "recording") recorder.current.stop();
      releaseMic();
      clearPreview();
    };
  }, []);

  async function start() {
    if (!format) return;
    setError(null); setSavedMsg(null);
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      console.error("microphone access failed", err);
      setError(err instanceof DOMException && err.name === "NotAllowedError" ? t.micDenied : t.micError);
      return;
    }
    stream.current = s;
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(s, { mimeType: format.mimeType });
    rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    rec.onstop = () => {
      releaseMic();
      const blob = new Blob(chunks, { type: format.contentType });
      if (blob.size === 0) { setError(t.recordError); setState({ kind: "idle" }); return; }
      clearPreview();
      const url = URL.createObjectURL(blob);
      previewUrl.current = url;
      setState({ kind: "recorded", blob, url });
    };
    rec.onerror = (e) => { console.error("recording failed", e); releaseMic(); setError(t.recordError); setState({ kind: "idle" }); };
    recorder.current = rec;
    rec.start();
    setState({ kind: "recording", seconds: 0 });
    const startedAt = Date.now();
    timer.current = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt) / 1000);
      if (sec >= MAX_SECONDS) { if (rec.state === "recording") rec.stop(); return; }
      setState({ kind: "recording", seconds: sec });
    }, 250);
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function discard() {
    clearPreview();
    setState({ kind: "idle" });
  }

  async function removeFile(path: string) {
    const db = supabase();
    if (!db) return;
    const { error: err } = await db.storage.from(AUDIO_BUCKET).remove([path]);
    // הקובץ כבר לא מקושר לשום תרגום, אז זה לא חוסם את המתקף. רק רושמים
    if (err) console.warn("could not remove old audio file", path, err);
  }

  async function saveRecording() {
    const db = supabase();
    if (state.kind !== "recorded" || !db || !format) return;
    const blob = state.blob;
    setState({ kind: "saving" }); setError(null);
    const path = audioPath(row.lang, row.term_id, format.ext);
    const up = await db.storage.from(AUDIO_BUCKET).upload(path, blob, { contentType: format.contentType, cacheControl: "31536000", upsert: false });
    if (up.error) {
      console.error("audio upload failed", up.error);
      setError(t.saveError); setState({ kind: "recorded", blob, url: previewUrl.current ?? "" });
      return;
    }
    const { error: err } = await db.rpc("set_translation_audio", { p_translation_id: row.id, p_audio_path: path });
    if (err) {
      console.error("linking audio failed", err);
      await removeFile(path);
      setError(t.saveError); setState({ kind: "recorded", blob, url: previewUrl.current ?? "" });
      return;
    }
    if (row.audio_path && row.audio_path !== path) await removeFile(row.audio_path);
    clearPreview();
    setState({ kind: "idle" });
    setSavedMsg(t.saved);
    await onChanged();
  }

  async function deleteRecording() {
    const db = supabase();
    if (!db || !row.audio_path) return;
    const old = row.audio_path;
    setConfirmDelete(false);
    setState({ kind: "saving" }); setError(null); setSavedMsg(null);
    const { error: err } = await db.rpc("set_translation_audio", { p_translation_id: row.id, p_audio_path: null });
    if (err) { console.error("removing audio failed", err); setError(t.saveError); setState({ kind: "idle" }); return; }
    await removeFile(old);
    setState({ kind: "idle" });
    setSavedMsg(t.deleted);
    await onChanged();
  }

  const current = row.audio_path ? audioUrl(row.audio_path) : null;
  const busy = state.kind === "saving";

  return (
    <section className="card recorder" aria-labelledby={`rec-${row.id}`}>
      <h3 id={`rec-${row.id}`} className="rec-title">{t.title}</h3>
      <p className="meta" style={{ margin: 0 }}>{t.hint(MAX_SECONDS)}</p>

      {!supported && <p className="notice">{t.unsupported}</p>}

      {supported && state.kind === "recording" && (
        <div className="rec-live" role="status">
          <span className="rec-dot" aria-hidden="true" />
          <span>{t.recording(state.seconds, MAX_SECONDS)}</span>
          <button type="button" className="btn primary" onClick={stop}>{t.stopRec}</button>
        </div>
      )}

      {supported && state.kind === "recorded" && (
        <div className="rec-row">
          <PlayButton src={state.url} label={t.newOne} />
          <button type="button" className="btn primary" onClick={saveRecording}>{t.save}</button>
          <button type="button" className="btn ghost" onClick={discard}>{t.again}</button>
        </div>
      )}

      {supported && (state.kind === "idle" || state.kind === "saving") && (
        <div className="rec-row">
          <button type="button" className="btn rec-btn" onClick={start} disabled={busy}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0" /><path d="M12 17.5V21" /></svg>
            <span>{current ? t.recordNew : t.record}</span>
          </button>
          {busy && <span className="meta" role="status">{t.saving}</span>}
        </div>
      )}

      {current && state.kind !== "recording" && (
        <div className="rec-row">
          <span className="meta">{t.current}</span>
          <PlayButton src={current} label={t.current} />
          {!confirmDelete && <button type="button" className="btn ghost" onClick={() => { setSavedMsg(null); setConfirmDelete(true); }} disabled={busy}>{t.remove}</button>}
        </div>
      )}
      {current && confirmDelete && (
        <div className="rec-row" role="group" aria-label={t.removeAsk}>
          <span>{t.removeAsk}</span>
          <button type="button" className="btn primary" onClick={deleteRecording}>{t.removeYes}</button>
          <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>{t.removeNo}</button>
        </div>
      )}

      {savedMsg && <p className="meta" role="status">{savedMsg}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}
