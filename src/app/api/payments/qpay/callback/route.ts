import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";
import { markPaid, provider } from "@/lib/payments";

const { appointments, doctors } = schema;

/**
 * GET/POST /api/payments/qpay/callback?appt=... — QPay төлбөр орсныг мэдэгдэнэ.
 * Callback-д итгэхгүй: QPay-ээс өөрөөс нь дахин шалгаж баталгаажуулна.
 */
async function handle(req: Request) {
  const id = new URL(req.url).searchParams.get("appt");
  if (!id) return ok({ ok: true });
  const [row] = await getDb()
    .select({ a: appointments, fee: sql<number>`coalesce(${appointments.price}, ${doctors.fee})`.mapWith(Number) })
    .from(appointments)
    .innerJoin(doctors, eq(doctors.id, appointments.doctorId))
    .where(eq(appointments.id, id));
  if (row?.a.invoiceId && row.a.status === "PENDING") {
    const paid = await provider()
      .isPaid(row.a.invoiceId, row.fee)
      .catch(() => false);
    if (paid) await markPaid(id, row.fee);
  }
  return ok({ ok: true });
}

export const GET = handler(handle);
export const POST = handler(handle);
