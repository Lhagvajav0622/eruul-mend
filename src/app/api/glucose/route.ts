import { and, desc, eq, gte } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { body, handler, ok } from "@/lib/http";
import { GlucoseInput } from "@/lib/schemas";
import { glucoseLevel } from "@/lib/glucose";

const { glucoseReadings } = schema;

/** GET /api/glucose?hours=8 - сүүлийн хэмжилтүүд + график өгөгдөл */
export const GET = handler(async (req: Request) => {
  const s = await requireUser();
  const hours = Math.min(Number(new URL(req.url).searchParams.get("hours") ?? 24) || 24, 24 * 90);
  const rows = await getDb()
    .select()
    .from(glucoseReadings)
    .where(and(eq(glucoseReadings.userId, s.userId), gte(glucoseReadings.takenAt, new Date(Date.now() - hours * 3600_000))))
    .orderBy(desc(glucoseReadings.takenAt));
  const readings = rows.map((r) => ({ ...r, level: glucoseLevel(r.value) }));
  return ok({ latest: readings[0] ?? null, targetRange: { low: 3.9, high: 10.0, unit: "mmol/L" }, readings });
});

/** POST /api/glucose - NFC мэдрэгчээс эсвэл гараар оруулсан утга */
export const POST = handler(async (req: Request) => {
  const s = await requireUser();
  const data = await body(req, GlucoseInput);
  const [row] = await getDb().insert(glucoseReadings).values({ ...data, userId: s.userId }).returning();
  return ok({ ...row, level: glucoseLevel(row.value) }, 201);
});
