import { z } from "zod";
import { requestOtp } from "@/lib/auth";
import { body, handler, ok } from "@/lib/http";

const Schema = z.object({ phone: z.string().min(8) });

/** POST /api/auth/otp/request — SMS код илгээх */
export const POST = handler(async (req: Request) => {
  const { phone } = await body(req, Schema);
  return ok(await requestOtp(phone));
});
