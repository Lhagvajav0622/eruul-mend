const groups: { title: string; routes: [string, string, string][] }[] = [
  {
    title: "Нэвтрэх",
    routes: [
      ["POST", "/api/auth/otp/request", "Утсанд 6 оронтой код илгээх"],
      ["POST", "/api/auth/otp/verify", "Код шалгаж нэвтрэх"],
      ["POST", "/api/auth/logout", "Гарах"],
    ],
  },
  {
    title: "Профайл",
    routes: [
      ["GET", "/api/me", "Профайл, хүртээмжийн тохиргоо"],
      ["PATCH", "/api/me", "Профайл, хэл (mn/en), үсгийн хэмжээ, өндөр ялгарал…"],
      ["GET/POST", "/api/me/family", "Гэр бүлийн гишүүд"],
    ],
  },
  {
    title: "AI үнэлгээ",
    routes: [
      ["POST", "/api/triage", "Үнэлгээ эхлүүлэх (нэвтрэлгүй ч болно)"],
      ["POST", "/api/triage/:id/answer", "Хариулт → дараагийн асуулт эсвэл дүн (Асуулт 3/7)"],
      ["GET", "/api/triage", "Өмнөх үнэлгээнүүд"],
    ],
  },
  {
    title: "Цаг захиалга",
    routes: [
      ["GET", "/api/departments", "Тасгууд"],
      ["GET", "/api/doctors?department=&q=", "Эмч хайх"],
      ["GET", "/api/doctors/:id/slots?date=", "Сул цаг"],
      ["GET/POST", "/api/appointments", "Миний захиалгууд / цаг авах"],
      ["GET/DELETE", "/api/appointments/:id", "Дэлгэрэнгүй / цуцлах"],
    ],
  },
  {
    title: "Эм, сахар",
    routes: [
      ["GET/POST", "/api/medications", "Миний эмүүд / эм нэмэх"],
      ["GET", "/api/medications/today", "Өдрийн хуваарь (Өглөө/Өдөр/Орой)"],
      ["POST", "/api/medications/:id/logs", "Уусан / Алгассан"],
      ["GET/POST", "/api/glucose", "Цусан дахь сахар (NFC / гараар)"],
    ],
  },
  {
    title: "Эмнэлгийн самбар",
    routes: [
      ["GET", "/api/admin/stats", "Өдрийн KPI"],
      ["GET", "/api/admin/appointments", "Захиалгууд (шүүлтүүртэй)"],
      ["PATCH", "/api/admin/appointments/:id", "Төлөв, эмчийн тэмдэглэл"],
    ],
  },
  { title: "Бусад", routes: [["GET", "/api/i18n?lang=en", "Апп-ын текст (mn/en)"], ["GET", "/api/health", "Сервер, DB шалгах"]] },
];

export default function Home() {
  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "48px 16px" }}>
      <h1 style={{ margin: 0 }}>Эрүүл мэнд · API</h1>
      <p style={{ color: "#475467" }}>Next.js + PostgreSQL. Дэлгэрэнгүйг README-ээс харна уу.</p>
      {groups.map((g) => (
        <section key={g.title} style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 18 }}>{g.title}</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", background: "#fff", borderRadius: 12 }}>
            <tbody>
              {g.routes.map(([m, path, desc]) => (
                <tr key={m + path} style={{ borderTop: "1px solid #e4e7ec" }}>
                  <td style={{ padding: "10px 12px", width: 110, fontWeight: 600, color: "#0e6e85" }}>{m}</td>
                  <td style={{ padding: "10px 12px" }}>
                    <code>{path}</code>
                  </td>
                  <td style={{ padding: "10px 12px", color: "#475467" }}>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}
