import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { DoctorInput } from "@/lib/admin-schemas";

const { doctors, departments } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/doctors/:id - засах, апп-д харагдах эсэх */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await requireUser("ADMIN");
  const data = await body(req, DoctorInput.partial());
  const db = getDb();
  const set: Partial<typeof doctors.$inferInsert> = { ...data };
  delete (set as { departmentSlug?: string }).departmentSlug;
  if (data.departmentSlug) {
    const [dep] = await db.select().from(departments).where(eq(departments.slug, data.departmentSlug));
    if (!dep) throw new HttpError(404, "DEPARTMENT_NOT_FOUND");
    set.departmentId = dep.id;
  }
  const [row] = await db.update(doctors).set(set).where(eq(doctors.id, (await params).id)).returning();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok(row);
});
