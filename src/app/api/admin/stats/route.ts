import { and, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok, todayUB } from "@/lib/http";
import { freeSlots, ubDate } from "@/lib/slots";

const { appointments, assessments, doctors, scheduleBlocks } = schema;

/** GET /api/admin/stats?date=2026-12-01 - A2 Хянах самбарын KPI */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const date = new URL(req.url).searchParams.get("date") ?? todayUB();
  const inDay = and(gte(appointments.startsAt, ubDate(date, "00:00")), lte(appointments.startsAt, ubDate(date, "23:59")));
  const db = getDb();
  const [byStatus, [urgent], [activeDoctors]] = await Promise.all([
    db.select({ status: appointments.status, n: sql<number>`count(*)::int` }).from(appointments).where(inDay).groupBy(appointments.status),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .innerJoin(assessments, eq(assessments.id, appointments.assessmentId))
      .where(and(inDay, inArray(assessments.urgency, ["EMERGENCY", "TODAY"]))),
    db.select({ n: sql<number>`count(*)::int` }).from(doctors).where(eq(doctors.visibleInApp, true)),
  ]);
  // Өнөөдрийн үлдсэн сул цаг: аппад харагддаг эмч бүрээр
  const dayStart = ubDate(date, "00:00");
  const dayEnd = ubDate(date, "23:59");
  const [docs, busyAppts, blocks] = await Promise.all([
    db.select().from(doctors).where(eq(doctors.visibleInApp, true)),
    db.select({ doctorId: appointments.doctorId, startsAt: appointments.startsAt, endsAt: appointments.endsAt }).from(appointments).where(and(inDay, ne(appointments.status, "CANCELLED"))),
    db.select({ doctorId: scheduleBlocks.doctorId, startsAt: scheduleBlocks.startsAt, endsAt: scheduleBlocks.endsAt }).from(scheduleBlocks).where(and(lte(scheduleBlocks.startsAt, dayEnd), gte(scheduleBlocks.endsAt, dayStart))),
  ]);
  const free = docs.reduce((n, d) => n + freeSlots(d, date, [...busyAppts, ...blocks].filter((b) => b.doctorId === d.id)).length, 0);
  return ok({
    date,
    freeSlots: free,
    appointments: byStatus.reduce((s, r) => s + r.n, 0),
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    urgent: urgent.n,
    activeDoctors: activeDoctors.n,
  });
});
