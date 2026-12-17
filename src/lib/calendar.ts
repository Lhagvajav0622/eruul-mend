import { createHmac, timingSafeEqual } from "node:crypto";

/** Хуанлийн (.ics) холбоосыг нэвтрэлтгүй нээж болохоор захиалга бүрт гарын үсэг үүсгэнэ */
export function calendarToken(appointmentId: string) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "dev").update(`ics:${appointmentId}`).digest("base64url").slice(0, 22);
}

export function verifyCalendarToken(appointmentId: string, token: string) {
  const a = Buffer.from(calendarToken(appointmentId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** iPhone, Android, Google, Outlook-ийн хуанли уншдаг .ics (1 цагийн өмнө сануулгатай) */
export function icsEvent(o: { id: string; title: string; start: Date; end: Date; location: string; description: string }) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Eruul Mend//MN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${o.id}@eruul-mend`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(o.start)}`,
    `DTEND:${stamp(o.end)}`,
    `SUMMARY:${esc(o.title)}`,
    `LOCATION:${esc(o.location)}`,
    `DESCRIPTION:${esc(o.description)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(o.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
