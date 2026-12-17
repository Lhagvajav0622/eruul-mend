import type { Invoice, PaymentProvider } from "./types";

/**
 * QPay V2 (merchant.qpay.mn), Номхон, Дугтуйтай ижил холболт.
 *   POST /v2/auth/token      Basic (username:password) -> access_token
 *   POST /v2/invoice         нэхэмжлэл -> invoice_id, qr_text, qr_image, urls[]
 *   POST /v2/payment/check   { object_type: "INVOICE", object_id } -> rows[{ payment_status, payment_amount }]
 * Env: QPAY_BASE_URL (sandbox: https://merchant-sandbox.qpay.mn), QPAY_USERNAME, QPAY_PASSWORD, QPAY_INVOICE_CODE.
 * Callback зөвхөн "ямар нэг юм болсон" гэж мэдээлнэ, төлбөрийг payment/check-ээр баталгаажуулна.
 */

const env = (k: string) => (process.env[k] ?? "").trim();
const baseUrl = () => (env("QPAY_BASE_URL") || "https://merchant.qpay.mn").replace(/\/$/, "");

let cached: { token: string; expiresAt: number } | null = null;

const request = (path: string, init: RequestInit) => fetch(`${baseUrl()}${path}`, { ...init, signal: AbortSignal.timeout(15_000) });

/** Token-ийг хугацаа дуусахаас өмнө дахин ашиглана (QPay дуудалт бүрт шинээр авахгүй байхыг хүсдэг) */
async function accessToken(force = false) {
  const now = Math.floor(Date.now() / 1000);
  if (!force && cached && cached.expiresAt - 60 > now) return cached.token;
  const basic = Buffer.from(`${env("QPAY_USERNAME")}:${env("QPAY_PASSWORD")}`).toString("base64");
  const res = await request("/v2/auth/token", { method: "POST", headers: { Authorization: `Basic ${basic}` } });
  if (!res.ok) throw new Error(`QPay auth failed (${res.status})`);
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error("QPay auth: no access_token");
  cached = { token: j.access_token, expiresAt: j.expires_in && j.expires_in > 1e9 ? j.expires_in : now + 3000 };
  return j.access_token;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const token = await accessToken(attempt > 0);
    const res = await request(path, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 401 && attempt === 0) continue;
    if (!res.ok) throw new Error(`QPay ${path} failed (${res.status}) ${(await res.text().catch(() => "")).slice(0, 300)}`);
    return (await res.json()) as T;
  }
}

type InvoiceResponse = {
  invoice_id?: string;
  qr_text?: string;
  qr_image?: string;
  urls?: { name?: string; description?: string; logo?: string; link?: string }[];
};
type CheckResponse = { rows?: { payment_status?: string; payment_amount?: number | string }[] };

export const qpayProvider: PaymentProvider = {
  live: true,
  available: () => Boolean(env("QPAY_USERNAME") && env("QPAY_PASSWORD") && env("QPAY_INVOICE_CODE")),

  async createInvoice({ code, amountMnt, description, callbackUrl }): Promise<Invoice> {
    const j = await post<InvoiceResponse>("/v2/invoice", {
      invoice_code: env("QPAY_INVOICE_CODE"),
      sender_invoice_no: code,
      invoice_receiver_code: code,
      invoice_description: description.slice(0, 200),
      amount: amountMnt,
      callback_url: callbackUrl,
    });
    if (!j.invoice_id) throw new Error("QPay invoice: no invoice_id");
    return {
      invoiceId: j.invoice_id,
      qrText: j.qr_text,
      qrImage: j.qr_image,
      links: (j.urls ?? [])
        .filter((u): u is typeof u & { link: string } => Boolean(u.link))
        .map((u) => ({ name: u.name ?? u.description ?? "", description: u.description, logo: u.logo, link: u.link })),
    };
  },

  async isPaid(invoiceId, amountMnt) {
    const j = await post<CheckResponse>("/v2/payment/check", {
      object_type: "INVOICE",
      object_id: invoiceId,
      offset: { page_number: 1, page_limit: 100 },
    });
    const paid = (j.rows ?? []).filter((r) => r.payment_status === "PAID").reduce((s, r) => s + Number(r.payment_amount ?? 0), 0);
    return paid >= amountMnt;
  },

  async cancelInvoice(invoiceId) {
    const token = await accessToken();
    await request(`/v2/invoice/${encodeURIComponent(invoiceId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  },
};
