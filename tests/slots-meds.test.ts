import { describe, expect, it } from "vitest";
import { freeSlots, ubWeekday } from "@/lib/slots";
import { daySchedule, periodOf } from "@/lib/meds";
import { glucoseLevel } from "@/lib/glucose";

const doctor = { workDays: [1, 2, 3, 4, 5], workStart: "09:00", workEnd: "10:00", slotMinutes: 20 };
const past = new Date("2020-01-01T00:00:00Z");

describe("slots", () => {
  it("2026-11-30 бол Даваа", () => expect(ubWeekday("2026-11-30")).toBe(1));

  it("ажлын өдөр 3 сул цаг, захиалсныг хасна", () => {
    const busy = [{ startsAt: new Date("2026-11-30T09:20:00+08:00"), endsAt: new Date("2026-11-30T09:40:00+08:00") }];
    const slots = freeSlots(doctor, "2026-11-30", busy, past);
    expect(slots.map((s) => s.startsAt)).toEqual(["2026-11-30T01:00:00.000Z", "2026-11-30T01:40:00.000Z"]);
  });

  it("амралтын өдөр сул цаг байхгүй", () => expect(freeSlots(doctor, "2026-12-06", [], past)).toEqual([]));
});

describe("meds", () => {
  it("цагийг Өглөө/Өдөр/Орой болгоно", () => {
    expect(periodOf("08:00")).toBe("morning");
    expect(periodOf("13:00")).toBe("afternoon");
    expect(periodOf("21:00")).toBe("evening");
  });

  it("өдрийн хуваарь, уусан тоо", () => {
    const meds = [
      { id: "m1", name: "Парацетамол", strength: "500 мг", form: "TABLET", times: ["08:00", "21:00"], days: [], asNeeded: false, startDate: past, endDate: null, shape: null, color: null },
      { id: "m2", name: "Витамин D", strength: null, form: "CAPSULE", times: ["08:00"], days: [6, 7], asNeeded: false, startDate: past, endDate: null, shape: null, color: null },
    ];
    const logs = [{ medicationId: "m1", scheduledAt: new Date("2026-11-30T08:00:00+08:00"), status: "TAKEN" as const, loggedAt: new Date() }];
    const s = daySchedule(meds, logs, "2026-11-30");
    expect(s.summary).toEqual({ taken: 1, total: 2 });
    expect(s.groups.map((g) => g.period)).toEqual(["morning", "evening"]);
  });
});

describe("glucose", () => {
  it("түвшин", () => {
    expect(glucoseLevel(3.4)).toBe("LOW");
    expect(glucoseLevel(6.8)).toBe("NORMAL");
    expect(glucoseLevel(11.2)).toBe("HIGH");
  });
});
