CREATE TABLE nurse_applications (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  area TEXT NOT NULL,
  qualification TEXT NOT NULL,
  experience INTEGER NOT NULL CHECK (experience BETWEEN 0 AND 65),
  specialties TEXT NOT NULL DEFAULT '',
  registration TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Declined')),
  internal_note TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE INDEX nurse_applications_by_status ON nurse_applications(status, updated_at DESC);
