CREATE TABLE scheduled_missions (
 id TEXT PRIMARY KEY NOT NULL,
 agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
 mission TEXT NOT NULL CHECK(length(trim(mission)) BETWEEN 1 AND 100000),
 scheduled_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','running','completed','failed','cancelled')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 started_at TEXT,
 finished_at TEXT,
 run_id TEXT REFERENCES agent_runs(id) ON DELETE SET NULL
);
CREATE INDEX idx_scheduled_missions_due ON scheduled_missions(status, scheduled_at);
