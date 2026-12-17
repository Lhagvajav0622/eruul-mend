import type { PaymentProvider } from "./types";

/** Туршилтын горим: жинхэнэ мөнгө хөдлөхгүй. Апп-ын "Тест: төлөгдсөнд тооцох" товч test-pay-г дуудна. */
export const testProvider: PaymentProvider = {
  live: false,
  available: () => true,
  async createInvoice(o) {
    return { invoiceId: `test_${o.code}` };
  },
  async isPaid() {
    return false;
  },
};
