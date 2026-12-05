CREATE TABLE care_rates (
  service TEXT PRIMARY KEY,
  unit TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  note TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL CHECK (published IN (0,1))
);
--> statement-breakpoint

CREATE TABLE care_quotes (
  request_id TEXT PRIMARY KEY REFERENCES care_requests(id),
  items TEXT NOT NULL,
  total_minor INTEGER NOT NULL CHECK (total_minor > 0),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('Shared','Accepted','Declined')),
  revision INTEGER NOT NULL DEFAULT 1,
  shared_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  response_method TEXT,
  responded_at TEXT
);
--> statement-breakpoint

CREATE TABLE care_shifts (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES care_requests(id),
  staff_id TEXT NOT NULL REFERENCES accounts(id),
  nurse_name TEXT NOT NULL,
  qualification TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL CHECK (ends_at > starts_at),
  pay_minor INTEGER NOT NULL CHECK (pay_minor >= 0),
  instructions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled','Completed','Cancelled')),
  attendance_status TEXT NOT NULL DEFAULT 'Not sent' CHECK (attendance_status IN ('Not sent','Sent','Checked in','Submitted','Returned','Approved')),
  check_in_at TEXT,
  check_out_at TEXT,
  attendance_method TEXT,
  staff_note TEXT NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  approved_at TEXT,
  paid_at TEXT,
  pay_reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE INDEX care_shifts_by_request ON care_shifts(request_id, starts_at);
--> statement-breakpoint

CREATE INDEX care_shifts_by_staff ON care_shifts(staff_id, starts_at, ends_at);
--> statement-breakpoint

CREATE INDEX care_shifts_by_attendance ON care_shifts(attendance_status, starts_at);
--> statement-breakpoint

CREATE TABLE care_invoices (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL REFERENCES care_requests(id),
  quote_revision INTEGER NOT NULL,
  billed_to TEXT NOT NULL,
  billing_area TEXT NOT NULL,
  items TEXT NOT NULL,
  total_minor INTEGER NOT NULL CHECK (total_minor > 0),
  note TEXT NOT NULL DEFAULT '',
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_date TEXT NOT NULL,
  voided_at TEXT,
  void_reason TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint

CREATE UNIQUE INDEX active_invoice_per_request ON care_invoices(request_id) WHERE voided_at IS NULL;
--> statement-breakpoint

CREATE INDEX care_invoices_by_request ON care_invoices(request_id, number DESC);
--> statement-breakpoint

CREATE TABLE care_payments (
  id TEXT PRIMARY KEY,
  invoice_number INTEGER NOT NULL REFERENCES care_invoices(number),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  paid_date TEXT NOT NULL,
  method TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reversed_at TEXT,
  reversal_reason TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint

CREATE INDEX payments_by_care_invoice ON care_payments(invoice_number, paid_date);
