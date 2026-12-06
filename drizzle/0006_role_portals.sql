ALTER TABLE care_requests ADD COLUMN care_landmark TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN city TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN home_address TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN languages TEXT NOT NULL DEFAULT '';
