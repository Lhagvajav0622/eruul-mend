import { z } from "zod";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";
import { ubDate } from "@/lib/slots";

const { appointments, assessments, departments, doctors } = schema;

const Query = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(appointments.status.enumValues).optional(),
  doctorId: z.string().optional(),
  department: z.string().optional(),
  urgency: z.enum(assessments.urgency.enumValues).optional(),
});

/**
 * GET /api/admin/appointments?date=2026-12-01&status=CONFIRMED&department=internal&doctorId=…&urgency=TODAY
 * Эмнэлгийн самбар (A3 Цаг захиалгууд)
 */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const db = getDb();

  const doctorIds = q.department
    ? (
        await db
          .select({ id: doctors.id })
          .from(doctors)
          .innerJoin(departments, eq(departments.id, doctors.departmentId))
          .where(eq(departments.slug, q.department))
      ).map((d) => d.id)
    : null;
  const assessmentIds = q.urgency
    ? (await db.select({ id: assessments.id }).from(assessments).where(eq(assessments.urgency, q.urgency))).map((a) => a.id)
    : null;
  if ((doctorIds && !doctorIds.length) || (assessmentIds && !assessmentIds.length)) return ok([]);

  const rows = await db.query.appointments.findMany({
    where: and(
      q.date ? gte(appointments.startsAt, ubDate(q.date, "00:00")) : undefined,
      q.date ? lte(appointments.startsAt, ubDate(q.date, "23:59")) : undefined,
      q.status ? eq(appointments.status, q.status) : undefined,
      q.doctorId ? eq(appointments.doctorId, q.doctorId) : undefined,
      doctorIds ? inArray(appointments.doctorId, doctorIds) : undefined,
      assessmentIds ? inArray(appointments.assessmentId, assessmentIds) : undefined,
    ),
    with: {
      patient: { columns: { id: true, name: true, phone: true, registerNo: true, bloodType: true, allergies: true } },
      familyMember: true,
      doctor: { with: { department: true } },
      assessment: { columns: { urgency: true, specialty: true, reasons: true, ai: true } },
    },
    orderBy: asc(appointments.startsAt),
    limit: 200,
  });
  return ok(rows);
});
