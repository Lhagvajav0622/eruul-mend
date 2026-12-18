import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { verifyCalendarToken, icsEvent } from "@/lib/calendar";

const { appointments } = schema;
type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/appointments/:id/ics?t=... - "Хуанлид нэмэх".
 * Safari/Chrome-оор нээхэд утасны хуанли руу нэмэх цонх гарна. t нь захиалгын хариунд ирдэг calendarToken.
 */
export async function GET(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!verifyCalendarToken(id, t)) return new Response("Not found", { status: 404 });
  const a = await getDb().query.appointments.findFirst({
    where: eq(appointments.id, id),
    with: { doctor: { with: { department: true, hospital: true } } },
  });
  if (!a || a.status === "CANCELLED") return new Response("Not found", { status: 404 });
  const where = [a.doctor.hospital.name, a.doctor.room, a.doctor.hospital.address].filter(Boolean).join(", ");
  const body = icsEvent({
    id: a.id,
    title: `Эмчийн үзлэг: ${a.doctor.name} (${a.doctor.department.nameMn})`,
    start: a.startsAt,
    end: a.endsAt,
    location: where,
    description: `Эрүүл мэнд апп-аар захиалсан цаг.${a.reason ? ` Шалтгаан: ${a.reason}.` : ""} Иргэний үнэмлэх, даатгалын дэвтрээ авчраарай.`,
  });
  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `inline; filename="eruul-mend-${id.slice(0, 8)}.ics"`,
      "cache-control": "no-store",
    },
  });
}
