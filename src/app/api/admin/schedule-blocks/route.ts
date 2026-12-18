import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { BlockInput } from "@/lib/admin-schemas";
import { ubDate } from "@/lib/slots";

const { scheduleBlocks } = schema;

/** POST /api/admin/schedule-blocks - "Цаг хаах" (сургалт, чөлөө). Энэ хугацаанд апп-д сул цаг харагдахгүй */
export const POST = handler(async (req: Request) => {
  await requireUser("ADMIN", "DOCTOR");
  const b = await body(req, BlockInput);
  if (b.from >= b.to) throw new HttpError(400, "INVALID_RANGE", "Эхлэх цаг дуусахаас өмнө байх ёстой");
  const [row] = await getDb()
    .insert(scheduleBlocks)
    .values({ doctorId: b.doctorId, startsAt: ubDate(b.date, b.from), endsAt: ubDate(b.date, b.to), reason: b.reason ?? null })
    .returning();
  return ok(row, 201);
});
