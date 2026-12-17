import { z } from "zod";
import { getVercelOidcToken } from "@vercel/oidc";
import type { Urgency } from "@/db/schema";
import { QUESTIONS, type Answer, type TriageResult } from "./triage";

/**
 * AI зөвлөгөө (Vercel AI Gateway).
 * Дүрмийн үнэлгээг (triage.ts) орлохгүй: AI зөвхөн тайлбар, зөвлөгөө нэмж,
 * яаралтай байдлыг ӨСГӨЖ болно, хэзээ ч бууруулахгүй.
 * AI ажиллахгүй бол (түлхүүргүй, хугацаа хэтэрсэн, буруу хариу) null буцаана, апп дүрмээрээ үргэлжилнэ.
 *
 * Тохиргоо: AI_MODEL (анхдагч anthropic/claude-haiku-5.5), AI_DISABLED=true бол унтраана.
 * Нэвтрэлт: Vercel дээр OIDC-оор автоматаар, бусад үед AI_GATEWAY_API_KEY.
 */

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const ORDER: Urgency[] = ["SELF_CARE", "SOON", "TODAY", "EMERGENCY"];

export const AiAdvice = z.object({
  urgency: z.enum(["EMERGENCY", "TODAY", "SOON", "SELF_CARE"]),
  summary: z.string().min(1).max(600),
  advice: z.array(z.string().max(200)).max(5),
  seeDoctorIf: z.array(z.string().max(200)).max(4),
});
export type AiAdvice = z.infer<typeof AiAdvice>;

const SYSTEM = `Чи Монголын эмнэлгийн "Эрүүл мэнд" аппын анхан шатны зөвлөх.
Хэрэглэгчдийн ихэнх нь хараа муутай, ахмад настан байж болно: богино, энгийн өгүүлбэр бич.
Дүрэм:
- Онош бүү тавь. Эм, тунг бүү зөвлө (парацетамол гэх мэт энгийн халуун бууруулагчийг "савны зааврын дагуу" гэж дурдаж болно).
- Амь насанд аюултай шинж (цээж өвдөх, амьсгал давчдах, ухаан алдах, нүүр мушгирах, их цус алдах, хүүхэд таталт өгөх гэх мэт) байвал urgency = "EMERGENCY".
- Эргэлзвэл илүү яаралтай түвшинг сонго.
- urgency: EMERGENCY (103 руу залга), TODAY (өнөөдөр эмчид), SOON (2-3 хоногт эмчид), SELF_CARE (гэртээ ажиглах).
- Зөвхөн дараах JSON-г буцаа, өөр текст бүү бич:
{"urgency": "...", "summary": "2-3 өгүүлбэр", "advice": ["гэртээ хийх 2-4 алхам"], "seeDoctorIf": ["эмчид хандах 2-3 шинж"]}`;

function describe(answers: Answer[], lang: "mn" | "en") {
  return answers
    .map((a) => {
      const q = QUESTIONS.find((x) => x.id === a.questionId);
      if (!q) return null;
      const label = (v: string) => q.options?.find((o) => o.value === v)?.[lang] ?? v;
      const value = Array.isArray(a.value) ? a.value.map(label).join(", ") : typeof a.value === "string" ? label(a.value) : String(a.value);
      return `${q.text[lang]} ${value}`;
    })
    .filter(Boolean)
    .join("\n");
}

async function credential() {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  try {
    return await getVercelOidcToken();
  } catch {
    return null;
  }
}

/** JSON-ийг текстээс салгаж авна (загвар ```json ... ``` гэж ороож болно) */
export function parseAdvice(text: string): AiAdvice | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = AiAdvice.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Дүрэм ба AI-гаас илүү яаралтайг нь сонгоно (AI хэзээ ч бууруулахгүй) */
export function mergeUrgency(rule: Urgency, ai: Urgency | undefined): Urgency {
  if (!ai) return rule;
  return ORDER.indexOf(ai) > ORDER.indexOf(rule) ? ai : rule;
}

export async function aiAssess(answers: Answer[], rule: TriageResult, lang: "mn" | "en" = "mn"): Promise<AiAdvice | null> {
  if (process.env.AI_DISABLED === "true") return null;
  const token = await credential();
  if (!token) return null;

  const user = `${describe(answers, lang)}\n\nДүрмийн системийн үнэлгээ: ${rule.urgency}, чиглэл: ${rule.specialty}.${
    lang === "en" ? "\nAnswer in English." : "\nМонгол хэлээр хариул."
  }`;
  try {
    const res = await fetch(GATEWAY, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "anthropic/claude-haiku-5.5",
        max_tokens: 700,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error("AI gateway", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return parseAdvice(data.choices?.[0]?.message?.content ?? "");
  } catch (e) {
    console.error("AI gateway", e instanceof Error ? e.message : e);
    return null;
  }
}
