import { and, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { MedInput } from "@/lib/schemas";

const { medications } = schema;
type Ctx = { params: Promise<{ id: string }> };

async function own(id: string, userId: string) {
  const [m] = await getDb().select().from(medications).where(and(eq(medications.id, id), eq(medications.userId, userId)));
  if (!m) throw new HttpError(404, "NOT_FOUND");
  return m;
}

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const m = await own((await params).id, s.userId);
  const data = await body(req, MedInput.partial());
  const [row] = await getDb().update(medications).set(data).where(eq(medications.id, m.id)).returning();
  return ok(row);
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const s = await requireUser();
  const m = await own((await params).id, s.userId);
  await getDb().delete(medications).where(eq(medications.id, m.id));
  return ok({ ok: true });
});
