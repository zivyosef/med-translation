// יוצר PDF של טופס מתורגם מתוך קובץ JSON.
// הרצה (אחרי npm run build, שממנו נלקחים הגופנים, ועם playwright מותקן במחשב):
//   node scripts/make_form_pdf.mjs data/forms_full/anesthesia.json public/forms-full
// אם בקובץ יש גם עברית לכל סעיף (he), נוצרת גרסת בדיקה דו-לשונית.
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) throw new Error("usage: make_form_pdf.mjs <form.json> <out dir>");
const form = JSON.parse(readFileSync(src, "utf8"));
mkdirSync(outDir, { recursive: true });

const cssDir = ".next/static/css";
const fonts = readdirSync(cssDir)
  .flatMap((f) => readFileSync(join(cssDir, f), "utf8").match(/@font-face\s*{[^}]*}/g) ?? [])
  .filter((r) => r.includes("url("))
  .map((r) => r.replace(/url\(([^)]+)\)/g, (_, u) =>
    `url(data:font/woff2;base64,${readFileSync(join(".next/static/media", basename(u.replace(/["']/g, "")))).toString("base64")})`))
  .join("\n");

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

function html(lang) {
  const both = Boolean(form.sections[0].items[0].he);
  const sections = form.sections.map((s, i) => `
    <h2><span>${i + 1}. ${esc(s.heading[lang])}</span><span class="he" lang="he" dir="rtl">${esc(s.heading.he)}</span></h2>
    ${s.items.map((it, j) => `<div class="item${both ? " both" : ""}"><b>${i + 1}.${j + 1}</b><p>${esc(it[lang])}</p>${both ? `<p class="he" lang="he" dir="rtl">${esc(it.he)}</p>` : ""}</div>`).join("")}`).join("");
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(form.title.he)} (${lang})</title><style>${fonts}
    body { margin: 0; font: 12.5pt/1.6 "Noto Sans Ethiopic", "Heebo", sans-serif; color: #14232b; }
    .he { font-family: "Heebo", sans-serif; }
    h1 { font-size: 21pt; margin: 0; } .sub { margin: 2pt 0 10pt; color: #3d5257; font-size: 11pt; }
    .warn { border: 1.5pt solid #e8b400; background: #fff4c2; border-radius: 8pt; padding: 8pt 12pt; font-weight: 600; font-size: 11.5pt; }
    .warn p { margin: 2pt 0; }
    h2 { font-size: 14.5pt; margin: 18pt 0 6pt; padding-bottom: 3pt; border-bottom: 1.5pt solid #2c5d6b; color: #2c5d6b; display: flex; justify-content: space-between; gap: 12pt; break-after: avoid; }
    h2 .he { font-size: 11pt; font-weight: 500; }
    .item { display: grid; grid-template-columns: 26pt 1fr; gap: 6pt; margin: 0 0 7pt; break-inside: avoid; }
    .item.both { grid-template-columns: 26pt 1.15fr 1fr; gap: 10pt; font-size: 11pt; border-bottom: .5pt solid #d5dedd; padding-bottom: 6pt; }
    .item p { margin: 0; } .item b { color: #2c5d6b; font-size: 10pt; line-height: 2; }
  </style></head><body>
    <h1>${esc(form.title[lang])}</h1>
    <p class="sub he" lang="he" dir="rtl">תרגום של: ${esc(form.form)}</p>
    <div class="warn"><p>${esc(form.notice[lang])}</p><p class="he" lang="he" dir="rtl">${esc(form.notice.he)}</p></div>
    ${sections}</body></html>`;
}

const browser = await chromium.launch();
try {
  for (const lang of ["ti", "am"]) {
    const page = await browser.newPage();
    await page.setContent(html(lang));
    await page.evaluate(() => document.fonts.ready);
    const path = join(outDir, `${form.slug}-${lang}.pdf`);
    await page.pdf({
      path, format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
      footerTemplate: `<div style="width:100%;font-size:8px;text-align:center">AI draft, not verified · <span class="pageNumber"></span>/<span class="totalPages"></span></div>`,
      margin: { top: "14mm", bottom: "16mm", left: "15mm", right: "15mm" },
    });
    console.log(path);
  }
} finally {
  await browser.close();
}
