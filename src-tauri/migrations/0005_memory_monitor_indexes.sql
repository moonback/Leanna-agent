-- Phase 6: optimize per-agent memory lookup and live monitoring queries.
CREATE INDEX IF NOT EXISTS idx_memory_entries_run ON memory_entries(run_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_memory_entries_key ON memory_entries(agent_id, key) WHERE key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tool_executions_status ON tool_executions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_records_model ON usage_records(model_id, created_at DESC);

INSERT OR IGNORE INTO application_settings(key, value) VALUES
  ('appearance.theme', '"system"'),
  ('general.language', '"fr"'),
  ('notifications.enabled', 'true'),
  ('network.policy', '"allowlist"'),
  ('permissions.defaults', '{"fsRead":false,"fsWrite":false,"fsDelete":false,"networkEnabled":false,"approvalMode":"manual"}');
