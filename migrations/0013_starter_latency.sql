-- Nullable so existing usage records and other AI operations are unchanged.
ALTER TABLE ai_usage_log ADD COLUMN IF NOT EXISTS starter_timing json;
