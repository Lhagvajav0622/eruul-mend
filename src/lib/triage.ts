import type { Urgency } from "@/db/schema";

/**
 * Шинж тэмдгийн анхан шатны үнэлгээ (rule-based).
 * Энэ нь онош биш - хэр яаралтай, ямар эмчид хандахыг л зөвлөнө.
 * Дараа нь LLM холбох бол `nextQuestion` / `evaluate`-ийг сольж болно.
 */

export type QuestionType = "text" | "single" | "multi" | "scale";

export type Question = {
  id: string;
  type: QuestionType;
  text: { mn: string; en: string };
  options?: { value: string; mn: string; en: string }[];
  min?: number;
  max?: number;
};

export type Answer = { questionId: string; value: string | string[] | number };

export const QUESTIONS: Question[] = [
  {
    id: "symptom",
    type: "text",
    text: { mn: "Юу таныг зовоож байна вэ?", en: "What's bothering you?" },
  },
  {
    id: "red_flags",
    type: "multi",
    text: { mn: "Эдгээрийн аль нэг байна уу?", en: "Do you have any of these?" },
    options: [
      { value: "chest_pain", mn: "Цээжээр өвдөх", en: "Chest pain" },
      { value: "breathless", mn: "Амьсгал давчдах", en: "Shortness of breath" },
      { value: "unconscious", mn: "Ухаан алдах", en: "Fainting" },
      { value: "stroke", mn: "Нүүр мушгирах, гар сулрах, яриа ойлгомжгүй", en: "Face drooping, arm weakness, slurred speech" },
      { value: "bleeding", mn: "Зогсохгүй цус алдалт", en: "Bleeding that won't stop" },
      { value: "stiff_neck", mn: "Хүзүү хөших", en: "Stiff neck" },
      { value: "none", mn: "Аль нь ч биш", en: "None of these" },
    ],
  },
  {
    id: "location",
    type: "single",
    text: { mn: "Хаана нь өвдөж байна?", en: "Where does it hurt?" },
    options: [
      { value: "head", mn: "Толгой", en: "Head" },
      { value: "throat", mn: "Хоолой", en: "Throat" },
      { value: "chest", mn: "Цээж", en: "Chest" },
      { value: "stomach", mn: "Гэдэс", en: "Stomach" },
      { value: "teeth", mn: "Шүд", en: "Teeth" },
      { value: "skin", mn: "Арьс", en: "Skin" },
      { value: "other", mn: "Өөр хэсэг", en: "Other area" },
    ],
  },
  {
    id: "pain",
    type: "scale",
    text: { mn: "Өвдөлт хэр хүчтэй вэ? (0–10)", en: "How bad is the pain? (0–10)" },
    min: 0,
    max: 10,
  },
  {
    id: "duration",
    type: "single",
    text: { mn: "Хэр удаж байна?", en: "How long has it been?" },
    options: [
      { value: "today", mn: "Өнөөдөр", en: "Today" },
      { value: "1_3_days", mn: "1–3 өдөр", en: "1–3 days" },
      { value: "week_plus", mn: "1 долоо хоног+", en: "1 week+" },
    ],
  },
  {
    id: "fever",
    type: "single",
    text: { mn: "Халуурч байна уу?", en: "Do you have a fever?" },
    options: [
      { value: "no", mn: "Үгүй", en: "No" },
      { value: "low", mn: "37.5–38.5", en: "37.5–38.5" },
      { value: "high", mn: "38.5-аас дээш", en: "Above 38.5" },
    ],
  },
  {
    id: "age_group",
    type: "single",
    text: { mn: "Хэнд зориулж шалгаж байна вэ?", en: "Who is this for?" },
    options: [
      { value: "infant", mn: "1 хүртэлх насны хүүхэд", en: "Baby under 1" },
      { value: "child", mn: "Хүүхэд", en: "Child" },
      { value: "adult", mn: "Насанд хүрэгч", en: "Adult" },
      { value: "elderly", mn: "65+ настан", en: "65+" },
    ],
  },
];

export const TOTAL_QUESTIONS = QUESTIONS.length;

const EMERGENCY_FLAGS = new Set(["chest_pain", "breathless", "unconscious", "stroke", "bleeding"]);

const get = (answers: Answer[], id: string) => answers.find((a) => a.questionId === id)?.value;

/** Улаан тэмдэг байвал үлдсэн асуултыг алгасаад шууд 103 */
export function hasEmergencyFlag(answers: Answer[]) {
  const flags = get(answers, "red_flags");
  return Array.isArray(flags) && flags.some((f) => EMERGENCY_FLAGS.has(f));
}

export function nextQuestion(answers: Answer[]): Question | null {
  if (hasEmergencyFlag(answers)) return null;
  const answered = new Set(answers.map((a) => a.questionId));
  return QUESTIONS.find((q) => !answered.has(q.id)) ?? null;
}

export function progress(answers: Answer[]) {
  const current = Math.min(answers.length + 1, TOTAL_QUESTIONS);
  const done = nextQuestion(answers) === null;
  return { current, total: TOTAL_QUESTIONS, remaining: done ? 0 : TOTAL_QUESTIONS - answers.length, done };
}

const SPECIALTY_BY_LOCATION: Record<string, string> = {
  head: "neurology",
  throat: "internal",
  chest: "cardiology",
  stomach: "internal",
  teeth: "dental",
  skin: "dermatology",
  other: "internal",
};

export type TriageResult = { urgency: Urgency; specialty: string; reasons: string[] };

export function evaluate(answers: Answer[]): TriageResult {
  const reasons: string[] = [];
  const flags = (get(answers, "red_flags") as string[] | undefined) ?? [];
  const location = (get(answers, "location") as string | undefined) ?? "other";
  const pain = Number(get(answers, "pain") ?? 0);
  const duration = get(answers, "duration") as string | undefined;
  const fever = get(answers, "fever") as string | undefined;
  const age = get(answers, "age_group") as string | undefined;
  const ageSpecialty = age === "infant" || age === "child" ? "pediatrics" : null;
  const specialty = ageSpecialty ?? SPECIALTY_BY_LOCATION[location] ?? "internal";

  if (flags.some((f) => EMERGENCY_FLAGS.has(f))) {
    reasons.push(...flags.filter((f) => EMERGENCY_FLAGS.has(f)).map((f) => `red_flag:${f}`));
    return { urgency: "EMERGENCY", specialty: "emergency", reasons };
  }

  let score = 0;
  if (flags.includes("stiff_neck") && fever === "high") {
    score += 4;
    reasons.push("stiff_neck_with_fever");
  }
  if (pain >= 8) (score += 3), reasons.push(`pain:${pain}`);
  else if (pain >= 5) (score += 2), reasons.push(`pain:${pain}`);
  if (fever === "high") (score += 2), reasons.push("fever:>38.5");
  else if (fever === "low") (score += 1), reasons.push("fever:37.5-38.5");
  if (duration === "week_plus") (score += 1), reasons.push("duration:week+");
  if (age === "infant" && fever && fever !== "no") (score += 3), reasons.push("infant_with_fever");
  if (age === "elderly") (score += 1), reasons.push("age:65+");

  const urgency: Urgency = score >= 6 ? "EMERGENCY" : score >= 4 ? "TODAY" : score >= 2 ? "SOON" : "SELF_CARE";
  return { urgency, specialty, reasons };
}
