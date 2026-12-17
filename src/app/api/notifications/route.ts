import { and, asc, desc, eq, gte, lte, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok, todayUB } from "@/lib/http";
import { loadDay } from "@/lib/meds-db";

const { appointments } = schema;

type Note = { id: string; kind: "APPOINTMENT" | "MEDICATION" | "CANCELLED" | "RESULT"; at: string; title: string; body: string; link: string };

const hm = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(11, 16);
const md = (d: Date) => {
  const u = new Date(d.getTime() + 8 * 3600_000);
  return `${u.getUTCMonth() + 1}/${u.getUTCDate()}`;
};

/**
 * GET /api/notifications — 1.x Мэдэгдэл.
 * Тусдаа хүснэгт хадгалахгүй: ойрын цаг, өнөөдрийн эм, цуцлагдсан цагаас үүсгэнэ.
 */
export const GET = handler(async () => {
  const s = await requireUser();
  const db = getDb();
  const now = new Date();
  const soon = new Date(now.getTime() + 2 * 86_400_000);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);

  const [upcoming, cancelled, doses] = await Promise.all([
    db.query.appointments.findMany({
      where: and(
        eq(appointments.patientId, s.userId),
        ne(appointments.status, "CANCELLED"),
        gte(appointments.startsAt, now),
        lte(appointments.startsAt, soon),
      ),
      with: { doctor: { with: { department: true } } },
      orderBy: asc(appointments.startsAt),
    }),
    db.query.appointments.findMany({
      where: and(eq(appointments.patientId, s.userId), eq(appointments.status, "CANCELLED"), gte(appointments.cancelledAt, weekAgo)),
      with: { doctor: true },
      orderBy: desc(appointments.cancelledAt),
      limit: 5,
    }),
    loadDay(s.userId, todayUB()),
  ]);

  const notes: Note[] = [];
  for (const a of upcoming) {
    notes.push({
      id: `appt-${a.id}`,
      kind: "APPOINTMENT",
      at: a.createdAt.toISOString(),
      title: "Цаг ойртож байна",
      body: `${md(a.startsAt)} ${hm(a.startsAt)}, ${a.doctor.name} (${a.doctor.department.nameMn})`,
      link: `/book/appointment/${a.id}`,
    });
  }
  const nowIso = now.toISOString();
  for (const d of doses.groups.flatMap((g) => g.doses).filter((x) => x.status === "TO_TAKE" && x.scheduledAt <= nowIso)) {
    notes.push({
      id: `dose-${d.medicationId}-${d.time}`,
      kind: "MEDICATION",
      at: d.scheduledAt,
      title: "Эм уух цаг боллоо",
      body: `${d.time} · ${d.name}${d.strength ? ` ${d.strength}` : ""}`,
      link: "/health/meds",
    });
  }
  for (const a of cancelled) {
    notes.push({
      id: `cancel-${a.id}`,
      kind: "CANCELLED",
      at: (a.cancelledAt ?? a.createdAt).toISOString(),
      title: "Цаг цуцлагдсан",
      body: `${md(a.startsAt)} ${hm(a.startsAt)}, ${a.doctor.name}`,
      link: "/book",
    });
  }
  notes.sort((a, b) => b.at.localeCompare(a.at));
  return ok(notes);
});
