import { z } from "zod";
import { and, asc, desc, eq, gte, lt, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, isUniqueViolation, ok } from "@/lib/http";
import { HOLD_MINUTES, releaseExpiredHolds } from "@/lib/payments";
import { calendarToken } from "@/lib/calendar";
import { findPackage } from "@/lib/packages";

const { appointments, doctors, familyMembers } = schema;

/** GET /api/appointments?scope=upcoming|past — миний захиалгууд (ирэх цагт цуцалсныг харуулахгүй) */
export const GET = handler(async (req: Request) => {
  const s = await requireUser();
  const past = new URL(req.url).searchParams.get("scope") === "past";
  const now = new Date();
  const rows = await getDb().query.appointments.findMany({
    where: and(
      eq(appointments.patientId, s.userId),
      past ? lt(appointments.startsAt, now) : gte(appointments.startsAt, now),
      past ? undefined : ne(appointments.status, "CANCELLED"),
    ),
    with: {
      doctor: { with: { department: true, hospital: true } },
      familyMember: true,
    },
    orderBy: past ? desc(appointments.startsAt) : asc(appointments.startsAt),
  });
  return ok(rows.map((r) => ({ ...r, calendarToken: calendarToken(r.id) })));
});

const Create = z.object({
  doctorId: z.string(),
  startsAt: z.coerce.date(),
  reason: z.string().max(300).optional(),
  familyMemberId: z.string().optional(),
  assessmentId: z.string().optional(),
  packageId: z.string().optional(),
});

/** POST /api/appointments — цаг захиалах */
export const POST = handler(async (req: Request) => {
  const s = await requireUser();
  const data = await body(req, Create);
  const db = getDb();
  const [doctor] = await db
    .select()
    .from(doctors)
    .where(eq(doctors.id, data.doctorId));
  if (!doctor) throw new HttpError(404, "DOCTOR_NOT_FOUND");
  if (data.startsAt <= new Date())
    throw new HttpError(400, "PAST_TIME", "Өнгөрсөн цаг сонгох боломжгүй");

  if (data.familyMemberId) {
    const [fm] = await db
      .select()
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.id, data.familyMemberId),
          eq(familyMembers.ownerId, s.userId),
        ),
      );
    if (!fm) throw new HttpError(404, "FAMILY_MEMBER_NOT_FOUND");
  }

  await releaseExpiredHolds();
  const pkg = data.packageId ? await findPackage(data.packageId) : undefined;
  if (data.packageId && !pkg) throw new HttpError(404, "PACKAGE_NOT_FOUND");
  const price = pkg?.price ?? doctor.fee;
  const endsAt = new Date(
    data.startsAt.getTime() + doctor.slotMinutes * 60_000,
  );
  try {
    const [appt] = await db
      .insert(appointments)
      .values({
        ...data,
        reason: pkg ? [pkg.nameMn, data.reason].filter(Boolean).join(", ") : data.reason,
        price,
        endsAt,
        patientId: s.userId,
        // Төлбөртэй бол төлбөр орох хүртэл цагийг барина (PENDING), үнэгүй бол шууд баталгаажна
        status: price > 0 ? "PENDING" : "CONFIRMED",
        paidAmount: 0,
        holdUntil: price > 0 ? new Date(Date.now() + HOLD_MINUTES * 60_000) : null,
      })
      .returning();
    return ok({ ...appt, calendarToken: calendarToken(appt.id) }, 201);
  } catch (e) {
    if (isUniqueViolation(e))
      throw new HttpError(
        409,
        "SLOT_TAKEN",
        "Энэ цаг захиалагдсан байна. Өөр цаг сонгоно уу",
      );
    throw e;
  }
});
