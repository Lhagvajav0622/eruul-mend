import { and, desc, asc, eq, ilike } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";

const { doctors, departments, hospitals } = schema;

/** GET /api/doctors?department=internal&q=бат - апп-д харагдах эмч нар */
export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const department = url.searchParams.get("department");
  const q = url.searchParams.get("q")?.trim();
  const rows = await getDb()
    .select({ doctor: doctors, department: departments, hospital: { id: hospitals.id, name: hospitals.name, address: hospitals.address } })
    .from(doctors)
    .innerJoin(departments, eq(departments.id, doctors.departmentId))
    .innerJoin(hospitals, eq(hospitals.id, doctors.hospitalId))
    .where(
      and(
        eq(doctors.visibleInApp, true),
        department ? eq(departments.slug, department) : undefined,
        q ? ilike(doctors.name, `%${q}%`) : undefined,
      ),
    )
    .orderBy(desc(doctors.rating), asc(doctors.name));
  return ok(rows.map((r) => ({ ...r.doctor, department: r.department, hospital: r.hospital })));
});
