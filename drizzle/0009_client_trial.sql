CREATE TABLE agency_privileged_roles (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  role TEXT NOT NULL CHECK(role IN ('admin','accountant'))
);
--> statement-breakpoint
ALTER TABLE agency_access_grants RENAME TO legacy_access_grants;
--> statement-breakpoint
CREATE TABLE agency_access_grants (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('client','staff','admin','accountant')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
INSERT INTO agency_access_grants SELECT * FROM legacy_access_grants;
--> statement-breakpoint
DROP TABLE legacy_access_grants;
--> statement-breakpoint
CREATE TABLE owner_claim_attempts (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  attempts INTEGER NOT NULL,
  window_start TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN bank_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN bank_holder TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE nurse_applications ADD COLUMN bank_account TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE staff_requests (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK(kind IN ('Leave','Resignation')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Declined','Withdrawn')),
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT REFERENCES accounts(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX staff_requests_by_staff ON staff_requests(staff_id,status,start_date,end_date);
--> statement-breakpoint
CREATE UNIQUE INDEX single_open_resignation ON staff_requests(staff_id)
  WHERE kind='Resignation' AND status IN ('Pending','Approved');
--> statement-breakpoint
CREATE TABLE visit_updates (
  id TEXT PRIMARY KEY,
  shift_id TEXT NOT NULL REFERENCES care_shifts(id),
  staff_id TEXT NOT NULL REFERENCES accounts(id),
  occurred_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('Care note','Medication')),
  medicine TEXT NOT NULL DEFAULT '',
  dose TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  corrects TEXT UNIQUE REFERENCES visit_updates(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX visit_updates_by_shift ON visit_updates(shift_id,occurred_at DESC);
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN whatsapp_status TEXT NOT NULL DEFAULT 'Unavailable';
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN whatsapp_message_id TEXT;
--> statement-breakpoint
ALTER TABLE care_requests ADD COLUMN whatsapp_attempt_at TEXT;
--> statement-breakpoint
CREATE TABLE finance_record_history (
  number INTEGER PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES agency_records(id),
  edited_by TEXT REFERENCES accounts(id),
  previous_status TEXT,
  previous_detail TEXT,
  status TEXT NOT NULL,
  detail TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE INDEX finance_history_by_record ON finance_record_history(record_id,number DESC);
