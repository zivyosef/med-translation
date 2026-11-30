"use client";
// טוען נושאים, מונחים ותרגומים מאומתים. אם אין חיבור ל-Supabase, מציג את המונחים בעברית מהקובץ המקומי
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { PublicTranslation, Term, Topic } from "./types";
import localTerms from "@/data/terms_he.json";

export interface Glossary {
  topics: Topic[];
  terms: Term[];
  translations: PublicTranslation[];
  offline: boolean; // true = לא מחובר למסד, רק עברית
}

interface LocalTerm {
  id: number; topic: string; he: string; en: string; explain: string; clinical_context: string;
  staff_says: string[]; patient_says: string[]; check_understanding: boolean;
  interpreter_note: string; cultural_note: string;
}

function fromLocal(): Glossary {
  const names: string[] = [];
  const terms = (localTerms as LocalTerm[]).map((t) => {
    if (!names.includes(t.topic)) names.push(t.topic);
    return {
      id: t.id, topic_id: names.indexOf(t.topic) + 1, he: t.he, en: t.en, aliases: [], en_aliases: [],
      explain_he: t.explain, clinical_context_he: t.clinical_context, staff_says: t.staff_says,
      patient_says: t.patient_says, check_understanding: t.check_understanding,
      interpreter_note: t.interpreter_note, cultural_note: t.cultural_note,
    };
  });
  return { topics: names.map((n, i) => ({ id: i + 1, name_he: n, sort: i + 1 })), terms, translations: [], offline: true };
}

export function useGlossary(): { data: Glossary | null; error: boolean } {
  const [data, setData] = useState<Glossary | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const db = supabase();
    if (!db) { setData(fromLocal()); return; }
    let alive = true;
    Promise.all([
      db.from("topics").select("*").order("sort"),
      db.from("terms").select("*").order("id"),
      db.from("reader_translations").select("*"),
    ]).then(([tp, tm, tr]) => {
      if (!alive) return;
      if (tp.error || tm.error || tr.error) { setError(true); setData(fromLocal()); return; }
      setData({ topics: tp.data as Topic[], terms: tm.data as Term[], translations: tr.data as PublicTranslation[], offline: false });
    });
    return () => { alive = false; };
  }, []);

  return { data, error };
}
