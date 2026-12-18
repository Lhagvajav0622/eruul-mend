import { z } from "zod";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const DoctorInput = z.object({
  name: z.string().trim().min(2).max(80),
  departmentSlug: z.string().min(1),
  room: z.string().trim().max(40).nullish(),
  fee: z.coerce.number().int().min(0).max(5_000_000),
  slotMinutes: z.coerce.number().int().refine((v) => [10, 15, 20, 30, 45, 60].includes(v)),
  workDays: z.array(z.number().int().min(1).max(7)).min(1),
  workStart: z.string().regex(TIME),
  workEnd: z.string().regex(TIME),
  visibleInApp: z.boolean().default(true),
  bio: z.string().trim().max(500).nullish(),
  experienceYears: z.coerce.number().int().min(0).max(70).optional(),
});

export const BlockInput = z.object({
  doctorId: z.string().min(1),
  date: z.string().regex(DAY),
  from: z.string().regex(TIME),
  to: z.string().regex(TIME),
  reason: z.string().trim().max(200).optional(),
});

export const WalkInInput = z.object({
  phone: z.string().min(8).max(20),
  name: z.string().trim().max(80).optional(),
  doctorId: z.string().min(1),
  date: z.string().regex(DAY),
  time: z.string().regex(TIME),
  reason: z.string().trim().max(300).optional(),
});

export const StaffInput = z.object({
  phone: z.string().min(8).max(20),
  name: z.string().trim().min(2).max(80),
  role: z.enum(["ADMIN", "DOCTOR"]),
});

/** Багц: англи нэр, тайлбар хоосон бол монголоор нь харуулна */
export const PackageInput = z.object({
  name: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().max(80).optional(),
  description: z.string().trim().max(300).default(""),
  descriptionEn: z.string().trim().max(300).optional(),
  price: z.coerce.number().int().min(0).max(50_000_000),
  departmentSlug: z.string().min(1),
  items: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  active: z.boolean().default(true),
});

export const FamilyInput = z.object({
  name: z.string().trim().min(2).max(80),
  relation: z.string().trim().min(2).max(40),
  registerNo: z.string().trim().max(20).optional(),
  birthDate: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional(),
});
