CREATE TABLE admin_password_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  expires_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX admin_password_session_expiry ON admin_password_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE admin_password_attempts (
  scope TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 1,
  window_start TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
