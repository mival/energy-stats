CREATE TABLE "weather_days" (
	"location" text NOT NULL,
	"day" date NOT NULL,
	"temp_mean" numeric(5, 2) NOT NULL,
	CONSTRAINT "weather_days_location_day_pk" PRIMARY KEY("location","day")
);
--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "latitude" numeric(8, 5);--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "longitude" numeric(8, 5);