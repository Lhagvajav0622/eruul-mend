import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// .env файлаас DATABASE_URL уншина (Node 20.12+)
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || "" },
});
