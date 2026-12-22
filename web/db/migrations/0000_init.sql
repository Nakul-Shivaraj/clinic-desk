CREATE TYPE "public"."appointment_status" AS ENUM('booked', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."callback_status" AS ENUM('open', 'done');--> statement-breakpoint
CREATE TYPE "public"."exception_kind" AS ENUM('closed', 'changed_hours');--> statement-breakpoint
CREATE TYPE "public"."request_source" AS ENUM('button', 'chat', 'staff');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('admin', 'receptionist', 'doctor');--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_code" text NOT NULL,
	"doctor_id" integer NOT NULL,
	"patient_name" text NOT NULL,
	"patient_phone" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "appointment_status" DEFAULT 'booked' NOT NULL,
	"source" "request_source" DEFAULT 'button' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "appointments_booking_code_unique" UNIQUE("booking_code"),
	CONSTRAINT "appointments_order" CHECK ("appointments"."ends_at" > "appointments"."starts_at"),
	CONSTRAINT "appointments_phone" CHECK ("appointments"."patient_phone" ~ '^[6-9][0-9]{9}$')
);
--> statement-breakpoint
CREATE TABLE "callbacks" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_name" text NOT NULL,
	"patient_phone" text NOT NULL,
	"reason" text NOT NULL,
	"source" "request_source" NOT NULL,
	"status" "callback_status" DEFAULT 'open' NOT NULL,
	"appointment_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" integer,
	CONSTRAINT "callbacks_phone" CHECK ("callbacks"."patient_phone" ~ '^[6-9][0-9]{9}$')
);
--> statement-breakpoint
CREATE TABLE "clinic" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"phone" text NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic_hours" (
	"id" serial PRIMARY KEY NOT NULL,
	"weekday" smallint NOT NULL,
	"opens_at" time NOT NULL,
	"closes_at" time NOT NULL,
	CONSTRAINT "clinic_hours_weekday" CHECK ("clinic_hours"."weekday" between 0 and 6),
	CONSTRAINT "clinic_hours_order" CHECK ("clinic_hours"."closes_at" > "clinic_hours"."opens_at")
);
--> statement-breakpoint
CREATE TABLE "doctor_hours" (
	"id" serial PRIMARY KEY NOT NULL,
	"doctor_id" integer NOT NULL,
	"weekday" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	CONSTRAINT "doctor_hours_weekday" CHECK ("doctor_hours"."weekday" between 0 and 6),
	CONSTRAINT "doctor_hours_order" CHECK ("doctor_hours"."ends_at" > "doctor_hours"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "doctors" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"specialty" text NOT NULL,
	"fee_inr" integer NOT NULL,
	"slot_minutes" smallint NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "doctors_fee" CHECK ("doctors"."fee_inr" >= 0),
	CONSTRAINT "doctors_slot_minutes" CHECK ("doctors"."slot_minutes" between 5 and 120)
);
--> statement-breakpoint
CREATE TABLE "schedule_exceptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"doctor_id" integer,
	"kind" "exception_kind" NOT NULL,
	"starts_at" time,
	"ends_at" time,
	"note" text,
	CONSTRAINT "schedule_exceptions_one_per_day" UNIQUE NULLS NOT DISTINCT("date","doctor_id"),
	CONSTRAINT "schedule_exceptions_shape" CHECK (("schedule_exceptions"."kind" = 'closed' and "schedule_exceptions"."starts_at" is null and "schedule_exceptions"."ends_at" is null)
       or ("schedule_exceptions"."kind" = 'changed_hours' and "schedule_exceptions"."starts_at" is not null and "schedule_exceptions"."ends_at" > "schedule_exceptions"."starts_at"))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "staff_role" NOT NULL,
	"doctor_id" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_users_email_unique" UNIQUE("email"),
	CONSTRAINT "staff_users_doctor_id_unique" UNIQUE("doctor_id"),
	CONSTRAINT "staff_users_doctor_link" CHECK (("staff_users"."role" = 'doctor') = ("staff_users"."doctor_id" is not null)),
	CONSTRAINT "staff_users_email_lower" CHECK ("staff_users"."email" = lower("staff_users"."email"))
);
--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "callbacks" ADD CONSTRAINT "callbacks_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "callbacks" ADD CONSTRAINT "callbacks_resolved_by_staff_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."staff_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_hours" ADD CONSTRAINT "doctor_hours_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_staff_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."staff_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_doctor_time_idx" ON "appointments" USING btree ("doctor_id","starts_at");--> statement-breakpoint
CREATE INDEX "callbacks_status_idx" ON "callbacks" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "doctor_hours_doctor_idx" ON "doctor_hours" USING btree ("doctor_id","weekday");