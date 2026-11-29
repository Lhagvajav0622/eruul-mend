import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { body, handler, ok } from "@/lib/http";
import { MedInput } from "@/lib/schemas";

const { medications } = schema;

/** GET /api/medications?active=true — миний эмүүд */
export const GET = handler(async (req: Request) => {
  const s = await requireUser();
  const active = new URL(req.url).searchParams.get("active") === "true";
  return ok(
    await getDb()
      .select()
      .from(medications)
      .where(
        and(
          eq(medications.userId, s.userId),
          active ? or(isNull(medications.endDate), gte(medications.endDate, new Date())) : undefined,
        ),
      )
      .orderBy(desc(medications.createdAt)),
  );
});

/** POST /api/medications — эм нэмэх (4 алхамт урсгалын эцэст) */
export const POST = handler(async (req: Request) => {
  const s = await requireUser();
  const data = await body(req, MedInput);
  const [row] = await getDb().insert(medications).values({ ...data, userId: s.userId }).returning();
  return ok(row, 201);
});
