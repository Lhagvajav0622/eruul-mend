import { ubDate, ubWeekday } from "./slots";

type Med = {
  id: string;
  name: string;
  strength: string | null;
  form: string;
  times: string[];
  days: number[];
  asNeeded: boolean;
  startDate: Date;
  endDate: Date | null;
  shape: string | null;
  color: string | null;
};
type Log = { medicationId: string; scheduledAt: Date; status: "TAKEN" | "SKIPPED"; loggedAt: Date };

export type Period = "morning" | "afternoon" | "evening";

/** 05–11 өглөө, 11–17 өдөр, бусад нь орой */
export function periodOf(time: string): Period {
  const h = Number(time.slice(0, 2));
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 17) return "afternoon";
  return "evening";
}

/** Apple Health маягаар тухайн өдрийн эмийн хуваарийг цагаар бүлэглэнэ */
export function daySchedule(meds: Med[], logs: Log[], day: string) {
  const dayStart = ubDate(day, "00:00");
  const dayEnd = ubDate(day, "23:59");
  const weekday = ubWeekday(day);

  const doses = meds
    .filter((m) => !m.asNeeded)
    .filter((m) => m.startDate <= dayEnd && (!m.endDate || m.endDate >= dayStart))
    .filter((m) => m.days.length === 0 || m.days.includes(weekday))
    .flatMap((m) =>
      m.times.map((time) => {
        const scheduledAt = ubDate(day, time);
        const log = logs.find((l) => l.medicationId === m.id && l.scheduledAt.getTime() === scheduledAt.getTime());
        return {
          medicationId: m.id,
          name: m.name,
          strength: m.strength,
          form: m.form,
          shape: m.shape,
          color: m.color,
          time,
          scheduledAt: scheduledAt.toISOString(),
          period: periodOf(time),
          status: log?.status ?? ("TO_TAKE" as const),
          loggedAt: log?.loggedAt ?? null,
        };
      }),
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  const taken = doses.filter((d) => d.status === "TAKEN").length;
  return {
    date: day,
    summary: { taken, total: doses.length },
    groups: (["morning", "afternoon", "evening"] as Period[])
      .map((period) => ({ period, doses: doses.filter((d) => d.period === period) }))
      .filter((g) => g.doses.length),
  };
}
