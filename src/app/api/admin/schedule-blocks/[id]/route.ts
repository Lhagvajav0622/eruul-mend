import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";

const { scheduleBlocks } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/admin/schedule-blocks/:id - хаасан цагийг буцааж нээх */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  await requireUser("ADMIN", "DOCTOR");
  const [row] = await getDb().delete(scheduleBlocks).where(eq(scheduleBlocks.id, (await params).id)).returning();
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok({ ok: true });
});
