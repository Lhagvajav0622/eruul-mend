import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import { HttpError } from "./http";

const COOKIE = "session";
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 3;
const { otpCodes, users } = schema;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET тохируулаагүй байна");
  return new TextEncoder().encode(s);
}

export const hashCode = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}:${process.env.AUTH_SECRET ?? ""}`).digest("hex");

/** Монгол утасны дугаарыг +976XXXXXXXX хэлбэрт оруулна */
export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "").replace(/^976/, "");
  if (!/^[6-9]\d{7}$/.test(digits)) throw new HttpError(400, "INVALID_PHONE", "Утасны дугаар буруу байна");
  return `+976${digits}`;
}

export async function requestOtp(rawPhone: string) {
  const db = getDb();
  const phone = normalizePhone(rawPhone);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), gt(otpCodes.createdAt, new Date(Date.now() - 60_000))));
  if (n > 0) throw new HttpError(429, "TOO_SOON", "1 минутын дараа дахин оролдоно уу");

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(otpCodes).values({ phone, codeHash: hashCode(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) });
  const dev = process.env.OTP_DEV_MODE === "true";
  const sent = await sendOtpSms(phone, code);
  // SMS яваагүй бөгөөд туршилтын горим асаалттай бол кодыг хариунд буцаана
  if (!sent && !dev) throw new HttpError(503, "SMS_UNAVAILABLE", "Код илгээж чадсангүй. Дахин оролдоно уу");
  return { phone, expiresIn: OTP_TTL_MS / 1000, sms: sent, ...(!sent && dev ? { devCode: code } : {}) };
}

/** Туршилтын бүртгэлүүд (seed) болон OTP_DEV_PHONES-д SMS явуулахгүй */
const devPhones = () => new Set(["88112233", "99119911", "99119922", ...(process.env.OTP_DEV_PHONES ?? "").split(",").map((x) => x.trim()).filter(Boolean)]);

/**
 * Verify.MN Notify-оор нэвтрэх код илгээнэ (otp.login загвар). VERIFY_MN_KEY тохируулаагүй бол явуулахгүй.
 * Амжилттай хүлээн авсан бол true.
 */
async function sendOtpSms(phone: string, code: string): Promise<boolean> {
  const key = (process.env.VERIFY_MN_KEY ?? "").trim();
  if (!key || devPhones().has(phone.replace(/^\+976/, ""))) return false;
  try {
    const res = await fetch("https://api.verify.mn/notify", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
      body: JSON.stringify({ phone, type: "otp.login", data: { code, minutes: Math.round(OTP_TTL_MS / 60_000) } }),
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) return true;
    console.error("Verify.MN notify", res.status, (await res.text().catch(() => "")).slice(0, 200));
    return false;
  } catch (e) {
    console.error("Verify.MN notify", e instanceof Error ? e.message : e);
    return false;
  }
}

export async function verifyOtp(rawPhone: string, code: string) {
  const db = getDb();
  const phone = normalizePhone(rawPhone);
  const [otp] = await db
    .select()
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), isNull(otpCodes.usedAt), gt(otpCodes.expiresAt, new Date())))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);
  if (!otp) throw new HttpError(400, "CODE_EXPIRED", "Кодын хугацаа дууссан");
  if (otp.attempts >= OTP_MAX_ATTEMPTS) throw new HttpError(429, "TOO_MANY_ATTEMPTS", "Оролдлого дууслаа");

  if (otp.codeHash !== hashCode(phone, code)) {
    const left = OTP_MAX_ATTEMPTS - otp.attempts - 1;
    await db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
    throw new HttpError(400, "WRONG_CODE", `Код буруу байна. ${left} оролдлого үлдлээ`);
  }
  await db.update(otpCodes).set({ usedAt: new Date() }).where(eq(otpCodes.id, otp.id));

  let [user] = await db.select().from(users).where(eq(users.phone, phone));
  const isNew = !user;
  if (!user) [user] = await db.insert(users).values({ phone }).returning();

  const token = await new SignJWT({ sub: user.id, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return { user, token, isNew };
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

export type Session = { userId: string; role: Role };

export async function verifyToken(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return { userId: String(payload.sub), role: payload.role as Role };
  } catch {
    return null;
  }
}

/** Cookie эсвэл "Authorization: Bearer" толгойгоос хэрэглэгчийг уншина */
export async function getSession(): Promise<Session | null> {
  const bearer = (await headers()).get("authorization")?.replace(/^Bearer\s+/i, "");
  const token = bearer || (await cookies()).get(COOKIE)?.value;
  return token ? verifyToken(token) : null;
}

export async function requireUser(...roles: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) throw new HttpError(401, "UNAUTHORIZED", "Нэвтэрнэ үү");
  if (roles.length && !roles.includes(s.role)) throw new HttpError(403, "FORBIDDEN");
  return s;
}
