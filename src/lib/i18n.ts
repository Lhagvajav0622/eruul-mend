import mn from "../../messages/mn.json";
import en from "../../messages/en.json";

/**
 * Figma дээрх "Language" variable collection-оос (Монгол / English) гаргасан текстүүд.
 * Figma-д текст нэмбэл messages/*.json-д ижил key-ээр нэмнэ.
 */
export const messages = { mn, en } as const;
export type Locale = keyof typeof messages;
export type MessageKey = keyof typeof mn;

export const isLocale = (v: unknown): v is Locale => v === "mn" || v === "en";

export function t(locale: Locale, key: MessageKey) {
  return messages[locale][key] ?? messages.mn[key] ?? key;
}

/** Accept-Language эсвэл ?lang= параметрээс хэлийг тодорхойлно */
export function localeFrom(req: Request): Locale {
  const url = new URL(req.url);
  const q = url.searchParams.get("lang");
  if (isLocale(q)) return q;
  const header = req.headers.get("accept-language") ?? "";
  return header.toLowerCase().startsWith("en") ? "en" : "mn";
}
