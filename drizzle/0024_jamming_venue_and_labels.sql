ALTER TYPE "public"."jamming_question_type" ADD VALUE 'EMAIL';--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "venue_map_url" varchar(600);--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "name_label" varchar(300);--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "name_note" varchar(500);--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "phone_label" varchar(300);--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "phone_note" varchar(500);