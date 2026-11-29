import { he } from "@/lib/i18n/he";
import type { Status } from "@/lib/types";

export function StatusBadge({ status }: { status: Status }) {
  if (status === "draft") {
    return (
      <span className="badge draft">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 3l10 18H2z" /><path d="M12 10v5" /><path d="M12 18v.5" /></svg>
        {he.draftBadge}
      </span>
    );
  }
  return (
    <span className="badge ok">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
      {status === "corrected" ? he.corrected : he.verified}
    </span>
  );
}
