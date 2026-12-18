import { z } from "zod";
import { HttpError, body, handler, ok } from "@/lib/http";
import { localeFrom } from "@/lib/i18n";

const Schema = z.object({
  /** base64, ~3 MB хүртэл (Vercel-ийн 4.5 MB хязгаараас бага) */
  audio: z.string().min(100).max(4_000_000),
  mimeType: z.string().max(60),
});

/**
 * POST /api/ai/transcribe - 2.12 дуут горим: бичсэн дууг текст болгоно (Gemini).
 * Хөтчийн яриа таних нь Монгол хэлийг дэмждэггүй тул дууг сервер дээр хувиргана.
 * Буцаах: { text }
 */
export const POST = handler(async (req: Request) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(503, "TRANSCRIBE_UNAVAILABLE", "Дуу таних үйлчилгээ тохируулаагүй байна");
  const input = await body(req, Schema);
  const lang = localeFrom(req);
  const model = process.env.AI_AUDIO_MODEL || process.env.AI_MODEL || "gemini-3.1-flash-lite";
  const mime = input.mimeType.split(";")[0] || "audio/mp4";
  const prompt =
    lang === "en"
      ? "Transcribe this audio exactly. Output only the spoken words, nothing else."
      : "Энэ дууны бичлэгт хэлсэн үгийг Монгол кирилл үсгээр яг бичиж буулга. Зөвхөн хэлсэн үгийг бич, өөр юу ч бүү нэм.";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: input.audio } }, { text: prompt }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 600 },
    }),
    signal: AbortSignal.timeout(25_000),
  }).catch((e) => {
    console.error("transcribe", e instanceof Error ? e.message : e);
    return null;
  });
  if (!res?.ok) {
    if (res) console.error("transcribe", res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, "TRANSCRIBE_FAILED", "Дууг таньж чадсангүй. Дахин оролдоно уу");
  }
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
  return ok({ text: text.slice(0, 1000) });
});
