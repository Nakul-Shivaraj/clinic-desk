import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  time,
  timestamp,
  unique,
  vector,
} from "drizzle-orm/pg-core";

// Weekday numbers follow JavaScript: 0 = Sunday ... 6 = Saturday.
// All `time` columns are local clinic wall-clock times (Asia/Kolkata).
// All `timestamptz` columns are real moments, stored in UTC.

export const staffRole = pgEnum("staff_role", ["admin", "receptionist", "doctor"]);
export const appointmentStatus = pgEnum("appointment_status", ["booked", "cancelled"]);
export const exceptionKind = pgEnum("exception_kind", ["closed", "changed_hours"]);
export const requestSource = pgEnum("request_source", ["button", "chat", "staff"]);
export const callbackStatus = pgEnum("callback_status", ["open", "done"]);

const tz = { withTimezone: true, mode: "date" } as const;

export const clinic = pgTable("clinic", {
  id: serial().primaryKey(),
  name: text().notNull(),
  address: text().notNull(),
  phone: text().notNull(),
  timezone: text().notNull().default("Asia/Kolkata"),
});

export const clinicHours = pgTable(
  "clinic_hours",
  {
    id: serial().primaryKey(),
    weekday: smallint().notNull(),
    opensAt: time("opens_at").notNull(),
    closesAt: time("closes_at").notNull(),
  },
  (t) => [
    check("clinic_hours_weekday", sql`${t.weekday} between 0 and 6`),
    check("clinic_hours_order", sql`${t.closesAt} > ${t.opensAt}`),
  ],
);

export const doctors = pgTable(
  "doctors",
  {
    id: serial().primaryKey(),
    name: text().notNull(),
    specialty: text().notNull(),
    feeInr: integer("fee_inr").notNull(),
    slotMinutes: smallint("slot_minutes").notNull(),
    active: boolean().notNull().default(true),
  },
  (t) => [
    check("doctors_fee", sql`${t.feeInr} >= 0`),
    check("doctors_slot_minutes", sql`${t.slotMinutes} between 5 and 120`),
  ],
);

export const doctorHours = pgTable(
  "doctor_hours",
  {
    id: serial().primaryKey(),
    doctorId: integer("doctor_id")
      .notNull()
      .references(() => doctors.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(),
    startsAt: time("starts_at").notNull(),
    endsAt: time("ends_at").notNull(),
  },
  (t) => [
    check("doctor_hours_weekday", sql`${t.weekday} between 0 and 6`),
    check("doctor_hours_order", sql`${t.endsAt} > ${t.startsAt}`),
    index("doctor_hours_doctor_idx").on(t.doctorId, t.weekday),
  ],
);

// One row per (date, doctor). doctor_id NULL = whole clinic (e.g. Diwali).
export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: serial().primaryKey(),
    date: date({ mode: "string" }).notNull(),
    doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "cascade" }),
    kind: exceptionKind().notNull(),
    startsAt: time("starts_at"),
    endsAt: time("ends_at"),
    note: text(),
  },
  (t) => [
    unique("schedule_exceptions_one_per_day").on(t.date, t.doctorId).nullsNotDistinct(),
    check(
      "schedule_exceptions_shape",
      sql`(${t.kind} = 'closed' and ${t.startsAt} is null and ${t.endsAt} is null)
       or (${t.kind} = 'changed_hours' and ${t.startsAt} is not null and ${t.endsAt} > ${t.startsAt})`,
    ),
  ],
);

