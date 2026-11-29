import { NextResponse } from "next/server";
import { ZodError, type ZodSchema } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export const ok = <T>(data: T, status = 200) => NextResponse.json(data, { status });

/** Postgres unique constraint зөрчсөн эсэх (23505) */
export const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

export function fail(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json({ error: "VALIDATION", issues: err.flatten() }, { status: 400 });
  }
  console.error(err);
  return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
}

export async function body<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON");
  }
  return schema.parse(json);
}

/** Route handler-ийг алдаа барьдаг wrapper-аар ороох */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      return fail(err);
    }
  };
}

/** Улаанбаатарын өнөөдрийн огноо YYYY-MM-DD */
export const todayUB = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
