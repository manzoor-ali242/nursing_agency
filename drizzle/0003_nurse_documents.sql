ALTER TABLE nurse_applications ADD COLUMN document_submission_token TEXT;
--> statement-breakpoint

CREATE TABLE nurse_documents (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES nurse_applications(account_id),
  kind TEXT NOT NULL CHECK (kind IN ('photo','certificate','pnmc_card','cnic_front','cnic_back')),
  media_type TEXT NOT NULL CHECK (media_type IN ('image/jpeg','image/png','application/pdf')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 4194304),
  status TEXT NOT NULL DEFAULT 'Received' CHECK (status IN ('Received','Reviewed','Needs replacement')),
  added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  UNIQUE(account_id,kind)
);
