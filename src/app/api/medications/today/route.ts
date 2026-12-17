import { requireUser } from "@/lib/auth";
import { handler, ok, todayUB } from "@/lib/http";
import { loadDay } from "@/lib/meds-db";

/** GET /api/medications/today?date=2026-11-30 — өдрийн хуваарь (Өглөө/Өдөр/Орой) */
export const GET = handler(async (req: Request) => {
  const s = await requireUser();
  const date = new URL(req.url).searchParams.get("date") ?? todayUB();
  return ok(await loadDay(s.userId, date));
});
