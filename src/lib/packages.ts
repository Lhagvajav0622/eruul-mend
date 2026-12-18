import { asc, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/db";
import { HttpError } from "@/lib/http";
import type { PackageInput } from "@/lib/admin-schemas";

/** Эмнэлгийн багц үйлчилгээ (Нүүр -> "Багцууд"). Эмнэлгийн самбараас удирдана. */
const { packages } = schema;

export type PackageRow = typeof packages.$inferSelect;

export async function listPackages(all = false): Promise<PackageRow[]> {
  const q = getDb().select().from(packages);
  return all ? q.orderBy(asc(packages.createdAt)) : q.where(eq(packages.active, true)).orderBy(asc(packages.createdAt));
}

/** Захиалгад зөвхөн идэвхтэй багц сонгогдоно */
export async function findPackage(id: string | null | undefined): Promise<PackageRow | undefined> {
  if (!id) return undefined;
  const [p] = await getDb().select().from(packages).where(eq(packages.id, id));
  return p?.active ? p : undefined;
}

/** Самбарын оролтыг хүснэгтийн мөр болгоно */
export async function toRow(data: z.input<typeof PackageInput>) {
  const [dep] = await getDb().select().from(schema.departments).where(eq(schema.departments.slug, data.departmentSlug));
  if (!dep) throw new HttpError(400, "DEPARTMENT_NOT_FOUND", "Тасаг олдсонгүй");
  return {
    nameMn: data.name,
    nameEn: data.nameEn || data.name,
    descriptionMn: data.description ?? "",
    descriptionEn: data.descriptionEn || data.description || "",
    price: Number(data.price),
    departmentSlug: data.departmentSlug,
    items: (data.items ?? []).map((i) => ({ mn: i, en: i })),
    active: data.active ?? true,
  };
}

