import Link from "next/link";
import { he } from "@/lib/i18n/he";

export type NavTab = "search" | "topics" | "forms" | "validate";

// ניווט תחתון, באזור האגודל. בדף הבית הקישורים הם hash (בלי טעינה מחדש), בשאר הדפים קישורים רגילים
export function BottomNav({ active, onHome = false }: { active: NavTab; onHome?: boolean }) {
  const cur = (t: NavTab) => (active === t ? "page" : undefined);
  return (
    <nav className="nav" aria-label={he.navLabel}>
      <a href={onHome ? "#" : "/"} aria-current={cur("search")}>{he.nav.search}</a>
      <a href={onHome ? "#topics" : "/#topics"} aria-current={cur("topics")}>{he.nav.topics}</a>
      <Link href="/forms" aria-current={cur("forms")}>{he.nav.forms}</Link>
      <Link href="/validate" aria-current={cur("validate")}>{he.nav.validate}</Link>
    </nav>
  );
}
