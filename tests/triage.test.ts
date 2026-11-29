import { describe, expect, it } from "vitest";
import { evaluate, nextQuestion, progress, TOTAL_QUESTIONS, type Answer } from "@/lib/triage";

const a = (questionId: string, value: Answer["value"]): Answer => ({ questionId, value });

describe("triage", () => {
  it("эхний асуулт нь шинж тэмдэг", () => {
    expect(nextQuestion([])?.id).toBe("symptom");
    expect(progress([])).toMatchObject({ current: 1, total: TOTAL_QUESTIONS, done: false });
  });

  it("цээжээр өвдвөл шууд 103", () => {
    const answers = [a("symptom", "цээж өвдөж байна"), a("red_flags", ["chest_pain"])];
    expect(nextQuestion(answers)).toBeNull();
    expect(progress(answers).done).toBe(true);
    expect(evaluate(answers).urgency).toBe("EMERGENCY");
  });

  it("өндөр халуун + хүчтэй өвдөлт → өнөөдөр", () => {
    const answers = [
      a("symptom", "толгой өвдөж байна"),
      a("red_flags", ["none"]),
      a("location", "head"),
      a("pain", 6),
      a("duration", "1_3_days"),
      a("fever", "high"),
      a("age_group", "adult"),
    ];
    expect(nextQuestion(answers)).toBeNull();
    expect(evaluate(answers)).toMatchObject({ urgency: "TODAY", specialty: "neurology" });
  });

  it("хөнгөн шинж тэмдэг → гэртээ", () => {
    const answers = [
      a("symptom", "ханиалга"),
      a("red_flags", ["none"]),
      a("location", "throat"),
      a("pain", 1),
      a("duration", "today"),
      a("fever", "no"),
      a("age_group", "adult"),
    ];
    expect(evaluate(answers).urgency).toBe("SELF_CARE");
  });

  it("хүүхэд бол хүүхдийн эмч", () => {
    const answers = [a("red_flags", ["none"]), a("location", "stomach"), a("fever", "low"), a("age_group", "child")];
    expect(evaluate(answers).specialty).toBe("pediatrics");
  });
});
