ALTER TABLE "offering_sub_categories" DROP CONSTRAINT "offering_sub_categories_payment_qr_id_payment_qrs_id_fk";
--> statement-breakpoint
ALTER TABLE "offering_sub_categories" DROP COLUMN "payment_qr_id";--> statement-breakpoint
ALTER TABLE "payment_qrs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "payment_qrs" CASCADE;
