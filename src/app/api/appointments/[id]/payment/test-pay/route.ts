import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";
import { markPaid, paymentMode } from "@/lib/payments";

const { appointments, doctors } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** POST /api/appointments/:id/payment/test-pay - зөвхөн туршилтын горимд: төлөгдсөнд тооцно */
export const POST = handler(async (_req: Request, { params }: Ctx) => {
  if (paymentMode() !== "test") throw new HttpError(404, "NOT_FOUND");
  const s = await requireUser();
  const id = (await params).id;
  const [row] = await getDb()
    .select({ fee: sql<number>`coalesce(${appointments.price}, ${doctors.fee})`.mapWith(Number) })
    .from(appointments)
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
    .where(and(eq(appointments.id, id), eq(appointments.patientId, s.userId)));
  if (!row) throw new HttpError(404, "NOT_FOUND");
  await markPaid(id, row.fee);
  return ok({ status: "PAID" });
});
