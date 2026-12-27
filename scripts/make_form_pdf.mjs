// יוצר PDF של טופס מתורגם מתוך קובץ JSON.
// הרצה (אחרי npm run build, שממנו נלקחים הגופנים, ועם playwright מותקן במחשב):
//   node scripts/make_form_pdf.mjs data/forms_full/anesthesia.json public/forms-full
// קובץ עם layout: אותו מבנה כמו הטופס המקורי (מסגרות, כותרת, טבלאות חתימה), בלי הלוגואים.
// קובץ עם עברית לכל סעיף (he): גרסת בדיקה דו-לשונית וממוספרת למתורגמנים.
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

const seg = (id, lang) => {
  const [a, b] = id.split(".").map(Number);
  return form.sections[a - 1].items[b - 1][lang];
};

// גרסה בעיצוב המקור. החלוקה לעמודים נעשית בדפדפן (paginate), משפט אחרי משפט
function formHtml(lang) {
  const l = form.labels[lang];
  const strong = (text, terms) => terms.reduce((t, w) => t.replace(esc(w[lang]), `<b>${esc(w[lang])}</b>`), esc(text));
  const blocks = form.layout.map((x) => {
    if (x.signatures) return signatures(lang, x.signatures);
    const cls = [x.bold && "bold", x.center && "center"].filter(Boolean).join(" ");
    if (x.choices) {
      // "הסבר: א / ב / ג (להלן...)": הרשימה במרכז ובהדגשה, כמו במקור
      const [first, ...rest] = x.items.map((i) => seg(i, lang));
      const from = first.lastIndexOf("፦") + 1;
      const to = first.lastIndexOf("(");
      return `<p class="flow"><span>${esc(first.slice(0, from))}</span></p><p class="choices">${esc(first.slice(from, to).trim())}</p>
        <p class="flow"><span>${esc(first.slice(to))}</span> ${rest.map((t) => `<span>${esc(t)}</span>`).join(" ")}</p>`;
    }
    const parts = x.items.map((i) => seg(i, lang));
    if (x.label) {
      const cut = parts[0].indexOf("፦") + 1;
      return `<p class="flow"><span><b>${esc(parts[0].slice(0, cut))}</b>${esc(parts[0].slice(cut))}</span></p>`;
    }
    let html = strong(parts.join("\u0001"), x.strong ?? []);
    html = html.split("\u0001").map((t) => `<span>${t}</span>`).join(" ");
    return `<p class="flow ${cls}">${html}</p>`;
  }).join("");
  const title = `${esc(l.formOf)}${lang === "ti" ? "" : " "}${esc(l.name)}`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(form.title.he)} (${lang})</title><style>${fonts}
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 10.8pt/1.45 "Noto Sans Ethiopic", "Heebo", sans-serif; color: #000; }
    .page { position: relative; width: 210mm; height: 297mm; overflow: hidden; break-after: page; }
    .page:last-child { break-after: auto; }
    .box { position: absolute; top: 9mm; border: 1pt solid #000; font-size: 8pt; line-height: 1.45; padding: 1.5mm 2mm; }
    .box.patient { left: 20mm; width: 77mm; height: 25mm; } .box.patient b { display: block; text-align: center; }
    .box.inst { left: 135mm; width: 43mm; height: 18mm; display: grid; place-items: center; text-align: center; font-weight: 700; }
    .body { position: absolute; top: 40mm; left: 20mm; width: 158mm; height: 229mm; }
    .side { position: absolute; left: 188mm; top: 70mm; height: 190mm; writing-mode: vertical-rl; font-size: 8pt; font-weight: 700; letter-spacing: 1.5pt; display: flex; justify-content: space-between; }
    .foot { position: absolute; left: 20mm; width: 158mm; top: 272mm; text-align: center; font-size: 8pt; }
    .foot .draft { display: block; margin-bottom: 1.5mm; border: 1pt solid #e8b400; background: #fff4c2; border-radius: 3pt; padding: 1mm 2mm; font-weight: 600; }
    .version { text-align: left; letter-spacing: 1pt; margin: 0 0 1mm; font-size: 9.5pt; }
    .formof { text-align: center; letter-spacing: 1.5pt; margin: 0 0 1mm; font-size: 10pt; }
    h1 { margin: 0 0 5mm; border: 1pt dashed #000; text-align: center; font-size: 15pt; line-height: 1.3; padding: 2mm; }
    p { margin: 0 0 2.6mm; } p.flow { text-align: justify; } .bold { font-weight: 700; } p.center { text-align: center; margin-block: 4mm; }
    .choices { text-align: center; font-weight: 700; font-size: 13pt; margin-block: 3mm; }
    .sig { border-top: 3.5pt solid #000; margin: 4mm 0 3mm; padding-top: 7mm; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
    .sig > div { border-top: 1pt dashed #000; padding: 1mm 1.5mm 0; text-align: center; font-weight: 700; font-size: 9pt; line-height: 1.35; } .sig small { display: block; font-size: 7.5pt; }
    .nosign { text-align: center; font-weight: 700; font-size: 10pt; border: 1pt solid #e8b400; background: #fff4c2; border-radius: 3pt; padding: 1.5mm; }
  </style></head><body><template id="src">${blocks}</template>
  <template id="page"><div class="page">
    <div class="box patient"><b>${esc(l.patient)} / ${esc(l.sticker)}</b>${[l.family, l.first, l.id, l.father].map((x) => `${esc(x)}፦`).join("<br>")}</div>
    <div class="box inst">${esc(l.institution)}</div>
    <div class="side"><span>${title}</span><span>${esc(form.en)} &nbsp; ${esc(form.number)}</span></div>
    <div class="body"></div>
    <div class="foot"><span class="draft">${esc(l.draft)} <span class="he" lang="he" dir="rtl">טיוטת תרגום AI שלא אומתה, לקריאה בלבד</span></span><span class="num"></span></div>
  </div></template>
  <template id="head"><p class="version">${esc(l.version)} ${esc(form.version)}</p><p class="formof">${esc(l.formOf)}</p><h1>${esc(l.name)} / ${esc(form.en)}</h1></template>
  </body></html>`;
}

function signatures(lang, s) {
  const l = form.labels[lang];
  const table = (...cells) => `<div class="sig">${cells.map(([a, b]) => `<div>${esc(a)}${b ? `<small>${esc(b)}</small>` : ""}</div>`).join("")}</div>`;
  // ההצהרות בלי הסוגריים שבסוף, כי הפרטים שבהם מופיעים כאן כשורות חתימה
  const text = (id) => {
    const t = seg(id, lang).replace(/\s*\([^()]*\)$/, "");
    const cut = t.indexOf("፦") + 1;
    return `<p><b>${esc(t.slice(0, cut))}</b>${esc(t.slice(cut))}</p>`;
  };
  return `<div class="signatures"><p>${esc(seg(s.consent, lang))}</p><p class="nosign">${esc(l.noSign)}</p>
    ${table([l.family], [l.first], [l.id], [l.father])}${table([l.date], [l.time], [l.patientSign])}
    ${table([l.guardian, l.guardianRel], [l.guardianSign, l.guardianWhen])}
    ${text(s.doctor)}${table([l.doctor], [l.doctorSign], [l.dateTime])}
    ${text(s.interpreter)}${table([l.interp], [l.interpSign])}${table([l.dateTime], [l.interpRel])}</div>`;
}

// רץ בתוך הדפדפן: ממלא עמודים לפי הגובה. פסקה ארוכה נשברת בין משפטים, ודף החתימות נשאר שלם
function paginate([pageWord, ofWord]) {
  const tpl = (id) => document.getElementById(id).content.cloneNode(true);
  let body;
  const newPage = () => {
    document.body.append(tpl("page"));
    body = [...document.querySelectorAll(".page")].at(-1).querySelector(".body");
  };
  const over = () => body.scrollHeight > body.clientHeight;
  const blocks = [...tpl("src").children];
  newPage();
  body.append(tpl("head"));
  for (const b of blocks) {
    if (!b.classList.contains("flow")) {
      body.append(b);
      if (over()) { b.remove(); newPage(); body.append(b); }
      if (over()) throw new Error("block does not fit on one page");
      continue;
    }
    const spans = [...b.children];
    let p = b.cloneNode(false);
    body.append(p);
    for (const s of spans) {
      p.append(s, " ");
      if (!over()) continue;
      s.remove();
      if (!p.children.length) p.remove();
      newPage();
      p = b.cloneNode(false);
      body.append(p);
      p.append(s, " ");
    }
  }
  const pages = [...document.querySelectorAll(".page")];
  pages.forEach((x, i) => { x.querySelector(".num").textContent = `${pageWord} ${i + 1} ${ofWord} ${pages.length}`; });
  return pages.length;
}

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
    await page.setContent(form.layout ? formHtml(lang) : html(lang));
    await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
    const path = join(outDir, `${form.slug}-${lang}.pdf`);
    if (form.layout) {
      const l = form.labels[lang];
      console.log("pages", await page.evaluate(paginate, [l.page, l.of]));
      await page.pdf({ path, preferCSSPageSize: true, printBackground: true });
      console.log(path);
      continue;
    }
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
