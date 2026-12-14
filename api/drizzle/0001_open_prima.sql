ALTER TABLE "merchant_daily_summaries" ADD COLUMN "total_orders" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_daily_summaries" ADD COLUMN "prepaid_orders" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_daily_summaries" ADD COLUMN "revenue" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_daily_summaries" ADD COLUMN "top_zone" text;--> statement-breakpoint
ALTER TABLE "merchant_daily_summaries" ADD COLUMN "top_zone_orders" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "parcel_events" ADD COLUMN "reason_code" text;--> statement-breakpoint
ALTER TABLE "parcels" ADD COLUMN "payment_type" text DEFAULT 'COD' NOT NULL;