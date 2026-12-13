// נרמול טקסט לחיפוש: בלי ניקוד, בלי גרשיים, אותיות קטנות, רווחים אחידים
const NIQQUD = /[֑-ׇ]/g;
const QUOTES = /["'׳״‘’“”`]/g;
const PUNCT = /[()[\],.:;!?\-־/]/g;
// אותיות סופיות כמו רגילות: "בצום" ימצא גם כשמקלידים "בצומ" באמצע הקלדה
const FINALS: Record<string, string> = { "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" };

export function normalize(s: string): string {
  return s
    .normalize("NFC")
    .replace(NIQQUD, "")
    .replace(QUOTES, "")
    .replace(PUNCT, " ")
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// כתיב מלא/חסר: "אישפוז" = "אשפוז", "תיפול" = "טיפול" לא (רק ו/י)
function skeleton(s: string): string {
  return s.replace(/[וי ]/g, "");
}

// אותיות שימוש בתחילת מילה בעברית: "בהרדמה", "להסכמה", "והפניה"
const PREFIX = /^(ו|ה|ב|ל|מ|ש|כ)(ה)?(?=[א-ת]{3,})/;

// מרחק עריכה (לוונשטיין) עם עצירה מוקדמת: מספיק לנו לדעת אם הוא קטן מ-max
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

// כמה שגיאות הקלדה מותר לפי אורך המילה
function typoBudget(len: number): number {
  return len >= 7 ? 2 : len >= 4 ? 1 : 0;
}

// ציון התאמה: מלאה 3 > התחלה 2 > מכיל 1 > כתיב מלא/חסר או אותיות שימוש 0.8 > שגיאת הקלדה 0.5. 0 = אין התאמה
export function score(query: string, fields: string[]): number {
  const q = normalize(query);
  if (!q) return 0;
  const qNoSpace = q.replace(/ /g, "");
  const qSkel = skeleton(q);
  const qBase = q.replace(PREFIX, "");
  const budget = typoBudget(qNoSpace.length);
  let best = 0;
  for (const f of fields) {
    const n = normalize(f);
    if (!n) continue;
    if (n === q) return 3;
    const words = n.split(" ");
    if (n.startsWith(q) || words.some((w) => w.startsWith(q))) { best = Math.max(best, 2); continue; }
    // שתי אותיות (ER, IV, "אש"): רק תחילת מילה, אחרת כמעט הכול מתאים
    if (q.length < 3) continue;
    if (n.includes(q)) { best = Math.max(best, 1); continue; }
    // בלי רווחים: "טופס17" ימצא את "טופס 17"
    if (n.replace(/ /g, "").includes(qNoSpace)) { best = Math.max(best, 1); continue; }
    if (best >= 0.8) continue;
    if (qSkel.length >= 3 && skeleton(n).includes(qSkel)) { best = 0.8; continue; }
    if (qBase !== q && words.some((w) => w.startsWith(qBase))) { best = 0.8; continue; }
    if (best >= 0.5 || budget === 0) continue;
    // שגיאת הקלדה: משווים לכל מילה, ולתחילת המילה באורך של מה שהוקלד (חיפוש תוך כדי הקלדה)
    const hit = words.some((w) => within(q, w, budget) || (w.length > q.length && within(q, w.slice(0, q.length), budget)))
      || within(q, n, budget);
    if (hit) best = 0.5;
  }
  return best;
}
