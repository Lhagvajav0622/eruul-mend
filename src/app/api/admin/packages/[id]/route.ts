import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { PackageInput } from "@/lib/admin-schemas";
import { toRow } from "@/lib/packages";

const { packages } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/packages/:id — багц засах (бүх талбараар) */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await requireUser("ADMIN");
  const data = await body(req, PackageInput);
  const [row] = await getDb().update(packages).set(await toRow(data)).where(eq(packages.id, (await params).id)).returning();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok(row);
});

/** DELETE /api/admin/packages/:id — багц устгах. Өмнөх захиалгууд хэвээр үлдэнэ */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  await requireUser("ADMIN");
  const [row] = await getDb().delete(packages).where(eq(packages.id, (await params).id)).returning();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok({ ok: true });
});
