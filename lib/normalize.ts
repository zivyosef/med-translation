// נרמול טקסט לחיפוש: בלי ניקוד, בלי גרשיים, אותיות קטנות, רווחים אחידים
const NIQQUD = /[֑-ׇ]/g;
const QUOTES = /["'׳״‘’“”`]/g;
const PUNCT = /[()[\],.:;!?\-־/]/g;

export function normalize(s: string): string {
  return s
    .normalize("NFC")
    .replace(NIQQUD, "")
    .replace(QUOTES, "")
    .replace(PUNCT, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// ציון התאמה פשוט: התאמה מלאה > התחלה > מכיל. 0 = אין התאמה
export function score(query: string, fields: string[]): number {
  const q = normalize(query);
  if (!q) return 0;
  let best = 0;
  for (const f of fields) {
    const n = normalize(f);
    if (!n) continue;
    if (n === q) return 3;
    if (n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q))) best = Math.max(best, 2);
    else if (n.includes(q)) best = Math.max(best, 1);
    // בלי רווחים: "טופס17" ימצא את "טופס 17"
    else if (n.replace(/ /g, "").includes(q.replace(/ /g, ""))) best = Math.max(best, 1);
  }
  return best;
}
