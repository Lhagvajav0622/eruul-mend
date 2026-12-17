import { handler, ok } from "@/lib/http";
import { localeFrom } from "@/lib/i18n";
import { PACKAGES } from "@/lib/packages";

/** GET /api/packages — Нүүрний "Багцууд" */
export const GET = handler(async (req: Request) => {
  const lang = localeFrom(req);
  return ok(
    PACKAGES.map((p) => ({
      id: p.id,
      name: p.name[lang],
      description: p.description[lang],
      price: p.price,
      departmentSlug: p.departmentSlug,
      items: p.items.map((i) => i[lang]),
    })),
  );
});
