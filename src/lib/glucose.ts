/** Цусан дахь сахарын түвшин (ммоль/л). Зорилтот хязгаар 3.9–10.0 */
export function glucoseLevel(value: number): "LOW" | "NORMAL" | "HIGH" {
  if (value < 3.9) return "LOW";
  if (value > 10.0) return "HIGH";
  return "NORMAL";
}
