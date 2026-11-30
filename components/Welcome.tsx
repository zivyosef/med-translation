"use client";
// מסך פתיחה: קודם מי נכנס (מתורגמן עם מייל, או אורח), ואז לאיזו שפה מתרגמים
import { useState } from "react";
import { he } from "@/lib/i18n/he";
import { supabase } from "@/lib/supabase";
import type { Lang } from "@/lib/types";
import styles from "./Welcome.module.css";

type Step = "who" | "login" | "lang";

// אותיות עבריות ואותיות געז לסירוגין, לפס העליון
const HE = "אבגדהוזחטיכלמנסעפצקרשת";
const ET = "ሀለሐመሠረሰቀበተኀነአከወዐዘየደገጠጰጸፀፈፐ";
const LETTERS = Array.from({ length: 63 }, (_, i) => (i % 2 ? HE[(i * 5) % HE.length] : ET[(i * 7) % ET.length]));

export function Welcome({ signedIn, onDone }: { signedIn: boolean; onDone: (l: Lang) => void }) {
  const db = supabase();
  const [step, setStep] = useState<Step>(signedIn ? "lang" : "who");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);
  const w = he.welcome;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    const { error: err } = await db.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
    if (err) { console.error("magic link failed", err); setError(true); return; }
    setError(false);
    setSent(true);
  }

  return (
    <div className={styles.screen}>
      <div className={styles.pattern} aria-hidden="true">
        {LETTERS.map((c, i) => <span key={i}>{c}</span>)}
      </div>
      <div className={styles.card}>
      <div className={styles.inner}>
          <div className={styles.logo} aria-hidden="true">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2c5d6b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 5h11a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z" /><path d="M11 9v6M8 12h6" />
            </svg>
          </div>
          <h1 className={styles.title}>{he.appName}</h1>
          <div className={styles.scripts}>
            <span>עברית</span><span aria-hidden="true">·</span>
            <span lang="ti">ትግርኛ</span><span aria-hidden="true">·</span>
            <span lang="am">አማርኛ</span>
          </div>
          <p className={styles.sub}>{w.tagline}</p>
          <div className={styles.spacer} />

        {step === "who" && (
          <>
            <p className={styles.question}>{w.who}</p>
            <div className={styles.choices}>
              <button type="button" className={`${styles.choice} ${styles.primary}`} onClick={() => setStep(db ? "login" : "lang")}>
                <span className={styles.choiceMain}>{w.asInterpreter}</span>
                <span className={styles.choiceSub}>{w.asInterpreterSub}</span>
              </button>
              <button type="button" className={styles.choice} onClick={() => setStep("lang")}>
                <span className={styles.choiceMain}>{w.asGuest}</span>
                <span className={styles.choiceSub}>{w.asGuestSub}</span>
              </button>
            </div>
          </>
        )}

        {step === "login" && (
          sent ? (
            <>
              <p className={styles.note}>{w.linkSent}</p>
              <button type="button" className={styles.link} onClick={() => setStep("lang")}>{w.continueMeanwhile}</button>
            </>
          ) : (
            <form className={styles.form} onSubmit={sendLink}>
              <label className={styles.form}>
                <span className={styles.label}>{w.email}</span>
                <input className={styles.input} type="email" dir="ltr" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button type="submit" className={`${styles.choice} ${styles.primary}`}><span className={styles.choiceMain}>{w.sendLink}</span></button>
              {error && <p className={styles.alert} role="alert">{w.linkError}</p>}
              <button type="button" className={styles.link} onClick={() => setStep("who")}>{he.back}</button>
            </form>
          )
        )}

        {step === "lang" && (
          <>
            <p className={styles.question}>{he.chooseLang}</p>
            <div className={styles.langs} role="group" aria-label={he.langGroup}>
              {(["ti", "am"] as const).map((l) => (
                <button key={l} type="button" className={styles.lang} onClick={() => onDone(l)}>
                  <span lang={l} className={styles.langNative}>{he.langs[l].native}</span>
                  <span className={styles.langHe}>{he.langs[l].he}</span>
                </button>
              ))}
            </div>
            {!signedIn && <button type="button" className={styles.link} onClick={() => setStep("who")}>{he.back}</button>}
          </>
        )}
      </div>
      </div>
    </div>
  );
}
