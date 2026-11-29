import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok, todayUB } from "@/lib/http";
import { daySchedule } from "@/lib/meds";
import { ubDate } from "@/lib/slots";

const { medications, doseLogs } = schema;

/** GET /api/medications/today?date=2026-11-30 — өдрийн хуваарь (Өглөө/Өдөр/Орой) */
export const GET = handler(async (req: Request) => {
  const s = await requireUser();
  const date = new URL(req.url).searchParams.get("date") ?? todayUB();
  const db = getDb();
  const meds = await db.select().from(medications).where(eq(medications.userId, s.userId));
  const logs = meds.length
    ? await db
        .select()
        .from(doseLogs)
        .where(
          and(
            inArray(doseLogs.medicationId, meds.map((m) => m.id)),
            gte(doseLogs.scheduledAt, ubDate(date, "00:00")),
            lte(doseLogs.scheduledAt, ubDate(date, "23:59")),
          ),
        )
    : [];
  return ok(daySchedule(meds, logs, date));
});
