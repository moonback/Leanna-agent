-- Attach orchestration plans to an existing organizational team.
-- Existing plans remain unassigned (team_id NULL).
ALTER TABLE orchestration_runs ADD COLUMN team_id TEXT REFERENCES agent_teams(id) ON DELETE SET NULL;
CREATE INDEX idx_orchestration_runs_team ON orchestration_runs(team_id);
