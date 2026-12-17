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

import { parseChat } from "@/lib/ai-chat";

describe("AI чат", () => {
  it("ярианаас хүчинтэй утгуудыг л авна", () => {
    const t = parseChat(
      '{"reply":"Хэр удаж байна вэ?","ready":true,"emergency":false,"known":{"symptom":"толгой өвдөнө","red_flags":["none"],"location":"head","pain":"7","duration":"forever","fever":"high","age_group":null}}',
      "толгой",
    );
    expect(t?.ready).toBe(true);
    const ids = Object.fromEntries(t!.answers.map((a) => [a.questionId, a.value]));
    expect(ids.location).toBe("head");
    expect(ids.pain).toBe(7);
    expect(ids.fever).toBe("high");
    expect(ids.duration).toBeUndefined();
    expect(ids.red_flags).toEqual(["none"]);
  });

  it("буруу JSON бол null", () => {
    expect(parseChat("сайн уу", "x")).toBeNull();
  });
});
