CREATE TABLE IF NOT EXISTS subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK(state IN ('pending','confirmed','unsubscribed')),
  consent_version TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  unsubscribed_at INTEGER,
  verify_hash TEXT UNIQUE,
  verify_expires_at INTEGER,
  next_request_at INTEGER NOT NULL,
  provider_message_id TEXT,
  CHECK (length(email) <= 254)
);
CREATE INDEX IF NOT EXISTS subscribers_state ON subscribers(state, confirmed_at);
CREATE TABLE IF NOT EXISTS rate_limits (
  scope TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
