import { handler, ok } from "@/lib/http";
import { isLocale, messages } from "@/lib/i18n";

/** GET /api/i18n?lang=en - апп-ын бүх текст (Figma-гийн Language variable-тай ижил) */
export const GET = handler(async (req: Request) => {
  const lang = new URL(req.url).searchParams.get("lang");
  return ok(isLocale(lang) ? messages[lang] : messages);
});
