CREATE TABLE IF NOT EXISTS interactive_configurations (
  slug varchar PRIMARY KEY,
  status text NOT NULL DEFAULT 'published',
  audience text NOT NULL DEFAULT 'everyone',
  tenant_ids json NOT NULL DEFAULT '[]',
  featured boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  title text,
  description text,
  updated_at timestamp NOT NULL DEFAULT now(),
  updated_by varchar REFERENCES users(id) ON DELETE SET NULL
);
