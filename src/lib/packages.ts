/**
 * Эмнэлгийн багц үйлчилгээ (Нүүр -> "Багцууд").
 * Одоогоор кодонд тодорхойлсон, дараа нь эмнэлгийн самбараас удирддаг болгож болно.
 */
export type Package = {
  id: string;
  name: { mn: string; en: string };
  description: { mn: string; en: string };
  /** ₮ */
  price: number;
  /** Хамаарах тасаг: энэ тасгийн эмч нараас сонгоно */
  departmentSlug: string;
  items: { mn: string; en: string }[];
};

export const PACKAGES: Package[] = [
  {
    id: "full-checkup",
    name: { mn: "Бүтэн биеийн шинжилгээ", en: "Full body check-up" },
    description: { mn: "Цус, шээс, зүрх, элэг, бөөрний 12 үзүүлэлт, дотрын эмчийн үзлэгтэй", en: "12 markers: blood, urine, heart, liver, kidneys, with an internal medicine visit" },
    price: 100_000,
    departmentSlug: "internal",
    items: [
      { mn: "Цусны ерөнхий шинжилгээ", en: "Complete blood count" },
      { mn: "Сахар, холестерин", en: "Glucose, cholesterol" },
      { mn: "Элэг, бөөрний үйл ажиллагаа", en: "Liver and kidney function" },
      { mn: "Шээсний шинжилгээ", en: "Urinalysis" },
      { mn: "Зүрхний цахилгаан бичлэг (ЭКГ)", en: "ECG" },
      { mn: "Дотрын эмчийн үзлэг, зөвлөгөө", en: "Internal medicine consultation" },
    ],
  },
];

export const findPackage = (id: string | null | undefined) => PACKAGES.find((p) => p.id === id);
