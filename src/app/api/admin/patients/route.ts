import { z } from "zod";
import { and, asc, desc, eq, gte, ilike, inArray, lt, ne, or, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";

const { users, appointments, doctors, departments } = schema;

const Query = z.object({
  q: z.string().trim().max(100).optional(),
  days: z.coerce.number().int().min(1).max(3650).optional(),
});

/**
 * GET /api/admin/patients?q=Сараа&days=30
 * A8 Өвчтөнүүд: эмнэлэгт цаг авч байсан өвчтөнүүд, сүүлийн болон дараагийн үзлэгтэй.
 * days өгвөл тэр хугацаанд цаг авсан хүмүүсийг л харуулна.
 */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const db = getDb();
  const now = new Date();

  const since = q.days ? new Date(now.getTime() - q.days * 86_400_000) : null;
  const ids = (
    await db
      .selectDistinct({ id: appointments.patientId })
      .from(appointments)
      .where(since ? gte(appointments.startsAt, since) : undefined)
  ).map((r) => r.id);
  if (!ids.length) return ok([]);

  const like = q.q ? `%${q.q}%` : null;
  const people = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
      registerNo: users.registerNo,
      birthDate: users.birthDate,
      sex: users.sex,
    })
    .from(users)
    .where(
      and(
        inArray(users.id, ids),
        like ? or(ilike(users.name, like), ilike(users.phone, like), ilike(users.registerNo, like)) : undefined,
      ),
    )
    .orderBy(asc(users.name))
    .limit(500);
  if (!people.length) return ok([]);

  const visit = (when: "last" | "next") =>
    db
      .selectDistinctOn([appointments.patientId], {
        patientId: appointments.patientId,
        startsAt: appointments.startsAt,
        status: appointments.status,
        department: departments.nameMn,
      })
      .from(appointments)
      .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
      .innerJoin(departments, eq(departments.id, doctors.departmentId))
      .where(
        and(
          inArray(
            appointments.patientId,
            people.map((p) => p.id),
          ),
          ne(appointments.status, "CANCELLED"),
          when === "last" ? lt(appointments.startsAt, now) : gte(appointments.startsAt, now),
        ),
      )
      .orderBy(appointments.patientId, when === "last" ? desc(appointments.startsAt) : asc(appointments.startsAt));

  const [last, next, counts] = await Promise.all([
    visit("last"),
    visit("next"),
    db
      .select({ patientId: appointments.patientId, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(inArray(appointments.patientId, people.map((p) => p.id)))
      .groupBy(appointments.patientId),
  ]);
  const by = <T extends { patientId: string }>(rows: T[]) => new Map(rows.map((r) => [r.patientId, r]));
  const lastBy = by(last);
  const nextBy = by(next);
  const countBy = by(counts);

  return ok(
    people.map((p) => {
      const l = lastBy.get(p.id);
      const n = nextBy.get(p.id);
      return {
        ...p,
        visits: countBy.get(p.id)?.n ?? 0,
        lastVisit: l ? { startsAt: l.startsAt, department: l.department, status: l.status } : null,
        nextVisit: n ? { startsAt: n.startsAt, department: n.department, status: n.status } : null,
      };
    }),
  );
});
