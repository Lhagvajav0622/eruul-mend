import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";
import { markPaid, paymentMode, provider, siteUrl } from "@/lib/payments";

const { appointments, doctors } = schema;
type Ctx = { params: Promise<{ id: string }> };

async function load(id: string, userId: string) {
  const [row] = await getDb()
    .select({ a: appointments, fee: sql<number>`coalesce(${appointments.price}, ${doctors.fee})`.mapWith(Number), doctorName: doctors.name })
    .from(appointments)
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
    .where(and(eq(appointments.id, id), eq(appointments.patientId, userId)));
  if (!row) throw new HttpError(404, "NOT_FOUND");
  return row;
}

const expired = (a: { holdUntil: Date | null }) => Boolean(a.holdUntil && a.holdUntil < new Date());

/**
 * POST /api/appointments/:id/payment - 3.10 QPay нэхэмжлэл үүсгэх (байвал дахин ашиглана).
 * Буцаах: { status, amount, expiresAt, test, qrImage?, qrText?, links[] }
 */
export const POST = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const id = (await params).id;
  const { a, fee, doctorName } = await load(id, s.userId);
  if (a.status === "CONFIRMED" || a.paidAmount > 0) return ok({ status: "PAID", amount: fee });
  if (a.status !== "PENDING" || expired(a)) return ok({ status: "EXPIRED", amount: fee });

  const p = provider();
  if (!p.available()) throw new HttpError(503, "PAYMENTS_UNAVAILABLE", "Төлбөрийн үйлчилгээ түр ажиллахгүй байна");
  const code = `EM${id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  // Нэг захиалгад нэг нэхэмжлэл: QPay-ийн QR, холбоосыг хадгалдаггүй тул дахин үүсгэхдээ хуучныг цуцална
  if (a.invoiceId && p.cancelInvoice) await p.cancelInvoice(a.invoiceId).catch(() => undefined);
  let inv;
  try {
    inv = await p.createInvoice({
      code,
      amountMnt: fee,
      description: `Эрүүл мэнд: ${doctorName}, үзлэгийн төлбөр`,
      callbackUrl: `${siteUrl()}/api/payments/qpay/callback?appt=${encodeURIComponent(id)}`,
    });
  } catch (e) {
    console.error("QPay invoice", e instanceof Error ? e.message : e);
    throw new HttpError(502, "PAYMENT_PROVIDER_ERROR", "QPay-тэй холбогдож чадсангүй. Дахин оролдоно уу");
  }
  await getDb().update(appointments).set({ invoiceId: inv.invoiceId }).where(eq(appointments.id, id));
  return ok({
    status: "UNPAID",
    code,
    amount: fee,
    expiresAt: a.holdUntil,
    test: paymentMode() === "test",
    qrImage: inv.qrImage ?? null,
    qrText: inv.qrText ?? null,
    links: inv.links ?? [],
  });
});

/** GET /api/appointments/:id/payment - төлөгдсөн эсэхийг QPay-ээс шалгана. { status: UNPAID | PAID | EXPIRED } */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const id = (await params).id;
  const { a, fee } = await load(id, s.userId);
  if (a.status === "CONFIRMED" || a.paidAmount > 0) return ok({ status: "PAID" });
  if (a.status !== "PENDING" || expired(a) || !a.invoiceId) return ok({ status: a.invoiceId ? "EXPIRED" : "UNPAID" });
  const paid = await provider()
    .isPaid(a.invoiceId, fee)
    .catch(() => false);
  if (paid) await markPaid(id, fee);
  return ok({ status: paid ? "PAID" : "UNPAID" });
});
