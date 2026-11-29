import { eq } from "drizzle-orm";
import type { DB } from "./index";
import { departments, doctors, glucoseReadings, hospitals, medications, users } from "./schema";

const DEPARTMENTS = [
  { slug: "internal", nameMn: "Дотор", nameEn: "Internal medicine" },
  { slug: "cardiology", nameMn: "Зүрх судас", nameEn: "Cardiology" },
  { slug: "pediatrics", nameMn: "Хүүхэд", nameEn: "Pediatrics" },
  { slug: "dental", nameMn: "Шүд", nameEn: "Dental" },
  { slug: "neurology", nameMn: "Мэдрэл", nameEn: "Neurology" },
  { slug: "dermatology", nameMn: "Арьс", nameEn: "Dermatology" },
];

const DOCTORS: [string, string, number, number][] = [
  ["Др. Бат-Эрдэнэ", "internal", 12, 4.8],
  ["Др. Ганбат", "internal", 8, 4.6],
  ["Др. Сарантуяа", "cardiology", 15, 4.9],
  ["Др. Энхжин", "dental", 6, 4.7],
  ["Др. Тэмүүлэн", "pediatrics", 10, 4.8],
  ["Др. Нарантуяа", "neurology", 9, 4.5],
  ["Др. Оюун", "dermatology", 7, 4.4],
];

export const DEMO_PHONE = "+97688112233";
export const ADMIN_PHONE = "+97699119911";

/** Туршилтын өгөгдөл. Дахин ажиллуулахад давхардахгүй. */
export async function seed(db: DB) {
  const hospitalId = "seed-hospital";
  await db
    .insert(hospitals)
    .values({ id: hospitalId, name: "Улсын нэгдүгээр төв эмнэлэг", address: "СБД, 1-р хороо", phone: "7000-0000" })
    .onConflictDoNothing();

  for (const d of DEPARTMENTS) {
    await db.insert(departments).values({ id: `seed-dep-${d.slug}`, hospitalId, ...d }).onConflictDoNothing();
  }
  for (const [i, [name, dep, years, rating]] of DOCTORS.entries()) {
    await db
      .insert(doctors)
      .values({
        id: `seed-doctor-${i + 1}`,
        name,
        hospitalId,
        departmentId: `seed-dep-${dep}`,
        experienceYears: years,
        rating,
        room: `${100 + i * 3} тоот`,
      })
      .onConflictDoNothing();
  }

  await db.insert(users).values({ phone: ADMIN_PHONE, role: "ADMIN", name: "Н. Сарантуяа" }).onConflictDoNothing();
  await db
    .insert(users)
    .values({
      phone: DEMO_PHONE,
      name: "Бат Сараа",
      registerNo: "УБ95031212",
      sex: "female",
      bloodType: "O+",
      allergies: ["Пенициллин"],
      textSize: "LARGE",
      readAloud: true,
    })
    .onConflictDoNothing();

  const [demo] = await db.select().from(users).where(eq(users.phone, DEMO_PHONE));
  const existing = await db.select({ id: medications.id }).from(medications).where(eq(medications.userId, demo.id));
  if (!existing.length) {
    await db.insert(medications).values([
      { userId: demo.id, name: "Парацетамол", strength: "500 мг", form: "TABLET", times: ["08:00"], shape: "round", color: "white" },
      { userId: demo.id, name: "Витамин D", strength: "1000 IU", form: "CAPSULE", times: ["08:00"], shape: "capsule", color: "yellow" },
      { userId: demo.id, name: "Метформин", strength: "500 мг", form: "TABLET", times: ["21:00"], shape: "oval", color: "white" },
    ]);
    await db.insert(glucoseReadings).values(
      [5.4, 7.2, 8.9, 6.8].map((value, i) => ({
        userId: demo.id,
        value,
        source: (i % 2 ? "MANUAL" : "NFC") as "MANUAL" | "NFC",
        takenAt: new Date(Date.now() - (6 - i * 2) * 3600_000),
      })),
    );
  }
}
