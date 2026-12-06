ALTER TABLE care_shifts ADD COLUMN booking_phase TEXT CHECK (booking_phase IN ('Awaiting quote','Confirmed','Cancelled'));
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN visit_minutes INTEGER CHECK (visit_minutes BETWEEN 1 AND 1440);
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN client_rate_minor INTEGER CHECK (client_rate_minor > 0);
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN nurse_rate_minor INTEGER CHECK (nurse_rate_minor >= 0);
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN visit_confirmed_at TEXT;
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN visit_address TEXT;
--> statement-breakpoint
ALTER TABLE care_quotes ADD COLUMN hourly_visit_id TEXT REFERENCES care_shifts(id);
--> statement-breakpoint
ALTER TABLE care_quotes ADD COLUMN response_token TEXT;
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN visit_details TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX care_one_open_hourly_visit ON care_shifts(request_id) WHERE booking_phase IN ('Awaiting quote','Confirmed') AND status<>'Cancelled';
