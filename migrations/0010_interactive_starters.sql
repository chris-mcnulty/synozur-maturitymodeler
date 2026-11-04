-- Additive only. Requires the Automation Router interactive_items table.
ALTER TABLE knowledge_documents ADD COLUMN IF NOT EXISTS interactive_slug text;
ALTER TABLE knowledge_documents ADD COLUMN IF NOT EXISTS content text;
ALTER TABLE knowledge_documents ADD COLUMN IF NOT EXISTS version_label text;

CREATE TABLE IF NOT EXISTS interactive_grounding (
  slug text PRIMARY KEY,
  document_id varchar REFERENCES knowledge_documents(id) ON DELETE RESTRICT,
  activated_by varchar REFERENCES users(id) ON DELETE SET NULL,
  activated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interactive_starter_plans (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id varchar NOT NULL REFERENCES interactive_items(id) ON DELETE CASCADE,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guide_id varchar NOT NULL REFERENCES knowledge_documents(id) ON DELETE RESTRICT,
  guide_version text NOT NULL,
  input_hash text NOT NULL,
  locale text NOT NULL,
  content json NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interactive_starter_item_idx ON interactive_starter_plans(user_id, item_id);
