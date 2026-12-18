import { z } from "zod";
import { and, eq, gte, lt, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok, todayUB } from "@/lib/http";
import { ubDate, ubWeekday } from "@/lib/slots";

const { doctors, appointments, scheduleBlocks, users } = schema;

const Query = z.object({ doctorId: z.string().min(1), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

const addDays = (day: string, n: number) => new Date(ubDate(day, "12:00").getTime() + n * 86_400_000).toISOString().slice(0, 10);

/**
 * GET /api/admin/schedule?doctorId=...&from=2026-12-14 - A5 Эмчийн 7 хоногийн хуваарь.
 * Өдөр бүрийн цаг: free | booked | blocked | past, захиалгатай бол өвчтөний нэр.
 */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const db = getDb();
  const [doctor] = await db.select().from(doctors).where(eq(doctors.id, q.doctorId));
  if (!doctor) throw new HttpError(404, "NOT_FOUND");
  // Долоо хоногийн даваа гараг
  const base = q.from ?? todayUB();
  const monday = addDays(base, -(ubWeekday(base) - 1));
  const start = ubDate(monday, "00:00");
  const end = ubDate(addDays(monday, 7), "00:00");

  const [appts, blocks] = await Promise.all([
    db
      .select({ id: appointments.id, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status, patient: users.name, phone: users.phone })
      .from(appointments)
      .innerJoin(users, eq(users.id, appointments.patientId))
      .where(and(eq(appointments.doctorId, doctor.id), gte(appointments.startsAt, start), lt(appointments.startsAt, end), ne(appointments.status, "CANCELLED"))),
    db
      .select()
      .from(scheduleBlocks)
      .where(and(eq(scheduleBlocks.doctorId, doctor.id), lt(scheduleBlocks.startsAt, end), gte(scheduleBlocks.endsAt, start))),
  ]);

  const now = new Date();
  const step = doctor.slotMinutes * 60_000;
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const working = doctor.workDays.includes(ubWeekday(date));
    const slots: { startsAt: string; state: "free" | "booked" | "blocked" | "past"; patient?: string | null; appointmentId?: string; blockId?: string }[] = [];
    if (working) {
      for (let t = ubDate(date, doctor.workStart).getTime(); t + step <= ubDate(date, doctor.workEnd).getTime(); t += step) {
        const s = new Date(t);
        const e = new Date(t + step);
        const a = appts.find((x) => s < x.endsAt && e > x.startsAt);
        const b = blocks.find((x) => s < x.endsAt && e > x.startsAt);
        if (a) slots.push({ startsAt: s.toISOString(), state: "booked", patient: a.patient ?? a.phone, appointmentId: a.id });
        else if (b) slots.push({ startsAt: s.toISOString(), state: "blocked", blockId: b.id });
        else slots.push({ startsAt: s.toISOString(), state: s <= now ? "past" : "free" });
      }
    }
    return { date, working, slots };
  });
  return ok({
    doctor: { id: doctor.id, name: doctor.name, workStart: doctor.workStart, workEnd: doctor.workEnd, slotMinutes: doctor.slotMinutes, workDays: doctor.workDays },
    from: monday,
    days,
    blocks,
  });
});
