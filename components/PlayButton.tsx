"use client";
// השמעת הקלטה: רק בלחיצה, ונעצרת כשיוצאים מהאפליקציה (למשל כשחוזרים לשיחת הטלפון)
import { useEffect, useRef, useState } from "react";
import { he } from "@/lib/i18n/he";

export function PlayButton({ src, label }: { src: string; label: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stop = () => { audio.current?.pause(); };
    const onHide = () => { if (document.visibilityState === "hidden") stop(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);

  // קובץ אחר = נגן חדש
  useEffect(() => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(false);
    setFailed(false);
  }, [src]);

  function toggle() {
    if (playing) { audio.current?.pause(); return; }
    if (!audio.current) {
      const a = new Audio(src);
      a.addEventListener("play", () => setPlaying(true));
      a.addEventListener("pause", () => setPlaying(false));
      a.addEventListener("ended", () => setPlaying(false));
      a.addEventListener("error", () => { console.error("audio playback failed", src, a.error); setFailed(true); setPlaying(false); });
      audio.current = a;
    }
    audio.current.currentTime = 0;
    audio.current.play().catch((err: unknown) => { console.error("audio play rejected", err); setFailed(true); });
  }

  return (
    <span className="play-wrap">
      <button type="button" className="btn play" onClick={toggle} aria-pressed={playing} aria-label={`${playing ? he.audio.stop : he.audio.play} ${label}`}>
        {playing ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
        )}
        <span>{playing ? he.audio.stop : he.audio.play}</span>
      </button>
      {failed && <small className="meta" role="alert">{he.audio.playFailed}</small>}
    </span>
  );
}
