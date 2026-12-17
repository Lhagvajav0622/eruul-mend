import { and, desc, eq, isNotNull, lt, or } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";

const { appointments, assessments } = schema;

/** GET /api/me/history — 5.x Өвчний түүх: өнгөрсөн үзлэгүүд ба дууссан AI үнэлгээнүүд */
export const GET = handler(async () => {
  const s = await requireUser();
  const db = getDb();
  const now = new Date();
  const [visits, triage] = await Promise.all([
    db.query.appointments.findMany({
      where: and(
        eq(appointments.patientId, s.userId),
        or(lt(appointments.startsAt, now), eq(appointments.status, "COMPLETED"), eq(appointments.status, "CANCELLED")),
      ),
      with: { doctor: { with: { department: true, hospital: true } }, assessment: { columns: { urgency: true } } },
      orderBy: desc(appointments.startsAt),
      limit: 100,
    }),
    db.query.assessments.findMany({
      where: and(eq(assessments.userId, s.userId), isNotNull(assessments.completedAt)),
      columns: { id: true, urgency: true, specialty: true, reasons: true, completedAt: true },
      orderBy: desc(assessments.completedAt),
      limit: 50,
    }),
  ]);
  return ok({ visits, assessments: triage });
});
