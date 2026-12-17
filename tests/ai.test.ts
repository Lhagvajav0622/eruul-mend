import { describe, expect, it } from "vitest";
import { mergeUrgency, parseAdvice } from "@/lib/ai";

describe("AI", () => {
  it("AI яаралтай байдлыг өсгөж болно, бууруулахгүй", () => {
    expect(mergeUrgency("SOON", "TODAY")).toBe("TODAY");
    expect(mergeUrgency("TODAY", "SELF_CARE")).toBe("TODAY");
    expect(mergeUrgency("SELF_CARE", undefined)).toBe("SELF_CARE");
  });

  it("```json``` дотор ирсэн хариуг уншина, буруу бол null", () => {
    const ok = parseAdvice('```json\n{"urgency":"TODAY","summary":"Халуун өндөр байна.","advice":["Ус их уу"],"seeDoctorIf":["Амьсгал давчдвал"]}\n```');
    expect(ok?.urgency).toBe("TODAY");
    expect(parseAdvice("сайн байна уу")).toBeNull();
    expect(parseAdvice('{"urgency":"MAYBE","summary":"x","advice":[],"seeDoctorIf":[]}')).toBeNull();
  });
});
