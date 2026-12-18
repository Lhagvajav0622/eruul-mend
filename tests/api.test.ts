/**
 * API-г жинхэнэ Postgres (PGlite, санах ойд) дээр шалгана.
 * Neon холболт шаардлагагүй.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/db/schema";
import { setDb, type DB } from "@/db";
import { seed, DEMO_PHONE, ADMIN_PHONE } from "@/db/seed";

// next/headers-ийг энгийн хувилбараар солих
const jar = new Map<string, string>();
let authHeader: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
  headers: async () => new Headers(authHeader ? { authorization: authHeader } : {}),
}));

process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
process.env.OTP_DEV_MODE = "true";

const otpReq = await import("@/app/api/auth/otp/request/route");
const otpVerify = await import("@/app/api/auth/otp/verify/route");
const me = await import("@/app/api/me/route");
const deps = await import("@/app/api/departments/route");
const docs = await import("@/app/api/doctors/route");
const slots = await import("@/app/api/doctors/[id]/slots/route");
const appts = await import("@/app/api/appointments/route");
const appt = await import("@/app/api/appointments/[id]/route");
const triage = await import("@/app/api/triage/route");
const answer = await import("@/app/api/triage/[id]/answer/route");
const meds = await import("@/app/api/medications/route");
const today = await import("@/app/api/medications/today/route");
const logs = await import("@/app/api/medications/[id]/logs/route");
const glucose = await import("@/app/api/glucose/route");
const adminAppts = await import("@/app/api/admin/appointments/route");
const adminStats = await import("@/app/api/admin/stats/route");
const i18n = await import("@/app/api/i18n/route");
const adminPatients = await import("@/app/api/admin/patients/route");
const adminPatient = await import("@/app/api/admin/patients/[id]/route");
const adminReports = await import("@/app/api/admin/reports/route");
const history = await import("@/app/api/me/history/route");
const notifications = await import("@/app/api/notifications/route");
const chat = await import("@/app/api/triage/[id]/chat/route");
const payment = await import("@/app/api/appointments/[id]/payment/route");
const testPay = await import("@/app/api/appointments/[id]/payment/test-pay/route");
const ics = await import("@/app/api/appointments/[id]/ics/route");
const packages = await import("@/app/api/packages/route");
const claim = await import("@/app/api/triage/[id]/claim/route");
const adminDoctors = await import("@/app/api/admin/doctors/route");
const adminDoctor = await import("@/app/api/admin/doctors/[id]/route");
const adminSchedule = await import("@/app/api/admin/schedule/route");
const blocks = await import("@/app/api/admin/schedule-blocks/route");
const block = await import("@/app/api/admin/schedule-blocks/[id]/route");
const adminAppt = await import("@/app/api/admin/appointments/[id]/route");
const staff = await import("@/app/api/admin/staff/route");
const adminPackages = await import("@/app/api/admin/packages/route");
const adminPackage = await import("@/app/api/admin/packages/[id]/route");
const family = await import("@/app/api/me/family/route");
const familyOne = await import("@/app/api/me/family/[id]/route");
const reports2 = await import("@/app/api/admin/reports/route");

const url = (p: string) => `http://localhost${p}`;
const get = (p: string) => new Request(url(p));
const send = (p: string, method: string, data?: unknown) =>
  new Request(url(p), { method, headers: { "content-type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (r: Response) => ({ status: r.status, data: await r.json() });

// OTP-г утас бүрт минутад 1 удаа л авна, тиймээс token-ийг хадгална
const tokens = new Map<string, string>();
async function login(phone: string) {
  jar.clear();
  authHeader = null;
  const cached = tokens.get(phone);
  if (cached) return void jar.set("session", cached);
  const { data } = await json(await otpReq.POST(send("/api/auth/otp/request", "POST", { phone })));
  const res = await json(await otpVerify.POST(send("/api/auth/otp/verify", "POST", { phone, code: data.devCode })));
  tokens.set(phone, res.data.token);
  return res.data;
}

// Ирэх ажлын өдрийг UB цагаар олох
function nextWeekday() {
  const d = new Date(Date.now() + 8 * 3600_000 + 86_400_000);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

beforeAll(async () => {
  const client = new PGlite();
  const dir = path.resolve(__dirname, "../drizzle");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.exec(stmt);
    }
  }
  const db = drizzle(client, { schema }) as unknown as DB;
  setDb(db);
  await seed(db);
}, 60_000);

beforeEach(() => {
  jar.clear();
  authHeader = null;
});

describe("auth", () => {
  it("буруу дугаар 400", async () => {
    const r = await json(await otpReq.POST(send("/api/auth/otp/request", "POST", { phone: "12345678" })));
    expect(r.status).toBe(400);
    expect(r.data.error).toBe("INVALID_PHONE");
  });

  it("OTP-оор нэвтэрч, буруу код 2 оролдлого үлдэнэ", async () => {
    const phone = "95001122";
    const { data } = await json(await otpReq.POST(send("/api/auth/otp/request", "POST", { phone })));
    expect(data.devCode).toMatch(/^\d{6}$/);
    const wrong = data.devCode === "000000" ? "111111" : "000000";
    const bad = await json(await otpVerify.POST(send("/api/auth/otp/verify", "POST", { phone, code: wrong })));
    expect(bad.status).toBe(400);
    expect(bad.data.message).toContain("2 оролдлого");
    const good = await json(await otpVerify.POST(send("/api/auth/otp/verify", "POST", { phone, code: data.devCode })));
    expect(good.status).toBe(200);
    expect(good.data.isNew).toBe(true);
    expect(jar.get("session")).toBeTruthy();
  });

  it("нэвтрээгүй бол /api/me 401", async () => {
    expect((await me.GET()).status).toBe(401);
  });
});

describe("профайл", () => {
  it("регистр, хэл, хүртээмж шинэчлэх", async () => {
    await login("95003344");
    const r = await json(
      await me.PATCH(send("/api/me", "PATCH", { name: "Тест", registerNo: "аа01020304", locale: "en", textSize: "XLARGE", onboardingSeen: true })),
    );
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ registerNo: "АА01020304", locale: "en", textSize: "XLARGE" });
    expect(r.data.onboardingSeenAt).toBeTruthy();
    const bad = await json(await me.PATCH(send("/api/me", "PATCH", { registerNo: "AB12" })));
    expect(bad.status).toBe(400);
  });
});

describe("цаг захиалга", () => {
  it("тасаг англиар, эмч, сул цаг, захиалах, давхар захиалга 409, цуцлах", async () => {
    const d = await json(await deps.GET(get("/api/departments?lang=en")));
    expect(d.data.find((x: { slug: string }) => x.slug === "internal").name).toBe("Internal medicine");

    const list = await json(await docs.GET(get("/api/doctors?department=internal")));
    expect(list.data.length).toBe(2);
    const doctorId = list.data[0].id;

    const day = nextWeekday();
    const s = await json(await slots.GET(get(`/api/doctors/${doctorId}/slots?date=${day}`), ctx(doctorId)));
    expect(s.data.slots.length).toBe(24); // 09:00–17:00, 20 мин

    await login(DEMO_PHONE);
    const startsAt = s.data.slots[0].startsAt;
    const created = await json(await appts.POST(send("/api/appointments", "POST", { doctorId, startsAt, reason: "Толгой өвдөнө" })));
    expect(created.status).toBe(201);
    expect(created.data.status).toBe("PENDING"); // төлбөр орох хүртэл цаг барина

    const dup = await json(await appts.POST(send("/api/appointments", "POST", { doctorId, startsAt })));
    expect(dup.status).toBe(409);

    const after = await json(await slots.GET(get(`/api/doctors/${doctorId}/slots?date=${day}`), ctx(doctorId)));
    expect(after.data.slots.length).toBe(23);

    const mine = await json(await appts.GET(get("/api/appointments")));
    expect(mine.data[0].doctor.department.slug).toBe("internal");

    const cancelled = await json(await appt.DELETE(get(""), ctx(created.data.id)));
    expect(cancelled.data.status).toBe("CANCELLED");
    const again = await json(await appts.POST(send("/api/appointments", "POST", { doctorId, startsAt })));
    expect(again.status).toBe(201); // цуцалсан цагийг дахин авч болно

    // Төлбөр: нэхэмжлэл -> төлөгдөөгүй -> (тест) төлөх -> баталгаажсан
    const inv = await json(await payment.POST(send("", "POST"), ctx(again.data.id)));
    expect(inv.data.status).toBe("UNPAID");
    expect(inv.data.amount).toBe(15000);
    expect(inv.data.test).toBe(true);
    expect((await json(await payment.GET(get(""), ctx(again.data.id)))).data.status).toBe("UNPAID");
    await testPay.POST(send("", "POST"), ctx(again.data.id));
    expect((await json(await payment.GET(get(""), ctx(again.data.id)))).data.status).toBe("PAID");
    const confirmed = await json(await appt.GET(get(""), ctx(again.data.id)));
    expect(confirmed.data.status).toBe("CONFIRMED");

    // Хуанли: зөв token-оор .ics, буруугаар 404
    const cal = await ics.GET(get(`/x?t=${confirmed.data.calendarToken}`), ctx(again.data.id));
    expect(cal.status).toBe(200);
    expect(await cal.text()).toContain("BEGIN:VEVENT");
    expect((await ics.GET(get("/x?t=bad"), ctx(again.data.id))).status).toBe(404);

    // Багц: үнэ нь багцынх
    const pk = await json(await packages.GET(get("/api/packages")));
    expect(pk.data[0].price).toBe(100000);
    const withPkg = await json(
      await appts.POST(send("/api/appointments", "POST", { doctorId, startsAt: s.data.slots[5].startsAt, packageId: pk.data[0].id })),
    );
    expect(withPkg.data.price).toBe(100000);
    const pkInv = await json(await payment.POST(send("", "POST"), ctx(withPkg.data.id)));
    expect(pkInv.data.amount).toBe(100000);
  });
});

describe("AI үнэлгээ", () => {
  it("нэвтрэлгүй, улаан тэмдэгтэй бол 2 асуултын дараа 103", async () => {
    const start = await json(await triage.POST());
    expect(start.data.progress).toMatchObject({ current: 1, total: 7 });
    const { id, guestToken } = start.data;
    const a1 = await json(await answer.POST(send("", "POST", { questionId: "symptom", value: "цээж өвдөж байна", guestToken }), ctx(id)));
    expect(a1.data.progress.current).toBe(2);
    const a2 = await json(await answer.POST(send("", "POST", { questionId: "red_flags", value: ["chest_pain"], guestToken }), ctx(id)));
    expect(a2.data.result.urgency).toBe("EMERGENCY");

    const other = await json(await answer.POST(send("", "POST", { questionId: "pain", value: 3, guestToken: "x" }), ctx(id)));
    expect(other.status).toBe(403);
  });
});

describe("эм, сахар", () => {
  it("өнөөдрийн хуваарь, уусан тэмдэглэх, сахар", async () => {
    await login(DEMO_PHONE);
    const created = await json(
      await meds.POST(send("/api/medications", "POST", { name: "Амоксициллин", form: "CAPSULE", strength: "250 мг", times: ["08:00", "13:00"] })),
    );
    expect(created.status).toBe(201);

    const t = await json(await today.GET(get("/api/medications/today")));
    expect(t.data.summary.total).toBe(5);
    expect(t.data.groups.map((g: { period: string }) => g.period)).toEqual(["morning", "afternoon", "evening"]);

    const dose = t.data.groups[0].doses.find((x: { name: string }) => x.name === "Амоксициллин");
    const l = await json(await logs.POST(send("", "POST", { scheduledAt: dose.scheduledAt, status: "TAKEN" }), ctx(dose.medicationId)));
    expect(l.status).toBe(201);
    const t2 = await json(await today.GET(get("/api/medications/today")));
    expect(t2.data.summary.taken).toBe(1);

    const g = await json(await glucose.POST(send("/api/glucose", "POST", { value: 11.2, source: "NFC", context: "after_meal" })));
    expect(g.data.level).toBe("HIGH");
    const gl = await json(await glucose.GET(get("/api/glucose?hours=8")));
    expect(gl.data.latest.value).toBe(11.2);
  });
});

describe("админ", () => {
  it("өвчтөн админ руу хандвал 403, админ бол KPI", async () => {
    await login(DEMO_PHONE);
    expect((await adminStats.GET(get("/api/admin/stats"))).status).toBe(403);
    await login(ADMIN_PHONE);
    const s = await json(await adminStats.GET(get("/api/admin/stats")));
    expect(s.status).toBe(200);
    expect(s.data.activeDoctors).toBe(7);
    const a = await json(await adminAppts.GET(get("/api/admin/appointments?status=CONFIRMED")));
    expect(a.status).toBe(200);
    expect(a.data.length).toBeGreaterThan(0);
  });

  it("өвчтөнүүд, профайл, тайлан", async () => {
    await login(ADMIN_PHONE);
    const list = await json(await adminPatients.GET(get("/api/admin/patients")));
    expect(list.status).toBe(200);
    expect(list.data.length).toBeGreaterThan(0);
    expect(list.data[0]).toHaveProperty("lastVisit");
    expect((await json(await adminPatients.GET(get("/api/admin/patients?q=zzzz")))).data).toEqual([]);
    const one = await json(await adminPatient.GET(get("/"), ctx(list.data[0].id)));
    expect(one.status).toBe(200);
    expect(one.data.visits.length).toBeGreaterThan(0);
    expect((await adminPatient.GET(get("/"), ctx("nope"))).status).toBe(404);
    const r = await json(await adminReports.GET(get("/api/admin/reports?days=30")));
    expect(r.status).toBe(200);
    expect(r.data).toHaveProperty("byDepartment");
  });
});

describe("эмнэлгийн удирдлага", () => {
  it("эмч нэмэх, нуух, хуваарь, цаг хаах, ресепшнээр цаг авах, шилжүүлэх, ажилтан", async () => {
    await login(ADMIN_PHONE);
    const list = await json(await adminDoctors.GET());
    expect(list.data.departments.length).toBeGreaterThan(0);
    const created = await json(
      await adminDoctors.POST(
        send("", "POST", { name: "Др. Тест", departmentSlug: "internal", room: "201", fee: 20000, slotMinutes: 30, workDays: [1, 2, 3, 4, 5, 6, 7], workStart: "09:00", workEnd: "12:00", visibleInApp: true }),
      ),
    );
    expect(created.status).toBe(201);
    const id = created.data.id;
    const hidden = await json(await adminDoctor.PATCH(send("", "PATCH", { visibleInApp: false }), ctx(id)));
    expect(hidden.data.visibleInApp).toBe(false);

    const day = nextWeekday();
    const week = await json(await adminSchedule.GET(get(`/x?doctorId=${id}&from=${day}`)));
    expect(week.data.days.length).toBe(7);
    const d = week.data.days.find((x: { date: string }) => x.date === day);
    expect(d.slots.length).toBe(6); // 09-12, 30 мин

    const b = await json(await blocks.POST(send("", "POST", { doctorId: id, date: day, from: "09:00", to: "10:00", reason: "Сургалт" })));
    expect(b.status).toBe(201);
    const week2 = await json(await adminSchedule.GET(get(`/x?doctorId=${id}&from=${day}`)));
    const d2 = week2.data.days.find((x: { date: string }) => x.date === day);
    expect(d2.slots.filter((x: { state: string }) => x.state === "blocked").length).toBe(2);
    expect((await block.DELETE(get(""), ctx(b.data.id))).status).toBe(200);

    const walk = await json(await adminAppts.POST(send("", "POST", { phone: "95001122", name: "Шинэ Өвчтөн", doctorId: id, date: day, time: "10:00" })));
    expect(walk.status).toBe(201);
    expect(walk.data.status).toBe("CONFIRMED");
    const dup = await json(await adminAppts.POST(send("", "POST", { phone: "95001123", doctorId: id, date: day, time: "10:00" })));
    expect(dup.status).toBe(409);
    const moved = await json(await adminAppt.PATCH(send("", "PATCH", { startsAt: `${day}T11:00:00+08:00` }), ctx(walk.data.id)));
    expect(moved.status).toBe(200);
    expect(new Date(moved.data.endsAt).getTime() - new Date(moved.data.startsAt).getTime()).toBe(30 * 60_000);

    const st = await json(await staff.POST(send("", "POST", { phone: "88990011", name: "Ресепшн", role: "ADMIN" })));
    expect(st.status).toBe(201);
    const all = await json(await staff.GET());
    expect(all.data.some((x: { phone: string }) => x.phone === "+97688990011")).toBe(true);
  });
});

describe("багц, гэр бүл, эрх", () => {
  it("самбараас багц нэмэх, засах, нуух, устгах", async () => {
    await login(ADMIN_PHONE);
    const made = await json(
      await adminPackages.POST(send("", "POST", { name: "Зүрхний багц", description: "ЭКГ, эхо", price: 80000, departmentSlug: "internal", items: ["ЭКГ", "Эхо"] })),
    );
    expect(made.status).toBe(201);
    expect((await json(await packages.GET(get("/api/packages")))).data.some((p: { id: string }) => p.id === made.data.id)).toBe(true);
    const edited = await json(
      await adminPackage.PATCH(send("", "PATCH", { name: "Зүрхний багц", price: 90000, departmentSlug: "internal", items: ["ЭКГ"], active: false }), ctx(made.data.id)),
    );
    expect(edited.data.price).toBe(90000);
    // Идэвхгүй багц апп-д харагдахгүй
    expect((await json(await packages.GET(get("/api/packages")))).data.some((p: { id: string }) => p.id === made.data.id)).toBe(false);
    expect((await adminPackage.DELETE(get(""), ctx(made.data.id))).status).toBe(200);
    const bad = await json(await adminPackages.POST(send("", "POST", { name: "Буруу", price: 1, departmentSlug: "байхгүй" })));
    expect(bad.status).toBe(400);
  });

  it("гэр бүлийн гишүүн засах, устгах", async () => {
    await login(DEMO_PHONE);
    const m = await json(await family.POST(send("", "POST", { name: "Тэмүүлэн", relation: "Хүү" })));
    const e = await json(await familyOne.PATCH(send("", "PATCH", { name: "Тэмүүжин" }), ctx(m.data.id)));
    expect(e.data.name).toBe("Тэмүүжин");
    expect((await familyOne.DELETE(get(""), ctx(m.data.id))).status).toBe(200);
    expect((await familyOne.DELETE(get(""), ctx(m.data.id))).status).toBe(404);
  });

  it("эмч эрхтэй хэрэглэгч тайлан, ажилтан, эмч нэмэхэд хандахгүй", async () => {
    await login(ADMIN_PHONE);
    await staff.POST(send("", "POST", { phone: "88990022", name: "Эмч", role: "DOCTOR" }));
    await login("88990022");
    expect((await reports2.GET(get("/x?days=7"))).status).toBe(403);
    expect((await staff.GET()).status).toBe(403);
    expect((await adminDoctors.POST(send("", "POST", {}))).status).toBe(403);
    expect((await adminPackages.POST(send("", "POST", {}))).status).toBe(403);
    expect((await adminDoctors.GET()).status).toBe(200);
  });
});

describe("AI чат", () => {
  it("AI байхгүй үед эхний мессежийг шинж тэмдэг гэж аваад асуулт руу шилжинэ", async () => {
    jar.clear();
    authHeader = null;
    const start = await json(await triage.POST());
    const r = await json(
      await chat.POST(send(`/api/triage/${start.data.id}/chat`, "POST", { messages: [{ role: "user", content: "Толгой өвдөж байна" }], guestToken: start.data.guestToken }), ctx(start.data.id)),
    );
    expect(r.status).toBe(200);
    expect(r.data.mode).toBe("fallback");
    expect(r.data.question.id).toBe("red_flags");

    // Зочин нэвтэрсний дараа үнэлгээгээ өөртөө холбоно
    await login(DEMO_PHONE);
    const c = await json(await claim.POST(send("", "POST", { guestToken: start.data.guestToken }), ctx(start.data.id)));
    expect(c.status).toBe(200);
    const again = await json(await claim.POST(send("", "POST", { guestToken: start.data.guestToken }), ctx(start.data.id)));
    expect(again.status).toBe(404);
  });
});

describe("өвчтөний түүх, мэдэгдэл", () => {
  it("нэвтэрсэн хэрэглэгчийн түүх, мэдэгдэл", async () => {
    await login(DEMO_PHONE);
    const h = await json(await history.GET());
    expect(h.status).toBe(200);
    expect(Array.isArray(h.data.visits)).toBe(true);
    const n = await json(await notifications.GET());
    expect(n.status).toBe(200);
    expect(Array.isArray(n.data)).toBe(true);
  });
});

describe("rate limit", () => {
  it("1 минутад 2 дахь код 429", async () => {
    const r = await json(await otpReq.POST(send("/api/auth/otp/request", "POST", { phone: DEMO_PHONE })));
    expect(r.status).toBe(429);
  });

  it("Bearer token-оор нэвтэрнэ", async () => {
    authHeader = `Bearer ${tokens.get(DEMO_PHONE)}`;
    const r = await json(await me.GET());
    expect(r.data.name).toBe("Бат Сараа");
  });
});

describe("i18n", () => {
  it("англи текст", async () => {
    const r = await json(await i18n.GET(get("/api/i18n?lang=en")));
    expect(r.data.check_symptoms).toBe("Check symptoms");
  });
});
