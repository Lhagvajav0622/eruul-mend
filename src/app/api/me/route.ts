import { z } from "zod";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, isUniqueViolation, ok } from "@/lib/http";

const { users, familyMembers } = schema;

/** GET /api/me - профайл + хүртээмжийн тохиргоо + гэр бүл */
export const GET = handler(async () => {
  const s = await requireUser();
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, s.userId));
  if (!user) throw new HttpError(404, "NOT_FOUND");
  const family = await db.select().from(familyMembers).where(eq(familyMembers.ownerId, s.userId));
  return ok({ ...user, familyMembers: family });
});

// Регистр: эхний 2 кирилл үсэг + 8 оронтой тоо (жишээ УБ95031212)
const REGISTER = /^[А-ЯЁӨҮ]{2}\d{8}$/;

const Patch = z
  .object({
    name: z.string().min(2).max(80),
    registerNo: z.string().toUpperCase().regex(REGISTER, "Регистрийн дугаар буруу"),
    sex: z.enum(["female", "male"]),
    birthDate: z.coerce.date(),
    bloodType: z.enum(["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]),
    allergies: z.array(z.string().max(60)).max(20),
    email: z.string().email().or(z.literal("")),
    locale: z.enum(["mn", "en"]),
    textSize: z.enum(["DEFAULT", "LARGE", "XLARGE"]),
    highContrast: z.boolean(),
    readAloud: z.boolean(),
    speakForMe: z.boolean(),
    reduceMotion: z.boolean(),
    haptics: z.boolean(),
    onboardingSeen: z.boolean(),
  })
  .partial();

/** PATCH /api/me - профайл, хэл, хүртээмж шинэчлэх */
export const PATCH = handler(async (req: Request) => {
  const s = await requireUser();
  const { onboardingSeen, email, ...data } = await body(req, Patch);
  try {
    const [user] = await getDb()
      .update(users)
      .set({
        ...data,
        ...(email !== undefined ? { email: email || null } : {}),
        ...(onboardingSeen ? { onboardingSeenAt: new Date() } : {}),
      })
      .where(eq(users.id, s.userId))
      .returning();
    return ok(user);
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "REGISTER_TAKEN", "Энэ регистр бүртгэлтэй байна");
    throw e;
  }
});
