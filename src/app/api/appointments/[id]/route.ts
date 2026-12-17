import { and, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";
import { calendarToken } from "@/lib/calendar";

const { appointments } = schema;
type Ctx = { params: Promise<{ id: string }> };

async function own(id: string, userId: string) {
  const a = await getDb().query.appointments.findFirst({
    where: and(eq(appointments.id, id), eq(appointments.patientId, userId)),
    with: { doctor: { with: { department: true, hospital: true } }, familyMember: true, assessment: true },
  });
  if (!a) throw new HttpError(404, "NOT_FOUND");
  return a;
}

export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const a = await own((await params).id, s.userId);
  return ok({ ...a, calendarToken: calendarToken(a.id) });
});

/** DELETE /api/appointments/:id — цуцлах */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const a = await own((await params).id, s.userId);
  if (a.status === "COMPLETED" || a.status === "CANCELLED") throw new HttpError(400, "CANNOT_CANCEL");
  const [updated] = await getDb()
    .update(appointments)
    .set({ status: "CANCELLED", cancelledAt: new Date() })
    .where(eq(appointments.id, a.id))
    .returning();
  return ok(updated);
});
