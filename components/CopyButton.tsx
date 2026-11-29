"use client";
import { useState } from "react";
import { he } from "@/lib/i18n/he";

// כפתור העתקה שקט: בלי צליל ובלי רטט, רק שינוי טקסט קצר
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch (err) {
      // אין הרשאה ללוח (למשל דפדפן ישן): אומרים למשתמש במקום להיכשל בשקט
      console.warn("clipboard write failed", err);
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1500);
  }
  return (
    <button type="button" className="btn" onClick={copy} aria-label={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>
      <span aria-live="polite">{state === "done" ? he.copied : state === "failed" ? he.copyFailed : he.copy}</span>
    </button>
  );
}
