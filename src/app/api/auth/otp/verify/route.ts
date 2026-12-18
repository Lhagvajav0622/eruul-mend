import { z } from "zod";
import { verifyOtp } from "@/lib/auth";
import { body, handler, ok } from "@/lib/http";

const Schema = z.object({ phone: z.string().min(8), code: z.string().regex(/^\d{6}$/) });

/** POST /api/auth/otp/verify - кодыг шалгаж нэвтрүүлэх (session cookie + token буцаана) */
export const POST = handler(async (req: Request) => {
  const { phone, code } = await body(req, Schema);
  return ok(await verifyOtp(phone, code));
});
