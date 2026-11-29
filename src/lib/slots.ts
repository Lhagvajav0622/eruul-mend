/** Улаанбаатарын цаг (UTC+08:00, зуны цаг байхгүй) */
export const TZ_OFFSET = "+08:00";

/** "2026-12-01" + "09:20" → Date (UB цагаар) */
export const ubDate = (day: string, time: string) => new Date(`${day}T${time}:00${TZ_OFFSET}`);

/** Даваа=1 ... Ням=7 (UB цагаар) */
export function ubWeekday(day: string) {
  const d = ubDate(day, "12:00").getUTCDay();
  return d === 0 ? 7 : d;
}

type DoctorHours = {
  workDays: number[];
  workStart: string;
  workEnd: string;
  slotMinutes: number;
};

type Busy = { startsAt: Date; endsAt: Date };

/** Тухайн өдрийн сул цагуудыг тооцоолно */
export function freeSlots(doctor: DoctorHours, day: string, busy: Busy[], now = new Date()) {
  if (!doctor.workDays.includes(ubWeekday(day))) return [];
  const start = ubDate(day, doctor.workStart).getTime();
  const end = ubDate(day, doctor.workEnd).getTime();
  const step = doctor.slotMinutes * 60_000;
  const slots: { startsAt: string; endsAt: string }[] = [];

  for (let t = start; t + step <= end; t += step) {
    const s = new Date(t);
    const e = new Date(t + step);
    if (s <= now) continue;
    const overlaps = busy.some((b) => s < b.endsAt && e > b.startsAt);
    if (!overlaps) slots.push({ startsAt: s.toISOString(), endsAt: e.toISOString() });
  }
  return slots;
}
