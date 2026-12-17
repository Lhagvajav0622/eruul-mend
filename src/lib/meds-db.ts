import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { daySchedule } from "./meds";
import { ubDate } from "./slots";

const { medications, doseLogs } = schema;

/** Хэрэглэгчийн тухайн өдрийн эмийн хуваарийг өгөгдлийн сангаас уншина */
export async function loadDay(userId: string, date: string) {
  const db = getDb();
  const meds = await db.select().from(medications).where(eq(medications.userId, userId));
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
  return daySchedule(meds, logs, date);
}
