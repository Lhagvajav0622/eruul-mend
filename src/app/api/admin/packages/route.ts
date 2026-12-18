import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { body, handler, ok } from "@/lib/http";
import { PackageInput } from "@/lib/admin-schemas";
import { listPackages, toRow } from "@/lib/packages";

const { packages } = schema;

/** GET /api/admin/packages — бүх багц (идэвхгүйг ч) */
export const GET = handler(async () => {
  await requireUser("ADMIN", "DOCTOR");
  return ok(await listPackages(true));
});

/** POST /api/admin/packages — багц нэмэх */
export const POST = handler(async (req: Request) => {
  await requireUser("ADMIN");
  const data = await body(req, PackageInput);
  const [row] = await getDb().insert(packages).values(await toRow(data)).returning();
  return ok(row, 201);
});
