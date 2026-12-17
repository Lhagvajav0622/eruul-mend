export type BankLink = { name: string; description?: string; logo?: string; link: string };

export type Invoice = {
  invoiceId: string;
  /** QR зураг (base64 PNG) ба QR-ийн текст */
  qrImage?: string;
  qrText?: string;
  /** Банкны апп-ын холбоосууд (khanbank://... гэх мэт) */
  links?: BankLink[];
};

/**
 * Төлбөрийн үйлчилгээ. Жинхэнэ QPay ба туршилтын (test) хувилбар энэ интерфэйсийг хэрэгжүүлнэ.
 * Төлөгдсөн эсэхийг үргэлж үйлчилгээнээс асууж шалгана, хэрэглэгчийн хэлснээр итгэхгүй.
 */
export interface PaymentProvider {
  readonly live: boolean;
  available(): boolean;
  createInvoice(o: { code: string; amountMnt: number; description: string; callbackUrl: string }): Promise<Invoice>;
  isPaid(invoiceId: string, amountMnt: number): Promise<boolean>;
  cancelInvoice?(invoiceId: string): Promise<void>;
}
