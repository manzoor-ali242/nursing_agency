ALTER TABLE care_requests ADD COLUMN city TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN patient_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN relationship TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN care_address TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN care_needs TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN nurse_invoice_at TEXT;
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN nurse_invoice_reference TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_shifts ADD COLUMN visit_summary TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE agency_access_grants (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('client','staff')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
