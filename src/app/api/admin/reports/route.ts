import { z } from "zod";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";

const { appointments, doctors, departments } = schema;

const Query = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/**
 * GET /api/admin/reports?days=30 — A11 Тайлан.
 * Тухайн хугацааны захиалга, өдөр бүрээр, тасгаар, мөн өмнөх ижил хугацаатай харьцуулалт.
 */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const { days } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const db = getDb();
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  const prevFrom = new Date(from.getTime() - days * 86_400_000);
  const inRange = and(gte(appointments.startsAt, from), lt(appointments.startsAt, to));
  const ubDay = sql<string>`to_char(${appointments.startsAt} at time zone 'Asia/Ulaanbaatar', 'YYYY-MM-DD')`;

  const [byStatus, perDay, byDep, [prev], [withTriage]] = await Promise.all([
    db
      .select({ status: appointments.status, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(inRange)
      .groupBy(appointments.status),
    db
      .select({ date: ubDay, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(inRange)
      .groupBy(ubDay)
      .orderBy(ubDay),
    db
      .select({
        department: departments.nameMn,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${appointments.status} = 'COMPLETED')::int`,
        noShow: sql<number>`count(*) filter (where ${appointments.status} = 'NO_SHOW')::int`,
        cancelled: sql<number>`count(*) filter (where ${appointments.status} = 'CANCELLED')::int`,
      })
      .from(appointments)
      .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
      .innerJoin(departments, eq(departments.id, doctors.departmentId))
      .where(inRange)
      .groupBy(departments.nameMn)
      .orderBy(sql`count(*) desc`),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(gte(appointments.startsAt, prevFrom), lt(appointments.startsAt, from))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(inRange, sql`${appointments.assessmentId} is not null`)),
  ]);

  const total = byStatus.reduce((s, r) => s + r.n, 0);
  return ok({
    days,
    from: from.toISOString(),
    to: to.toISOString(),
    total,
    previousTotal: prev.n,
    withTriage: withTriage.n,
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    perDay,
    byDepartment: byDep,
  });
});
