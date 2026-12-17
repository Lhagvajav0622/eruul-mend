import { z } from "zod";
import { QUESTIONS, type Answer } from "./triage";
import { callModel } from "./ai";

/**
 * 2.3 AI чат: хэрэглэгч шинж тэмдгээ чөлөөтэй бичнэ, AI 1-3 тодруулах асуулт асууж,
 * ярианаас бүтэцтэй хариулт (байршил, өвдөлт, халуун...) гаргана.
 * Олдоогүй асуултыг дараа нь 2.4 дэлгэц дээр товчоор асууна.
 * AI ажиллахгүй бол null, тэгвэл хуучин урсгалаар (эхний мессеж = шинж тэмдэг) явна.
 */

export type ChatMsg = { role: "user" | "assistant"; content: string };

const MAX_USER_TURNS = 4;

const option = (id: string) => QUESTIONS.find((q) => q.id === id)?.options?.map((o) => o.value) ?? [];

function systemPrompt(lang: "mn" | "en") {
  const opts = (id: string) => option(id).join(" | ");
  return `Чи Монголын эмнэлгийн "Эрүүл мэнд" аппын AI туслах. Хэрэглэгчийн шинж тэмдгийг сонсоод тодруулна.
Хэрэглэгчид хараа муутай, ахмад настан байж болно: дулаахан, богино, энгийн өгүүлбэрээр бич.
Дүрэм:
- Онош бүү тавь, эм бүү зөвлө.
- Нэг удаад ЗӨВХӨН НЭГ богино тодруулах асуулт асуу (хаана, хэр удсан, хэр хүчтэй, халуурч байгаа эсэх, хэнд гэх мэт).
- Хангалттай мэдээлэл цугларсан эсвэл 3 асуулт асуусан бол ready = true болго.
- Амь насанд аюултай шинж (цээж өвдөх, амьсгал давчдах, ухаан алдах, нүүр мушгирах/гар сулрах/яриа ойлгомжгүй, зогсохгүй цус алдах) байвал emergency = true, ready = true.
- ${lang === "en" ? "Write reply in English." : "reply-г Монгол хэлээр бич."}
Зөвхөн дараах JSON-г буцаа, өөр текст бүү бич:
{"reply": "хэрэглэгчид хэлэх 1-2 өгүүлбэр (ready бол 'Ойлголоо, хэдэн товч асуулт үлдлээ' гэх мэт)",
 "ready": false,
 "emergency": false,
 "known": {
   "symptom": "шинж тэмдгийн товч тайлбар эсвэл null",
   "red_flags": ["дараахаас: ${opts("red_flags")}"] эсвэл null,
   "location": "${opts("location")}" эсвэл null,
   "pain": 0-10 тоо эсвэл null,
   "duration": "${opts("duration")}" эсвэл null,
   "fever": "${opts("fever")}" эсвэл null,
   "age_group": "${opts("age_group")}" эсвэл null
 }}
Мэдэхгүй зүйлийг таамаглахгүй, null үлдээ. red_flags-ийг зөвхөн хэрэглэгч тодорхой хэлсэн үед бөглө ("байхгүй" гэвэл ["none"]).`;
}

const Known = z
  .object({
    symptom: z.string().nullish(),
    red_flags: z.array(z.string()).nullish(),
    location: z.string().nullish(),
    pain: z.coerce.number().nullish(),
    duration: z.string().nullish(),
    fever: z.string().nullish(),
    age_group: z.string().nullish(),
  })
  .partial();

const Reply = z.object({
  reply: z.string().min(1),
  ready: z.boolean().default(false),
  emergency: z.boolean().default(false),
  known: Known.default({}),
});

export type ChatTurn = { reply: string; ready: boolean; emergency: boolean; answers: Answer[] };

/** AI-н гаргасан утгыг асуултын сонголтоор шүүж, зөвхөн хүчинтэйг нь Answer болгоно */
export function toAnswers(known: z.infer<typeof Known>, firstUserText: string): Answer[] {
  const out: Answer[] = [];
  const symptom = (known.symptom ?? "").trim() || firstUserText;
  out.push({ questionId: "symptom", value: symptom.slice(0, 500) });
  const flags = (known.red_flags ?? []).filter((f) => option("red_flags").includes(f));
  if (flags.length) out.push({ questionId: "red_flags", value: flags.includes("none") && flags.length > 1 ? flags.filter((f) => f !== "none") : flags });
  for (const id of ["location", "duration", "fever", "age_group"] as const) {
    const v = known[id];
    if (v && option(id).includes(v)) out.push({ questionId: id, value: v });
  }
  if (typeof known.pain === "number" && Number.isFinite(known.pain) && known.pain >= 0 && known.pain <= 10) {
    out.push({ questionId: "pain", value: Math.round(known.pain) });
  }
  return out;
}

export function parseChat(text: string, firstUserText: string): ChatTurn | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const r = Reply.safeParse(JSON.parse(text.slice(start, end + 1)));
    if (!r.success) return null;
    return { reply: r.data.reply.trim().slice(0, 600), ready: r.data.ready, emergency: r.data.emergency, answers: toAnswers(r.data.known, firstUserText) };
  } catch {
    return null;
  }
}

export async function chatTurn(messages: ChatMsg[], lang: "mn" | "en"): Promise<ChatTurn | null> {
  const users = messages.filter((m) => m.role === "user");
  if (!users.length) return null;
  const content = await callModel([{ role: "system", content: systemPrompt(lang) }, ...messages]);
  if (content === null) return null;
  const turn = parseChat(content, users[0].content);
  if (!turn) {
    console.error("AI чат: хариуг уншиж чадсангүй", content.slice(0, 300));
    return null;
  }
  // Хэт удаан ярилцахгүй: 4 дэх мессежийн дараа үргэлжлүүлнэ
  if (users.length >= MAX_USER_TURNS) turn.ready = true;
  return turn;
}
