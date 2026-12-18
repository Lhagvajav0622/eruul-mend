import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { handler, ok } from "@/lib/http";

/** GET /api/hospital - эмнэлгийн нэр, хаяг, утас (апп-ын "Холбоо барих") */
export const GET = handler(async () => {
  const [h] = await getDb().select().from(schema.hospitals).orderBy(asc(schema.hospitals.name)).limit(1);
  return ok(h ?? null);
});
