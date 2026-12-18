import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, body, handler, ok } from "@/lib/http";

const Schema = z.object({
  /** base64 JPEG/PNG, ~3 MB хүртэл (апп зургийг жижигрүүлж илгээнэ) */
  image: z.string().min(100).max(4_000_000),
  mimeType: z.string().max(60),
});

const FORMS = ["TABLET", "CAPSULE", "LIQUID", "INJECTION", "DROPS", "OINTMENT"] as const;

const Out = z.object({
  name: z.string().trim().max(80).nullish(),
  strength: z.string().trim().max(40).nullish(),
  form: z.string().nullish(),
  timesPerDay: z.coerce.number().int().min(0).max(8).nullish(),
});

const PROMPT = `Энэ зураг дээрх эмийн хайрцаг, шошго, эсвэл жорыг унш.
Зөвхөн зураг дээр БИЧИГДСЭН зүйлийг ав, таамаглаж бүү нэм. Харагдахгүй талбарт null тавь.
Зөвхөн дараах JSON-г буцаа:
{"name": "эмийн нэр (шошгон дээрх бичиглэлээр)" эсвэл null,
 "strength": "тун, жишээ нь 500 мг" эсвэл null,
 "form": "TABLET" | "CAPSULE" | "LIQUID" | "INJECTION" | "DROPS" | "OINTMENT" эсвэл null,
 "timesPerDay": өдөрт хэдэн удаа уухыг шошго, жор дээр бичсэн бол тоо, үгүй бол null}
Зураг дээр эм байхгүй бол бүх талбарт null тавь.`;

/**
 * POST /api/ai/med-scan - 4.3 Эм нэмэх: эмийн хайрцаг, шошгоны зургаас нэр, тун, хэлбэрийг уншина (Gemini).
 * Хэрэглэгч уншсан утгыг хадгалахаасаа өмнө заавал шалгана.
 * Буцаах: { name, strength, form, timesPerDay } (олдоогүй нь null)
 */
export const POST = handler(async (req: Request) => {
  await requireUser();
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(503, "SCAN_UNAVAILABLE", "Зураг унших үйлчилгээ тохируулаагүй байна");
  const input = await body(req, Schema);
  const model = process.env.AI_VISION_MODEL || process.env.AI_MODEL || "gemini-3.1-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: input.mimeType.split(";")[0] || "image/jpeg", data: input.image } }, { text: PROMPT }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 300, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(25_000),
  }).catch((e) => {
    console.error("med-scan", e instanceof Error ? e.message : e);
    return null;
  });
  if (!res?.ok) {
    if (res) console.error("med-scan", res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, "SCAN_FAILED", "Зургийг уншиж чадсангүй. Дахин оролдоно уу");
  }
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return ok(parseScan(text));
});

function parseScan(text: string) {
  const empty = { name: null, strength: null, form: null, timesPerDay: null };
  try {
    const raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const p = Out.safeParse(raw);
    if (!p.success) return empty;
    const form = (p.data.form ?? "").toUpperCase();
    return {
      name: p.data.name || null,
      strength: p.data.strength || null,
      form: (FORMS as readonly string[]).includes(form) ? form : null,
      timesPerDay: p.data.timesPerDay || null,
    };
  } catch {
    console.error("med-scan parse", text.slice(0, 200));
    return empty;
  }
}
