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
 * Хоёр замтай:
 * - GEMINI_API_KEY байвал Google Gemini API (туршилтад; үнэгүй хувилбарт жинхэнэ өвчтөний мэдээлэл бүү илгээ)
 * - үгүй бол Vercel AI Gateway (Vercel дээр OIDC-оор автоматаар, эсвэл AI_GATEWAY_API_KEY)
 * AI_MODEL-оор загварыг сольж болно, AI_DISABLED=true бол унтраана.
 */

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const ORDER: Urgency[] = ["SELF_CARE", "SOON", "TODAY", "EMERGENCY"];

// Загвар заримдаа урт бичдэг: татгалзахын оронд тайрч авна
const text = (max: number) => z.string().min(1).transform((v) => v.trim().slice(0, max));
const list = (n: number) => z.array(text(240)).transform((v) => v.slice(0, n)).default([]);
export const AiAdvice = z.object({
  urgency: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase().replace("-", "_") : v), z.enum(["EMERGENCY", "TODAY", "SOON", "SELF_CARE"])),
  summary: text(800),
  advice: list(5),
  seeDoctorIf: list(4),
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

type Provider = { url: string; token: string; model: string; extra: Record<string, unknown> };

async function provider(): Promise<Provider | null> {
  if (process.env.GEMINI_API_KEY) {
    return {
      url: GEMINI,
      token: process.env.GEMINI_API_KEY,
      model: process.env.AI_MODEL || "gemini-3.1-flash-lite",
      extra: { reasoning_effort: "low" },
    };
  }
  let token = process.env.AI_GATEWAY_API_KEY ?? null;
  if (!token) {
    try {
      token = await getVercelOidcToken();
    } catch {
      return null;
    }
  }
  // Gateway-д анхдагч загвар байхгүй: AI_MODEL-ийг заавал тохируулна
  const model = process.env.AI_MODEL;
  if (!model) return null;
  return { url: GATEWAY, token, model, extra: { temperature: 0.2 } };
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

type Msg = { role: "system" | "user" | "assistant"; content: string };

/** Загварыг дуудаж текст хариуг буцаана. Ажиллахгүй бол null */
export async function callModel(messages: Msg[]): Promise<string | null> {
  if (process.env.AI_DISABLED === "true") return null;
  const p = await provider();
  if (!p) return null;
  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { authorization: `Bearer ${p.token}`, "content-type": "application/json" },
      body: JSON.stringify({ model: p.model, max_tokens: 2000, ...p.extra, messages }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      console.error("AI", p.url.includes("google") ? "gemini" : "gateway", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? null;
  } catch (e) {
    console.error("AI", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function aiAssess(answers: Answer[], rule: TriageResult, lang: "mn" | "en" = "mn"): Promise<AiAdvice | null> {
  const user = `${describe(answers, lang)}\n\nДүрмийн системийн үнэлгээ: ${rule.urgency}, чиглэл: ${rule.specialty}.${
    lang === "en" ? "\nAnswer in English." : "\nМонгол хэлээр хариул."
  }`;
  const content = await callModel([
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ]);
  if (content === null) return null;
  const advice = parseAdvice(content);
  if (!advice) console.error("AI: хариуг уншиж чадсангүй", content.slice(0, 300));
  return advice;
}
