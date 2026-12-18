import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok, todayUB } from "@/lib/http";
import { ubDate } from "@/lib/slots";

const { appointments, assessments, doctors } = schema;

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
  return ok({
    date,
    appointments: byStatus.reduce((s, r) => s + r.n, 0),
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    urgent: urgent.n,
    activeDoctors: activeDoctors.n,
  });
});
