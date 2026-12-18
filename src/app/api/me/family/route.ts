import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { body, handler, ok } from "@/lib/http";

const { familyMembers } = schema;

export const GET = handler(async () => {
  const s = await requireUser();
  return ok(
    await getDb().select().from(familyMembers).where(eq(familyMembers.ownerId, s.userId)).orderBy(asc(familyMembers.createdAt)),
  );
});

const Create = z.object({
  name: z.string().min(2),
  relation: z.string().min(2),
  registerNo: z.string().optional(),
  birthDate: z.coerce.date().optional(),
  note: z.string().optional(),
});

/** POST /api/me/family - гэр бүлийн гишүүн нэмэх (тэдний өмнөөс цаг авна) */
export const POST = handler(async (req: Request) => {
  const s = await requireUser();
  const data = await body(req, Create);
  const [row] = await getDb().insert(familyMembers).values({ ...data, ownerId: s.userId }).returning();
  return ok(row, 201);
});
