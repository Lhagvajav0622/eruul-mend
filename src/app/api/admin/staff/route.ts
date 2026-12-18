import { asc, inArray } from "drizzle-orm";
import { normalizePhone, requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { body, handler, ok } from "@/lib/http";
import { StaffInput } from "@/lib/admin-schemas";

const { users } = schema;

/** GET /api/admin/staff - A12 Ажилтан ба эрх (админ, эмч) */
export const GET = handler(async () => {
  await requireUser("ADMIN");
  return ok(
    await getDb()
      .select({ id: users.id, name: users.name, phone: users.phone, role: users.role, createdAt: users.createdAt })
      .from(users)
      .where(inArray(users.role, ["ADMIN", "DOCTOR"]))
      .orderBy(asc(users.role), asc(users.name)),
  );
});

/**
 * POST /api/admin/staff - ажилтан урих: утасны дугаараар эрх олгоно.
 * Тэр хүн ердийн OTP-оор самбарт нэвтэрнэ.
 */
export const POST = handler(async (req: Request) => {
  await requireUser("ADMIN");
  const data = await body(req, StaffInput);
  const phone = normalizePhone(data.phone);
  const [row] = await getDb()
    .insert(users)
    .values({ phone, name: data.name, role: data.role })
    .onConflictDoUpdate({ target: users.phone, set: { role: data.role, name: data.name } })
    .returning({ id: users.id, name: users.name, phone: users.phone, role: users.role });
  return ok(row, 201);
});
