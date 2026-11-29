import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Эрүүл мэнд API",
  description: "AI анхан шатны зөвлөгөө, цаг захиалга, эм, цусан дахь сахарын backend",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, background: "#f6f8f9", color: "#101828" }}>
        {children}
      </body>
    </html>
  );
}
