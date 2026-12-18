import { and, asc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok, todayUB } from "@/lib/http";
import { DoctorInput } from "@/lib/admin-schemas";
import { ubDate } from "@/lib/slots";

const { doctors, departments, hospitals, appointments } = schema;

/** GET /api/admin/doctors — A6 Эмч нар (апп-д нуусан эмч нарыг ч), өнөөдрийн захиалгын тоотой */
export const GET = handler(async () => {
  await requireUser("ADMIN", "DOCTOR");
  const db = getDb();
  const day = todayUB();
  const [rows, today, deps] = await Promise.all([
    db
      .select({ doctor: doctors, department: departments, hospital: { id: hospitals.id, name: hospitals.name, address: hospitals.address } })
      .from(doctors)
      .innerJoin(departments, eq(departments.id, doctors.departmentId))
      .innerJoin(hospitals, eq(hospitals.id, doctors.hospitalId))
      .orderBy(asc(departments.nameMn), asc(doctors.name)),
    db
      .select({ doctorId: appointments.doctorId, n: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(gte(appointments.startsAt, ubDate(day, "00:00")), lte(appointments.startsAt, ubDate(day, "23:59")), ne(appointments.status, "CANCELLED")))
      .groupBy(appointments.doctorId),
    db.select().from(departments).orderBy(asc(departments.nameMn)),
  ]);
  const booked = new Map(today.map((t) => [t.doctorId, t.n]));
  return ok({
    departments: deps.map((d) => ({ slug: d.slug, nameMn: d.nameMn })),
    doctors: rows.map((r) => ({ ...r.doctor, department: r.department, hospital: r.hospital, bookedToday: booked.get(r.doctor.id) ?? 0 })),
  });
});

/** POST /api/admin/doctors — A7 Эмч нэмэх */
export const POST = handler(async (req: Request) => {
  await requireUser("ADMIN");
  const data = await body(req, DoctorInput);
  if (data.workStart >= data.workEnd) throw new HttpError(400, "INVALID_HOURS", "Ажлын цаг буруу байна");
  const db = getDb();
  const [dep] = await db.select().from(departments).where(eq(departments.slug, data.departmentSlug));
  if (!dep) throw new HttpError(404, "DEPARTMENT_NOT_FOUND");
  const { departmentSlug: _slug, ...rest } = data;
  void _slug;
  const [row] = await db
    .insert(doctors)
    .values({ ...rest, room: rest.room ?? null, bio: rest.bio ?? null, departmentId: dep.id, hospitalId: dep.hospitalId })
    .returning();
  return ok(row, 201);
});
