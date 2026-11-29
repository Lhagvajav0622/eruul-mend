import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";
import { localeFrom } from "@/lib/i18n";

const { departments, doctors, hospitals } = schema;

/** GET /api/departments?lang=en — тасгууд (эмчийн тоотой) */
export const GET = handler(async (req: Request) => {
  const en = localeFrom(req) === "en";
  const rows = await getDb()
    .select({
      id: departments.id,
      slug: departments.slug,
      nameMn: departments.nameMn,
      nameEn: departments.nameEn,
      hospitalId: hospitals.id,
      hospitalName: hospitals.name,
      doctorCount: sql<number>`count(${doctors.id})::int`,
    })
    .from(departments)
    .innerJoin(hospitals, eq(hospitals.id, departments.hospitalId))
    .leftJoin(doctors, eq(doctors.departmentId, departments.id))
    .groupBy(departments.id, hospitals.id)
    .orderBy(asc(departments.nameMn));
  return ok(
    rows.map(({ nameMn, nameEn, hospitalId, hospitalName, ...d }) => ({
      ...d,
      name: en ? nameEn : nameMn,
      hospital: { id: hospitalId, name: hospitalName },
    })),
  );
});
