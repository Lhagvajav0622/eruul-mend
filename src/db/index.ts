import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let instance: DB | null = null;

/** Neon (serverless HTTP) холболт. Тестэд setDb()-ээр PGlite солино. */
export function getDb(): DB {
  if (!instance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL тохируулаагүй байна");
    instance = drizzle(neon(url), { schema }) as unknown as DB;
  }
  return instance;
}

export function setDb(db: DB) {
  instance = db;
}

export { schema };
