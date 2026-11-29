import { he } from "@/lib/i18n/he";
import numbers from "@/data/numbers_he.json";

interface Item { topic: string; wrong: string; right: string }

// תזכורת לצורות מספר נכונות בעברית (מתוך חומרי הסגנון של הקורס)
export function NumbersCard() {
  const items = (numbers as { items: Item[] }).items;
  return (
    <details className="card">
      <summary className="summary">{he.numbers}</summary>
      <table className="numbers">
        <thead><tr><th scope="col"></th><th scope="col">{he.wrong}</th><th scope="col">{he.right}</th></tr></thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.topic}><th scope="row">{it.topic}</th><td className="wrong">{it.wrong}</td><td className="right">{it.right}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
