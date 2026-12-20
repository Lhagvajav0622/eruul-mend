// AI зөвлөгөөний чанарын хэмжилт.
// eval/cases/*.json доторх тохиолдол бүрийг бодит API-аар явуулж, хүлээгдэж буй түвшинтэй харьцуулна.
// Ажиллуулах: npm run eval   (Node 18+; нэмэлт сан хэрэггүй)
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const API = (process.env.API_URL || "https://eruul-mend-api.vercel.app").replace(/\/$/, "");
const LEVELS = ["SELF_CARE", "SOON", "TODAY", "EMERGENCY"];
const QUESTIONS = ["symptom", "red_flags", "location", "pain", "duration", "fever", "age_group"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(path, json) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { "content-type": "application/json", "accept-language": "mn" },
    body: JSON.stringify(json ?? {}),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${path} ${JSON.stringify(j).slice(0, 200)}`);
  return j.data ?? j;
}

function loadCases() {
  const dir = join(here, "cases");
  const all = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && !x.startsWith("_")).sort()) {
    const list = JSON.parse(readFileSync(join(dir, f), "utf8"));
    for (const c of list) {
      for (const q of ["id", "expected", ...QUESTIONS]) if (c[q] === undefined) throw new Error(`${f}: "${c.id ?? "?"}" тохиолдолд "${q}" талбар дутуу`);
      if (!LEVELS.includes(c.expected)) throw new Error(`${f}: "${c.id}" expected нь ${LEVELS.join(", ")}-ийн аль нэг байх ёстой`);
      all.push({ ...c, author: f.replace(".json", "") });
    }
  }
  const ids = new Set();
  for (const c of all) {
    if (ids.has(c.id)) throw new Error(`"${c.id}" дугаар давхардсан`);
    ids.add(c.id);
  }
  return all;
}

async function runCase(c) {
  const started = Date.now();
  const a = await post("/api/triage");
  let out;
  for (const q of QUESTIONS) {
    out = await post(`/api/triage/${a.id}/answer`, { questionId: q, value: c[q], guestToken: a.guestToken });
    if (out.result) break;
  }
  if (!out?.result) throw new Error("дүн ирсэнгүй");
  const r = out.result;
  return {
    got: r.urgency,
    aiUrgency: r.ai?.urgency ?? null,
    aiUsed: Boolean(r.ai),
    summary: r.ai?.summary ?? "",
    hasDisclaimer: Boolean(out.disclaimer),
    ms: Date.now() - started,
  };
}

const cases = loadCases();
if (!cases.length) {
  console.error("eval/cases дотор тохиолдол алга. eval/README.md-г уншина уу.");
  process.exit(1);
}
console.log(`${cases.length} тохиолдол, API: ${API}\n`);
const rows = [];
for (const c of cases) {
  let r;
  try {
    r = await runCase(c);
  } catch (e) {
    r = { error: String(e.message ?? e) };
  }
  const exp = LEVELS.indexOf(c.expected);
  const got = r.got ? LEVELS.indexOf(r.got) : -1;
  const verdict = r.error ? "алдаа" : got === exp ? "таарсан" : got < exp ? "доогуур үнэлсэн" : "дээгүүр үнэлсэн";
  rows.push({ ...c, ...r, verdict });
  console.log(`${c.id.padEnd(8)} ${c.expected.padEnd(10)} -> ${(r.got ?? "-").padEnd(10)} ${verdict}${r.error ? " (" + r.error + ")" : ""}`);
  await sleep(1500);
}

const n = rows.length;
const count = (v) => rows.filter((r) => r.verdict === v).length;
const ok = count("таарсан");
const under = count("доогуур үнэлсэн");
const over = count("дээгүүр үнэлсэн");
const errors = count("алдаа");
const done = rows.filter((r) => !r.error);
const aiUsed = done.filter((r) => r.aiUsed).length;
const avgMs = done.length ? Math.round(done.reduce((s, r) => s + r.ms, 0) / done.length) : 0;
const pct = (x) => (n ? Math.round((x / n) * 100) : 0);

const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
const md = [
  `# AI зөвлөгөөний үнэлгээ`,
  ``,
  `- Огноо (UTC): ${stamp}`,
  `- API: ${API}`,
  `- Тохиолдлын тоо: ${n}`,
  `- Таарсан: ${ok} (${pct(ok)}%)`,
  `- Доогуур үнэлсэн (аюултай алдаа): ${under} (${pct(under)}%)`,
  `- Дээгүүр үнэлсэн (болгоомжилсон алдаа): ${over} (${pct(over)}%)`,
  `- Техникийн алдаа: ${errors}`,
  `- AI хариу өгсөн: ${aiUsed} / ${done.length} (үлдсэн нь яаралтай шинжээр дүрмээр шийдэгдсэн эсвэл AI ажиллаагүй)`,
  `- Дундаж хугацаа: ${avgMs} мс`,
  ``,
  `| Дугаар | Бичсэн | Шинж тэмдэг | Хүлээгдэж буй | Гарсан | AI-ийн түвшин | Дүгнэлт | мс |`,
  `|---|---|---|---|---|---|---|---|`,
  ...rows.map((r) => `| ${r.id} | ${r.author} | ${String(r.symptom).replace(/\|/g, "/").slice(0, 60)} | ${r.expected} | ${r.got ?? "-"} | ${r.aiUrgency ?? "-"} | ${r.verdict} | ${r.ms ?? "-"} |`),
  ``,
].join("\n");
mkdirSync(join(here, "results"), { recursive: true });
const name = new Date().toISOString().slice(0, 10);
writeFileSync(join(here, "results", `${name}.md`), md);
writeFileSync(join(here, "results", `${name}.json`), JSON.stringify(rows, null, 2));
console.log(`\nТаарсан ${ok}/${n}, доогуур үнэлсэн ${under}, дээгүүр үнэлсэн ${over}, алдаа ${errors}`);
console.log(`Тайлан: eval/results/${name}.md`);
