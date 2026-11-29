import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ok } from "@/lib/http";

export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return ok({ status: "ok", db: "up" });
  } catch {
    return ok({ status: "degraded", db: "down" }, 503);
  }
}
