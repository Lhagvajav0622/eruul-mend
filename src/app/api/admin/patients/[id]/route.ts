import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, handler, ok } from "@/lib/http";
import { glucoseLevel } from "@/lib/glucose";

const { users, appointments, assessments, medications, glucoseReadings, accessLogs } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/patients/:id - A9 Өвчтөний профайл: үзлэгүүд, AI үнэлгээ, эм, сахар */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const staff = await requireUser("ADMIN", "DOCTOR");
  const id = (await params).id;
  const db = getDb();
  const patient = await db.query.users.findFirst({
    where: eq(users.id, id),
    columns: {
      id: true,
      name: true,
      phone: true,
      registerNo: true,
      sex: true,
      birthDate: true,
      bloodType: true,
      allergies: true,
      createdAt: true,
    },
  });
  if (!patient) throw new HttpError(404, "NOT_FOUND");
  // Хэн, хэзээ өвчтөний мэдээллийг нээснийг бүртгэнэ
  await db.insert(accessLogs).values({ staffId: staff.userId, patientId: id, action: "VIEW_PROFILE" });

  const [visits, triage, meds, glucose] = await Promise.all([
    db.query.appointments.findMany({
      where: eq(appointments.patientId, id),
      with: {
        doctor: { columns: { id: true, name: true }, with: { department: { columns: { nameMn: true } } } },
        assessment: { columns: { urgency: true, specialty: true } },
        familyMember: { columns: { name: true, relation: true } },
      },
      orderBy: desc(appointments.startsAt),
      limit: 100,
    }),
    db.query.assessments.findMany({
      where: eq(assessments.userId, id),
      columns: { id: true, urgency: true, specialty: true, reasons: true, completedAt: true, createdAt: true },
      orderBy: desc(assessments.createdAt),
      limit: 50,
    }),
    db.query.medications.findMany({ where: eq(medications.userId, id), orderBy: desc(medications.createdAt) }),
    db.query.glucoseReadings.findMany({
      where: eq(glucoseReadings.userId, id),
      orderBy: desc(glucoseReadings.takenAt),
      limit: 20,
    }),
  ]);

  return ok({
    patient,
    visits,
    assessments: triage,
    medications: meds,
    glucose: glucose.map((g) => ({ ...g, level: glucoseLevel(g.value) })),
  });
});
