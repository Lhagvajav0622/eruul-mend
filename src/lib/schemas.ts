import { z } from "zod";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const MedInput = z.object({
  name: z.string().min(2).max(80),
  form: z.enum(["TABLET", "CAPSULE", "LIQUID", "INJECTION", "DROPS", "OINTMENT"]),
  strength: z.string().max(40).optional(),
  times: z.array(z.string().regex(TIME)).max(8).default([]),
  days: z.array(z.number().int().min(1).max(7)).default([]),
  asNeeded: z.boolean().default(false),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  shape: z.enum(["round", "capsule", "oval", "liquid"]).optional(),
  color: z.string().max(20).optional(),
  note: z.string().max(300).optional(),
  reminder: z.boolean().default(true),
});

export const GlucoseInput = z.object({
  value: z.number().min(1).max(35),
  source: z.enum(["NFC", "MANUAL"]).default("MANUAL"),
  context: z.enum(["fasting", "before_meal", "after_meal", "bedtime", "other"]).optional(),
  sensorId: z.string().max(64).optional(),
  takenAt: z.coerce.date().optional(),
});
