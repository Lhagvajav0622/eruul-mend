import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";
import { nextQuestion, progress } from "@/lib/triage";

const { assessments } = schema;

/**
 * POST /api/triage - шинэ үнэлгээ эхлүүлэх.
 * Нэвтрээгүй хэрэглэгчид guestToken өгнө (дараа нь нэвтэрвэл холбогдоно).
 */
export const POST = handler(async () => {
  const s = await getSession();
  const guestToken = s ? null : crypto.randomUUID();
  const [a] = await getDb().insert(assessments).values({ userId: s?.userId ?? null, guestToken }).returning();
  return ok({ id: a.id, guestToken, question: nextQuestion([]), progress: progress([]) }, 201);
});

/** GET /api/triage - миний өмнөх үнэлгээнүүд */
export const GET = handler(async () => {
  const s = await getSession();
  if (!s) return ok([]);
  return ok(
    await getDb()
      .select()
      .from(assessments)
      .where(and(eq(assessments.userId, s.userId), isNotNull(assessments.completedAt)))
      .orderBy(desc(assessments.createdAt))
      .limit(20),
  );
});
