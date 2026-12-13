// חיפוש דו-כיווני בצד הלקוח: עברית (כולל כינויים), אנגלית וקיצורים, ותרגום בשפה הנבחרת.
// עברית מקבלת עדיפות קטנה, כי רוב הצוות מקליד בעברית.
import { score } from "./normalize";
import type { PublicTranslation, Term } from "./types";

export function searchTerms(query: string, terms: Term[], trByTerm: Map<number, PublicTranslation>): Term[] {
  if (!query.trim()) return [];
  return terms
    .map((t) => {
      const heScore = score(query, [t.he, ...t.aliases]);
      const other = score(query, [t.en, ...t.en_aliases, trByTerm.get(t.id)?.text ?? ""]);
      return { t, s: Math.max(heScore ? heScore + 0.5 : 0, other) };
    })
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.t.id - b.t.id)
    .map((r) => r.t);
}
