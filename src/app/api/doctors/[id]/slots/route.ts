import { and, eq, gte, lte, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";
import { freeSlots, ubDate } from "@/lib/slots";
import { releaseExpiredHolds } from "@/lib/payments";

const { doctors, appointments, scheduleBlocks } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** GET /api/doctors/:id/slots?date=2026-12-01 - тухайн өдрийн сул цаг */
export const GET = handler(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const date = new URL(req.url).searchParams.get("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "INVALID_DATE", "date=YYYY-MM-DD");

  const db = getDb();
  await releaseExpiredHolds();
  const [doctor] = await db.select().from(doctors).where(eq(doctors.id, id));
  if (!doctor) throw new HttpError(404, "NOT_FOUND");

  const dayStart = ubDate(date, "00:00");
  const dayEnd = ubDate(date, "23:59");
  const [appts, blocks] = await Promise.all([
    db
      .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(and(eq(appointments.doctorId, id), gte(appointments.startsAt, dayStart), lte(appointments.startsAt, dayEnd), ne(appointments.status, "CANCELLED"))),
    db
      .select({ startsAt: scheduleBlocks.startsAt, endsAt: scheduleBlocks.endsAt })
      .from(scheduleBlocks)
      .where(and(eq(scheduleBlocks.doctorId, id), lte(scheduleBlocks.startsAt, dayEnd), gte(scheduleBlocks.endsAt, dayStart))),
  ]);
  return ok({ date, slots: freeSlots(doctor, date, [...appts, ...blocks]) });
});
