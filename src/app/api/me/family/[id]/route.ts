import { and, eq, gt, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { FamilyInput } from "@/lib/admin-schemas";

const { familyMembers, appointments } = schema;
type Ctx = { params: Promise<{ id: string }> };

async function own(id: string, userId: string) {
  const [m] = await getDb().select().from(familyMembers).where(and(eq(familyMembers.id, id), eq(familyMembers.ownerId, userId)));
  if (!m) throw new HttpError(404, "NOT_FOUND");
  return m;
}

/** PATCH /api/me/family/:id — гэр бүлийн гишүүн засах */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const m = await own((await params).id, s.userId);
  const data = await body(req, FamilyInput.partial());
  const [row] = await getDb().update(familyMembers).set(data).where(eq(familyMembers.id, m.id)).returning();
  return ok(row);
});

/** DELETE /api/me/family/:id — устгах. Удахгүй болох захиалгатай бол эхлээд цуцлах ёстой */
export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const m = await own((await params).id, s.userId);
  const db = getDb();
  const upcoming = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.familyMemberId, m.id), gt(appointments.startsAt, new Date()), ne(appointments.status, "CANCELLED")));
  if (upcoming.length) throw new HttpError(409, "HAS_APPOINTMENTS", "Энэ хүний нэр дээр удахгүй болох захиалга байна. Эхлээд цуцална уу");
  // Өнгөрсөн захиалгын түүх эзэн дээрээ үлдэнэ
  await db.update(appointments).set({ familyMemberId: null }).where(eq(appointments.familyMemberId, m.id));
  await db.delete(familyMembers).where(eq(familyMembers.id, m.id));
  return ok({ ok: true });
});
