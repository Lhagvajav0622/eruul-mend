import { and, eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { qpayProvider } from "./qpay";
import { testProvider } from "./test";
import type { PaymentProvider } from "./types";

const { appointments } = schema;

/** Төлөгдөөгүй цагийг хэдэн минут барих вэ */
export const HOLD_MINUTES = 10;

/**
 * PAYMENT_MODE=live -> жинхэнэ QPay (QPAY_* тохиргоотой). Бусад үед туршилтын горим:
 * апп "Тест: төлөгдсөнд тооцох" товч харуулна.
 */
export const paymentMode = (): "test" | "live" => (process.env.PAYMENT_MODE === "live" ? "live" : "test");
export const provider = (): PaymentProvider => (paymentMode() === "live" ? qpayProvider : testProvider);

/** Хугацаа нь дууссан, төлөгдөөгүй цагуудыг цуцалж сул болгоно */
export async function releaseExpiredHolds() {
  await getDb()
    .update(appointments)
    .set({ status: "CANCELLED", cancelledAt: new Date() })
    .where(and(eq(appointments.status, "PENDING"), eq(appointments.paidAmount, 0), lt(appointments.holdUntil, sql`now()`)));
}

/** Төлбөр орсон бол захиалгыг баталгаажуулна */
export async function markPaid(id: string, amount: number) {
  await getDb()
    .update(appointments)
    .set({ status: "CONFIRMED", paidAmount: amount, holdUntil: null })
    .where(and(eq(appointments.id, id), eq(appointments.status, "PENDING")));
}

export const siteUrl = () => {
  const p = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.PUBLIC_API_URL || (p ? `https://${p}` : "http://localhost:3000")).replace(/\/$/, "");
};
