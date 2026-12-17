import { z } from "zod";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { QUESTIONS, evaluate, nextQuestion, progress, type Answer } from "@/lib/triage";
import { aiAssess, mergeUrgency } from "@/lib/ai";
import { localeFrom } from "@/lib/i18n";

const { assessments } = schema;
type Ctx = { params: Promise<{ id: string }> };

const Schema = z.object({
  questionId: z.string(),
  value: z.union([z.string().max(500), z.array(z.string()), z.number()]),
  guestToken: z.string().optional(),
});

/**
 * POST /api/triage/:id/answer — хариулт өгөх.
 * Буцаах: дараагийн асуулт + progress (Асуулт 3/7), эсвэл эцсийн дүн.
 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const input = await body(req, Schema);
  const s = await getSession();
  const db = getDb();

  const [a] = await db.select().from(assessments).where(eq(assessments.id, id));
  if (!a) throw new HttpError(404, "NOT_FOUND");
  const allowed = (s && a.userId === s.userId) || (a.guestToken && a.guestToken === input.guestToken);
  if (!allowed) throw new HttpError(403, "FORBIDDEN");
  if (a.completedAt) throw new HttpError(400, "ALREADY_COMPLETED");

  const q = QUESTIONS.find((x) => x.id === input.questionId);
  if (!q) throw new HttpError(400, "UNKNOWN_QUESTION");
  if (q.type === "scale" && (typeof input.value !== "number" || input.value < (q.min ?? 0) || input.value > (q.max ?? 10))) {
    throw new HttpError(400, "INVALID_VALUE");
  }

  const prev = (a.answers as Answer[]).filter((x) => x.questionId !== q.id);
  const answers: Answer[] = [...prev, { questionId: q.id, value: input.value }];
  const next = nextQuestion(answers);
  const prog = progress(answers);

  if (next) {
    await db.update(assessments).set({ answers }).where(eq(assessments.id, id));
    return ok({ question: next, progress: prog });
  }

  const rule = evaluate(answers);
  // Яаралтай бол AI хүлээхгүй, шууд 103. Бусад үед AI тайлбар нэмж, шаардлагатай бол түвшинг өсгөнө.
  const ai = rule.urgency === "EMERGENCY" ? null : await aiAssess(answers, rule, localeFrom(req));
  const urgency = mergeUrgency(rule.urgency, ai?.urgency);
  const result = {
    ...rule,
    urgency,
    specialty: urgency === "EMERGENCY" ? "emergency" : rule.specialty,
    reasons: urgency !== rule.urgency ? [...rule.reasons, "ai:raised"] : rule.reasons,
  };
  const followUpAt = result.urgency === "SELF_CARE" || result.urgency === "SOON" ? new Date(Date.now() + 3 * 86_400_000) : null;
  await db
    .update(assessments)
    .set({ answers, ...result, ai, completedAt: new Date(), followUpAt, userId: s?.userId ?? a.userId })
    .where(eq(assessments.id, id));
  return ok({ result: { ...result, ai }, progress: prog, disclaimer: "Энэ нь онош биш. Эмчийн зөвлөгөөг орлохгүй." });
});
