CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client','staff')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE TABLE owner_access (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  account_id TEXT NOT NULL REFERENCES accounts(id)
);
--> statement-breakpoint

CREATE TABLE care_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  area TEXT NOT NULL,
  service TEXT NOT NULL,
  timing TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New','Contacted','Scheduled','Completed','Closed')),
  internal_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE INDEX requests_by_account ON care_requests(account_id, created_at DESC);
--> statement-breakpoint

CREATE TABLE client_reviews (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  reviewer TEXT NOT NULL,
  staff TEXT NOT NULL,
  patient TEXT NOT NULL,
  address TEXT NOT NULL,
  review_date TEXT NOT NULL,
  signature TEXT NOT NULL,
  checks TEXT NOT NULL,
  remarks TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New','Reviewed','Follow-up','Resolved')),
  internal_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE INDEX reviews_by_account ON client_reviews(account_id, created_at DESC);
--> statement-breakpoint

CREATE TABLE agency_records (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT NOT NULL,
  staff_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE INDEX records_by_module ON agency_records(module, created_at DESC);
--> statement-breakpoint

CREATE INDEX records_by_staff ON agency_records(staff_email, module, created_at DESC);
