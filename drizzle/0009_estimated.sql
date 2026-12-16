ALTER TABLE "advance_payments" ADD COLUMN "estimated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meter_prices" ADD COLUMN "estimated" boolean DEFAULT false NOT NULL;