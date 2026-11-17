-- Additive only. No existing tables or assessment data are changed.
CREATE TABLE IF NOT EXISTS finops_jb_sessions (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp NOT NULL,
  answers json NOT NULL,
  decisions_owned_count integer NOT NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  email text,
  company text,
  consent boolean NOT NULL,
  delivery_key varchar(64) NOT NULL UNIQUE,
  CONSTRAINT finops_jb_consent_required CHECK (consent = true),
  CONSTRAINT finops_jb_owned_range CHECK (decisions_owned_count BETWEEN 0 AND 6)
);
CREATE INDEX IF NOT EXISTS idx_finops_jb_created ON finops_jb_sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_finops_jb_email_created ON finops_jb_sessions(email, created_at);
