import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";

const { users } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/admin/staff/:id - ажилтны эрхийг хасна (өөрийгөө хасахгүй) */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser("ADMIN");
  const id = (await params).id;
  if (id === s.userId) throw new HttpError(400, "CANNOT_REMOVE_SELF", "Өөрийн эрхийг хасах боломжгүй");
  const [row] = await getDb().update(users).set({ role: "PATIENT" }).where(eq(users.id, id)).returning({ id: users.id });
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok({ ok: true });
});
