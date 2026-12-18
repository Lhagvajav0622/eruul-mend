import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { HttpError, body, handler, ok } from "@/lib/http";
import { MedInput } from "@/lib/schemas";

const { medications, users } = schema;
type Ctx = { params: Promise<{ id: string }> };

/** POST /api/admin/patients/:id/medications - эмч жор бичнэ, өвчтөний апп-д эмийн сануулга болно (A10) */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  await requireUser("ADMIN", "DOCTOR");
  const userId = (await params).id;
  const data = await body(req, MedInput);
  const patient = await getDb().query.users.findFirst({ where: eq(users.id, userId), columns: { id: true } });
  if (!patient) throw new HttpError(404, "NOT_FOUND");
  const [row] = await getDb().insert(medications).values({ ...data, userId }).returning();
  return ok(row, 201);
});
