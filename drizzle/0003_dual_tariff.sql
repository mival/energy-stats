ALTER TABLE "meter_prices" ADD COLUMN "unit_price_low" numeric(12, 4);--> statement-breakpoint
ALTER TABLE "meters" ADD COLUMN "dual_tariff" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "readings" ADD COLUMN "value_low" numeric(16, 4);--> statement-breakpoint
ALTER TABLE "readings" ADD COLUMN "old_meter_final_value_low" numeric(16, 4);