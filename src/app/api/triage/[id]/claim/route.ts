import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";

const { assessments } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** POST /api/triage/:id/claim — зочноор хийсэн үнэлгээг нэвтэрсэн хэрэглэгчид холбоно (2.11) */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const { guestToken } = await body(req, z.object({ guestToken: z.string().min(10) }));
  const [row] = await getDb()
    .update(assessments)
    .set({ userId: s.userId, guestToken: null })
    .where(and(eq(assessments.id, (await params).id), eq(assessments.guestToken, guestToken), isNull(assessments.userId)))
    .returning({ id: assessments.id });
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return ok({ ok: true });
});
