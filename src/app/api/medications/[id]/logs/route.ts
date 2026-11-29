import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";

const { medications, doseLogs } = schema;
type Ctx = { params: Promise<{ id: string }> };

const Schema = z.object({ scheduledAt: z.coerce.date(), status: z.enum(["TAKEN", "SKIPPED"]) });

/** POST /api/medications/:id/logs — «Уусан» / «Алгасах» */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const { id } = await params;
  const db = getDb();
  const [med] = await db.select().from(medications).where(and(eq(medications.id, id), eq(medications.userId, s.userId)));
  if (!med) throw new HttpError(404, "NOT_FOUND");
  const { scheduledAt, status } = await body(req, Schema);
  const [log] = await db
    .insert(doseLogs)
    .values({ medicationId: id, scheduledAt, status })
    .onConflictDoUpdate({ target: [doseLogs.medicationId, doseLogs.scheduledAt], set: { status, loggedAt: new Date() } })
    .returning();
  return ok(log, 201);
});
