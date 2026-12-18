import { handler, ok } from "@/lib/http";
import { localeFrom } from "@/lib/i18n";
import { listPackages } from "@/lib/packages";

/** GET /api/packages - Нүүрний "Багцууд" */
export const GET = handler(async (req: Request) => {
  const en = localeFrom(req) === "en";
  return ok(
    (await listPackages()).map((p) => ({
      id: p.id,
      name: en ? p.nameEn : p.nameMn,
      description: en ? p.descriptionEn : p.descriptionMn,
      price: p.price,
      departmentSlug: p.departmentSlug,
      items: p.items.map((i) => (en ? i.en : i.mn)),
    })),
  );
});
