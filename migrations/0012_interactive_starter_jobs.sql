-- Job identity is idempotency, not a second usage quota or provider lease.
CREATE TABLE IF NOT EXISTS interactive_starter_jobs (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id varchar NOT NULL REFERENCES interactive_items(id) ON DELETE CASCADE,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  input_hash text NOT NULL,
  locale text NOT NULL,
  guide_id varchar NOT NULL REFERENCES knowledge_documents(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'queued',
  attempt varchar NOT NULL,
  error text,
  error_status integer,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT interactive_starter_job_identity UNIQUE(user_id, item_id, input_hash, locale, guide_id)
);
