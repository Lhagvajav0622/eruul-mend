import { z } from "zod";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, isUniqueViolation, ok } from "@/lib/http";

const { appointments, doctors } = schema;
type Ctx = { params: Promise<{ id: string }> };

const Schema = z.object({
  status: z.enum(appointments.status.enumValues).optional(),
  doctorNote: z.string().max(2000).optional(),
  /** Цаг шилжүүлэх */
  startsAt: z.coerce.date().optional(),
});

/** PATCH /api/admin/appointments/:id - төлөв солих (Ирсэн, Үзлэг дууссан…), эмчийн тэмдэглэл */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await requireUser("ADMIN", "DOCTOR");
  const data = await body(req, Schema);
  const id = (await params).id;
  const db = getDb();
  const extra: Partial<typeof appointments.$inferInsert> = {};
  if (data.status === "CANCELLED") extra.cancelledAt = new Date();
  if (data.startsAt) {
    const [cur] = await db
      .select({ slot: doctors.slotMinutes })
      .from(appointments)
      .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
      .where(eq(appointments.id, id));
    if (!cur) throw new HttpError(404, "NOT_FOUND");
    if (data.startsAt <= new Date()) throw new HttpError(400, "PAST_TIME", "Өнгөрсөн цаг сонгох боломжгүй");
    extra.endsAt = new Date(data.startsAt.getTime() + cur.slot * 60_000);
  }
  try {
    const [updated] = await db
      .update(appointments)
      .set({ ...data, ...extra })
      .where(eq(appointments.id, id))
      .returning();
    if (!updated) throw new HttpError(404, "NOT_FOUND");
    return ok(updated);
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "SLOT_TAKEN", "Энэ цаг захиалагдсан байна");
    throw e;
  }
});
