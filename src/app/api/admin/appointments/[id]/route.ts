import { z } from "zod";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";

const { appointments } = schema;
type Ctx = { params: Promise<{ id: string }> };

const Schema = z.object({
  status: z.enum(appointments.status.enumValues).optional(),
  doctorNote: z.string().max(2000).optional(),
});

/** PATCH /api/admin/appointments/:id — төлөв солих (Ирсэн, Үзлэг дууссан…), эмчийн тэмдэглэл */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await requireUser("ADMIN", "DOCTOR");
  const data = await body(req, Schema);
  const [updated] = await getDb()
    .update(appointments)
    .set({ ...data, ...(data.status === "CANCELLED" ? { cancelledAt: new Date() } : {}) })
    .where(eq(appointments.id, (await params).id))
    .returning();
  if (!updated) throw new HttpError(404, "NOT_FOUND");
  return ok(updated);
});