// The "no double booking" rule lives in a hand-written migration
// (db/migrations/0001_no_double_booking.sql) because Drizzle can't express
// exclusion constraints.
export const appointments = pgTable(
  "appointments",
  {
    id: serial().primaryKey(),
    bookingCode: text("booking_code").notNull().unique(),
    doctorId: integer("doctor_id")
      .notNull()
      .references(() => doctors.id, { onDelete: "restrict" }),
    patientName: text("patient_name").notNull(),
    patientPhone: text("patient_phone").notNull(),
    patientEmail: text("patient_email"), // verified by an emailed code; empty for staff bookings
    startsAt: timestamp("starts_at", tz).notNull(),
    endsAt: timestamp("ends_at", tz).notNull(),
    status: appointmentStatus().notNull().default("booked"),
    source: requestSource().notNull().default("button"),
    createdAt: timestamp("created_at", tz).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", tz).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", tz),
    remindedAt: timestamp("reminded_at", tz), // reminder email sent
  },
  (t) => [
    check("appointments_order", sql`${t.endsAt} > ${t.startsAt}`),
    check("appointments_phone", sql`${t.patientPhone} ~ '^[6-9][0-9]{9}$'`),
    index("appointments_doctor_time_idx").on(t.doctorId, t.startsAt),
  ],
);

export const staffUsers = pgTable(
  "staff_users",
  {
    id: serial().primaryKey(),
    email: text().notNull().unique(),
    name: text().notNull(),
    passwordHash: text("password_hash").notNull(),
    role: staffRole().notNull(),
    doctorId: integer("doctor_id")
      .unique()
      .references(() => doctors.id, { onDelete: "restrict" }),
    active: boolean().notNull().default(true),
    createdAt: timestamp("created_at", tz).notNull().defaultNow(),
  },
  (t) => [
    // A doctor login must point at a doctor; other roles must not.
    check("staff_users_doctor_link", sql`(${t.role} = 'doctor') = (${t.doctorId} is not null)`),
    check("staff_users_email_lower", sql`${t.email} = lower(${t.email})`),
  ],
);

export const callbacks = pgTable(
  "callbacks",
  {
    id: serial().primaryKey(),
    patientName: text("patient_name").notNull(),
    patientPhone: text("patient_phone").notNull(),
    reason: text().notNull(),
    source: requestSource().notNull(),
    status: callbackStatus().notNull().default("open"),
    category: text(), // set by the call-back sorting model (lib/ml/callbackModel.ts)
    categoryConfidence: real("category_confidence"),
    appointmentId: integer("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", tz).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", tz),
    resolvedBy: integer("resolved_by").references(() => staffUsers.id),
  },
  (t) => [
    check("callbacks_phone", sql`${t.patientPhone} ~ '^[6-9][0-9]{9}$'`),
    index("callbacks_status_idx").on(t.status, t.createdAt),
  ],
);

// id = SHA-256 of the cookie token, so a leaked DB row can't be used to log in.
export const sessions = pgTable("sessions", {
  id: text().primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => staffUsers.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", tz).notNull(),
  createdAt: timestamp("created_at", tz).notNull().defaultNow(),
});

// Free-text clinic FAQs (parking, payment, doctor bios...). The AI agent finds the
// closest ones with pgvector. Hours, fees and slots are NEVER answered from here:
// those always come from exact database lookups.
// `embedding` is filled by the agent (Gemini embeddings, 768 numbers) and reset to
// NULL whenever the text changes, so it is re-made automatically.
export const faqs = pgTable("faqs", {
  id: serial().primaryKey(),
  question: text().notNull(),
  answer: text().notNull(),
  active: boolean().notNull().default(true),
  updatedAt: timestamp("updated_at", tz).notNull().defaultNow(),
  embedding: vector({ dimensions: 768 }),
  embeddedAt: timestamp("embedded_at", tz),
});

// One-time codes emailed to patients to prove the email is theirs before booking.
// Only a salted hash is stored; a code works for 10 minutes and 5 tries.
export const emailCodes = pgTable(
  "email_codes",
  {
    id: serial().primaryKey(),
    email: text().notNull(),
    salt: text().notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", tz).notNull(),
    attempts: integer().notNull().default(0),
    usedAt: timestamp("used_at", tz),
    createdAt: timestamp("created_at", tz).notNull().defaultNow(),
  },
  (t) => [index("email_codes_email_idx").on(t.email, t.createdAt)],
);

// Fixed-window rate limits ("login from this IP: 10 per 15 minutes").
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().notNull(),
    windowStart: timestamp("window_start", tz).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
