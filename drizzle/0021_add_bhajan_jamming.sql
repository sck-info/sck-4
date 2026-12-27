CREATE TYPE "public"."jamming_message_status" AS ENUM('PENDING', 'SENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."jamming_payment_status" AS ENUM('STARTED', 'PAID', 'FAILED', 'DISMISSED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."jamming_question_type" AS ENUM('SHORT_ANSWER', 'LONG_ANSWER', 'DATE', 'NUMBER', 'STAR_RATING', 'SINGLE_SELECT', 'MULTI_SELECT', 'URL');--> statement-breakpoint
CREATE TYPE "public"."jamming_refund_status" AS ENUM('NONE', 'PENDING', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."jamming_registration_status" AS ENUM('LEAD', 'PARTICIPANT', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."jamming_status" AS ENUM('DRAFT', 'ACTIVE', 'PAUSED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "jamming_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jamming_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" varchar(120) NOT NULL,
	"phone" varchar(20) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jamming_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jamming_id" uuid NOT NULL,
	"registration_id" uuid,
	"phone" varchar(20) NOT NULL,
	"body" text NOT NULL,
	"status" "jamming_message_status" DEFAULT 'PENDING' NOT NULL,
	"error" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "jamming_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jamming_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"amount_paise" integer NOT NULL,
	"status" "jamming_payment_status" DEFAULT 'STARTED' NOT NULL,
	"razorpay_order_id" varchar(40),
	"razorpay_payment_id" varchar(40),
	"method" varchar(30),
	"failure_reason" varchar(300),
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"hold_expires_at" timestamp with time zone NOT NULL,
	"refund_status" "jamming_refund_status" DEFAULT 'NONE' NOT NULL,
	"refund_reference" varchar(100),
	"refunded_at" timestamp with time zone,
	CONSTRAINT "jamming_payments_razorpay_order_id_unique" UNIQUE("razorpay_order_id")
);
--> statement-breakpoint
CREATE TABLE "jamming_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jamming_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"prompt" varchar(300) NOT NULL,
	"note" varchar(500),
	"question_type" "jamming_question_type" NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jamming_rate_limits" (
	"key" varchar(120) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"hits" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "jamming_rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "jamming_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jamming_id" uuid NOT NULL,
	"reference" varchar(12) NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(150) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"status" "jamming_registration_status" DEFAULT 'LEAD' NOT NULL,
	"answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"amount_paise" integer,
	"confirmed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jamming_registrations_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "jammings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"venue" varchar(300),
	"event_starts_at" timestamp with time zone NOT NULL,
	"event_ends_at" timestamp with time zone,
	"registration_opens_at" timestamp with time zone NOT NULL,
	"registration_closes_at" timestamp with time zone NOT NULL,
	"slots" integer,
	"price_paise" integer DEFAULT 0 NOT NULL,
	"send_whatsapp" boolean DEFAULT true NOT NULL,
	"status" "jamming_status" DEFAULT 'DRAFT' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jammings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "jamming_contacts" ADD CONSTRAINT "jamming_contacts_jamming_id_jammings_id_fk" FOREIGN KEY ("jamming_id") REFERENCES "public"."jammings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_messages" ADD CONSTRAINT "jamming_messages_jamming_id_jammings_id_fk" FOREIGN KEY ("jamming_id") REFERENCES "public"."jammings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_messages" ADD CONSTRAINT "jamming_messages_registration_id_jamming_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."jamming_registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_payments" ADD CONSTRAINT "jamming_payments_jamming_id_jammings_id_fk" FOREIGN KEY ("jamming_id") REFERENCES "public"."jammings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_payments" ADD CONSTRAINT "jamming_payments_registration_id_jamming_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."jamming_registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_questions" ADD CONSTRAINT "jamming_questions_jamming_id_jammings_id_fk" FOREIGN KEY ("jamming_id") REFERENCES "public"."jammings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jamming_registrations" ADD CONSTRAINT "jamming_registrations_jamming_id_jammings_id_fk" FOREIGN KEY ("jamming_id") REFERENCES "public"."jammings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jammings" ADD CONSTRAINT "jammings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jammings" ADD CONSTRAINT "jammings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jamming_contacts_jamming_idx" ON "jamming_contacts" USING btree ("jamming_id");--> statement-breakpoint
CREATE INDEX "jamming_messages_status_idx" ON "jamming_messages" USING btree ("jamming_id","status");--> statement-breakpoint
CREATE INDEX "jamming_payments_jamming_idx" ON "jamming_payments" USING btree ("jamming_id","status");--> statement-breakpoint
CREATE INDEX "jamming_payments_registration_idx" ON "jamming_payments" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "jamming_questions_jamming_idx" ON "jamming_questions" USING btree ("jamming_id");--> statement-breakpoint
CREATE UNIQUE INDEX "jamming_registrations_phone_uq" ON "jamming_registrations" USING btree ("jamming_id","phone");--> statement-breakpoint
CREATE INDEX "jamming_registrations_status_idx" ON "jamming_registrations" USING btree ("jamming_id","status");