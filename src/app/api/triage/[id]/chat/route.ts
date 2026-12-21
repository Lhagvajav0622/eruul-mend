import { z } from "zod";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { localeFrom } from "@/lib/i18n";
import { nextQuestion, progress, type Answer } from "@/lib/triage";
import { chatTurn } from "@/lib/ai-chat";
import { DISCLAIMER, finishAssessment } from "@/lib/triage-finish";

const { assessments } = schema;
type Ctx = { params: Promise<{ id: string }> };

const Schema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(1000) }))
    .min(1)
    .max(12),
  guestToken: z.string().optional(),
});

// AI удвал дүрмийн асуулт руу шилжих хугацаа үлдээнэ
export const maxDuration = 60;

/**
 * POST /api/triage/:id/chat - 2.3 AI-тай чөлөөтэй ярилцах.
 * Буцаах:
 *  - { reply }                       AI тодруулах асуулт асуусан, чат үргэлжилнэ
 *  - { reply, question, progress }   хангалттай мэдээлэл цугласан, үлдсэн асуултыг 2.4 дээр
 *  - { reply, result, progress }     бүх мэдээлэл бүрэн (эсвэл яаралтай), шууд дүн
 *  - { mode: "fallback", question, progress }  AI ажиллахгүй үед: эхний мессежийг шинж тэмдэг гэж авна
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

  const lang = localeFrom(req);
  const firstUser = input.messages.find((m) => m.role === "user")?.content ?? "";
  const turn = await chatTurn(input.messages, lang);

  // AI ажиллахгүй: хуучин урсгал
  if (!turn) {
    const answers: Answer[] = [{ questionId: "symptom", value: firstUser.slice(0, 500) }];
    await db.update(assessments).set({ answers }).where(eq(assessments.id, id));
    return ok({ mode: "fallback", question: nextQuestion(answers), progress: progress(answers) });
  }

  if (!turn.ready && !turn.emergency) return ok({ reply: turn.reply });

  // Өмнө нь товчоор хариулсан зүйлийг AI-н гаргасан утгаар дарахгүй
  const prev = a.answers as Answer[];
  const answers = [...prev, ...turn.answers.filter((x) => !prev.some((p) => p.questionId === x.questionId))];
  const prog = progress(answers);
  const next = turn.emergency ? null : nextQuestion(answers);
  if (next) {
    await db.update(assessments).set({ answers }).where(eq(assessments.id, id));
    return ok({ reply: turn.reply, question: next, progress: prog });
  }
  const result = await finishAssessment({ id, answers, userId: s?.userId ?? a.userId, lang, forceEmergency: turn.emergency });
  return ok({ reply: turn.reply, result, progress: { ...prog, remaining: 0, done: true }, disclaimer: DISCLAIMER });
});
