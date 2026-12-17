import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { aiAssess, mergeUrgency } from "./ai";
import { evaluate, type Answer } from "./triage";

const { assessments } = schema;

/**
 * Үнэлгээг дуусгана: дүрмээр үнэлж, AI тайлбар нэмж, хадгална.
 * Яаралтай бол AI хүлээхгүй, шууд 103. AI түвшинг өсгөж болно, бууруулахгүй.
 * forceEmergency: AI чатад аюултай шинж илэрсэн үед.
 */
export async function finishAssessment(opts: {
  id: string;
  answers: Answer[];
  userId: string | null;
  lang: "mn" | "en";
  forceEmergency?: boolean;
}) {
  const rule = evaluate(opts.answers);
  if (opts.forceEmergency && rule.urgency !== "EMERGENCY") {
    rule.urgency = "EMERGENCY";
    rule.specialty = "emergency";
    rule.reasons = [...rule.reasons, "ai:emergency"];
  }
  const ai = rule.urgency === "EMERGENCY" ? null : await aiAssess(opts.answers, rule, opts.lang);
  const urgency = mergeUrgency(rule.urgency, ai?.urgency);
  const result = {
    ...rule,
    urgency,
    specialty: urgency === "EMERGENCY" ? "emergency" : rule.specialty,
    reasons: urgency !== rule.urgency ? [...rule.reasons, "ai:raised"] : rule.reasons,
  };
  const followUpAt = result.urgency === "SELF_CARE" || result.urgency === "SOON" ? new Date(Date.now() + 3 * 86_400_000) : null;
  await getDb()
    .update(assessments)
    .set({ answers: opts.answers, ...result, ai, completedAt: new Date(), followUpAt, userId: opts.userId })
    .where(eq(assessments.id, opts.id));
  return { ...result, ai };
}

export const DISCLAIMER = "Энэ нь онош биш. Эмчийн зөвлөгөөг орлохгүй.";
