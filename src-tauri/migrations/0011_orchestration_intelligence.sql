-- Persist human-reviewable plan revisions and independent task verification.
ALTER TABLE orchestration_tasks ADD COLUMN verification_criteria TEXT NOT NULL DEFAULT '';
ALTER TABLE orchestration_tasks ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'not_required'
  CHECK(verification_status IN ('not_required','pending','verified','unverified'));
ALTER TABLE orchestration_tasks ADD COLUMN verification_result TEXT;

CREATE TABLE orchestration_plan_revisions (
  id TEXT PRIMARY KEY,
  orchestration_id TEXT NOT NULL REFERENCES orchestration_runs(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  rationale TEXT NOT NULL,
  proposal_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK(status IN ('proposed','applied','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  applied_at TEXT,
  UNIQUE(orchestration_id, revision_number)
);
CREATE INDEX idx_orchestration_revisions_run
  ON orchestration_plan_revisions(orchestration_id, revision_number);
