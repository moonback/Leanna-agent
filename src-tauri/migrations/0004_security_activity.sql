-- Phase 5: query indexes for approval inbox, audit filters and run timelines.
CREATE UNIQUE INDEX IF NOT EXISTS idx_approval_one_request_per_execution
    ON approval_requests(tool_execution_id) WHERE tool_execution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_run ON audit_logs(run_id, ts ASC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_risk ON audit_logs(risk_level, ts DESC);
CREATE INDEX IF NOT EXISTS idx_agent_messages_timeline ON agent_messages(run_id, seq ASC);
