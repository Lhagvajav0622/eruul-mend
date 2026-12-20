import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const role = pgEnum("role", ["PATIENT", "DOCTOR", "ADMIN"]);
export const locale = pgEnum("locale", ["mn", "en"]);
export const textSize = pgEnum("text_size", ["DEFAULT", "LARGE", "XLARGE"]);
/** EMERGENCY = 103, TODAY = өнөөдөр, SOON = ойрын өдрүүдэд, SELF_CARE = гэртээ */
export const urgency = pgEnum("urgency", ["EMERGENCY", "TODAY", "SOON", "SELF_CARE"]);
export const appointmentStatus = pgEnum("appointment_status", [
  "PENDING",
  "CONFIRMED",
  "ARRIVED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
]);
export const doseStatus = pgEnum("dose_status", ["TAKEN", "SKIPPED"]);
export const medForm = pgEnum("med_form", ["TABLET", "CAPSULE", "LIQUID", "INJECTION", "DROPS", "OINTMENT"]);
export const glucoseSource = pgEnum("glucose_source", ["NFC", "MANUAL"]);

export const users = pgTable("users", {
  id: id(),
  phone: text("phone").notNull().unique(),
  role: role("role").notNull().default("PATIENT"),
  name: text("name"),
  registerNo: text("register_no").unique(),
  sex: text("sex"),
  birthDate: timestamp("birth_date", { withTimezone: true }),
  bloodType: text("blood_type"),
  allergies: text("allergies").array().notNull().default(sql`'{}'::text[]`),
  email: text("email"),
  locale: locale("locale").notNull().default("mn"),
  // Хүртээмжийн тохиргоо
  textSize: textSize("text_size").notNull().default("DEFAULT"),
  highContrast: boolean("high_contrast").notNull().default(false),
  readAloud: boolean("read_aloud").notNull().default(false),
  speakForMe: boolean("speak_for_me").notNull().default(false),
  reduceMotion: boolean("reduce_motion").notNull().default(false),
  haptics: boolean("haptics").notNull().default(true),
  onboardingSeenAt: timestamp("onboarding_seen_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: id(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("otp_phone_idx").on(t.phone, t.createdAt)],
);

export const familyMembers = pgTable("family_members", {
  id: id(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  relation: text("relation").notNull(),
  registerNo: text("register_no"),
  birthDate: timestamp("birth_date", { withTimezone: true }),
  note: text("note"),
  createdAt: createdAt(),
});

/** Эмнэлгийн багц үйлчилгээ (Нүүр -> "Багцууд"), самбараас удирдана */
export const packages = pgTable("packages", {
  id: id(),
  nameMn: text("name_mn").notNull(),
  nameEn: text("name_en").notNull(),
  descriptionMn: text("description_mn").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  /** ₮ */
  price: integer("price").notNull(),
  /** Хамаарах тасаг: энэ тасгийн эмч нараас сонгоно */
  departmentSlug: text("department_slug").notNull(),
  items: jsonb("items").$type<{ mn: string; en: string }[]>().notNull().default(sql`'[]'::jsonb`),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const hospitals = pgTable("hospitals", {
  id: id(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  phone: text("phone"),
});

export const departments = pgTable(
  "departments",
  {
    id: id(),
    hospitalId: text("hospital_id")
      .notNull()
      .references(() => hospitals.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    nameMn: text("name_mn").notNull(),
    nameEn: text("name_en").notNull(),
  },
  (t) => [uniqueIndex("department_slug_idx").on(t.hospitalId, t.slug)],
);

export const doctors = pgTable("doctors", {
  id: id(),
  userId: text("user_id")
    .unique()
    .references(() => users.id),
  hospitalId: text("hospital_id")
    .notNull()
    .references(() => hospitals.id, { onDelete: "cascade" }),
  departmentId: text("department_id")
    .notNull()
    .references(() => departments.id),
  name: text("name").notNull(),
  experienceYears: integer("experience_years").notNull().default(0),
  room: text("room"),
  fee: integer("fee").notNull().default(15000),
  slotMinutes: integer("slot_minutes").notNull().default(20),
  /** 1=Даваа ... 7=Ням */
  workDays: integer("work_days").array().notNull().default(sql`'{1,2,3,4,5}'::int[]`),
  workStart: text("work_start").notNull().default("09:00"),
  workEnd: text("work_end").notNull().default("17:00"),
  visibleInApp: boolean("visible_in_app").notNull().default(true),
  rating: real("rating").notNull().default(0),
  /** Танилцуулга (апп-д харагдана) */
  bio: text("bio"),
});

export const scheduleBlocks = pgTable("schedule_blocks", {
  id: id(),
  doctorId: text("doctor_id")
    .notNull()
    .references(() => doctors.id, { onDelete: "cascade" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  reason: text("reason"),
});

/** Ажилтан өвчтөний мэдээллийг нээсэн бүртгэл */
export const accessLogs = pgTable("access_logs", {
  id: id(),
  staffId: text("staff_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  patientId: text("patient_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const assessments = pgTable("assessments", {
  id: id(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  /** Нэвтрээгүй хэрэглэгчийн яриаг түр хадгална */
  guestToken: text("guest_token").unique(),
  answers: jsonb("answers").notNull().default(sql`'[]'::jsonb`),
  urgency: urgency("urgency"),
  specialty: text("specialty"),
  reasons: text("reasons").array().notNull().default(sql`'{}'::text[]`),
  /** AI-н тайлбар, зөвлөгөө (summary, advice, seeDoctorIf). AI ажиллаагүй бол null */
  ai: jsonb("ai"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  followUpAt: timestamp("follow_up_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    patientId: text("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    familyMemberId: text("family_member_id").references(() => familyMembers.id),
    doctorId: text("doctor_id")
      .notNull()
      .references(() => doctors.id),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: text("reason"),
    status: appointmentStatus("status").notNull().default("PENDING"),
    assessmentId: text("assessment_id")
      .unique()
      .references(() => assessments.id),
    paidAmount: integer("paid_amount").notNull().default(0),
    /** Төлөх дүн (эмчийн үзлэг эсвэл багцын үнэ). null бол эмчийн fee */
    price: integer("price"),
    /** Багц үйлчилгээ (src/lib/packages.ts) */
    packageId: text("package_id"),
    /** QPay нэхэмжлэлийн дугаар (төлбөр хүлээж байх үед) */
    invoiceId: text("invoice_id"),
    /** Төлөгдөөгүй бол энэ хүртэл цагийг барина, дараа нь автоматаар цуцлагдана */
    holdUntil: timestamp("hold_until", { withTimezone: true }),
    doctorNote: text("doctor_note"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // Цуцлагдаагүй захиалга нэг цагт давхцахгүй
    uniqueIndex("appointment_slot_idx").on(t.doctorId, t.startsAt).where(sql`${t.status} <> 'CANCELLED'`),
    index("appointment_patient_idx").on(t.patientId, t.startsAt),
  ],
);

export const medications = pgTable("medications", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  form: medForm("form").notNull().default("TABLET"),
  strength: text("strength"),
  /** "08:00" хэлбэрийн цагууд */
  times: text("times").array().notNull().default(sql`'{}'::text[]`),
  /** хоосон бол өдөр бүр, эс бөгөөс 1–7 */
  days: integer("days").array().notNull().default(sql`'{}'::int[]`),
  asNeeded: boolean("as_needed").notNull().default(false),
  startDate: timestamp("start_date", { withTimezone: true }).notNull().defaultNow(),
  endDate: timestamp("end_date", { withTimezone: true }),
  shape: text("shape"),
  color: text("color"),
  note: text("note"),
  reminder: boolean("reminder").notNull().default(true),
  createdAt: createdAt(),
});

export const doseLogs = pgTable(
  "dose_logs",
  {
    id: id(),
    medicationId: text("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    status: doseStatus("status").notNull(),
    loggedAt: timestamp("logged_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("dose_unique_idx").on(t.medicationId, t.scheduledAt)],
);

export const glucoseReadings = pgTable(
  "glucose_readings",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** ммоль/л */
    value: real("value").notNull(),
    source: glucoseSource("source").notNull().default("MANUAL"),
    context: text("context"),
    sensorId: text("sensor_id"),
    takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("glucose_user_idx").on(t.userId, t.takenAt)],
);

// ---- relations (db.query.* include-д ашиглана)
export const usersRelations = relations(users, ({ many }) => ({
  familyMembers: many(familyMembers),
  appointments: many(appointments),
  medications: many(medications),
}));
export const familyRelations = relations(familyMembers, ({ one }) => ({
  owner: one(users, { fields: [familyMembers.ownerId], references: [users.id] }),
}));
export const hospitalsRelations = relations(hospitals, ({ many }) => ({
  departments: many(departments),
  doctors: many(doctors),
}));
export const departmentsRelations = relations(departments, ({ one, many }) => ({
  hospital: one(hospitals, { fields: [departments.hospitalId], references: [hospitals.id] }),
  doctors: many(doctors),
}));
export const doctorsRelations = relations(doctors, ({ one, many }) => ({
  hospital: one(hospitals, { fields: [doctors.hospitalId], references: [hospitals.id] }),
  department: one(departments, { fields: [doctors.departmentId], references: [departments.id] }),
  appointments: many(appointments),
}));
export const appointmentsRelations = relations(appointments, ({ one }) => ({
  patient: one(users, { fields: [appointments.patientId], references: [users.id] }),
  familyMember: one(familyMembers, { fields: [appointments.familyMemberId], references: [familyMembers.id] }),
  doctor: one(doctors, { fields: [appointments.doctorId], references: [doctors.id] }),
  assessment: one(assessments, { fields: [appointments.assessmentId], references: [assessments.id] }),
}));
export const medicationsRelations = relations(medications, ({ one, many }) => ({
  user: one(users, { fields: [medications.userId], references: [users.id] }),
  logs: many(doseLogs),
}));
export const doseLogsRelations = relations(doseLogs, ({ one }) => ({
  medication: one(medications, { fields: [doseLogs.medicationId], references: [medications.id] }),
}));

export type Urgency = (typeof urgency.enumValues)[number];
export type Role = (typeof role.enumValues)[number];
