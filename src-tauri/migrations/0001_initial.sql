-- Leanna initial schema.
-- Conventions: TEXT ids (UUID v4), timestamps are ISO-8601 UTC strings, booleans are 0/1.
-- No secret (API key, token) may ever be stored in this database.
-- Foreign keys are enabled per connection by the application (PRAGMA foreign_keys=ON).

CREATE TABLE agents (
    id              TEXT PRIMARY KEY NOT NULL,
    name            TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    description     TEXT NOT NULL DEFAULT '',
    system_prompt   TEXT NOT NULL DEFAULT '',
    model_id        TEXT NOT NULL,
    temperature     REAL NOT NULL DEFAULT 0.7 CHECK (temperature BETWEEN 0 AND 2),
    max_tokens      INTEGER NOT NULL DEFAULT 4096 CHECK (max_tokens > 0),
    timeout_secs    INTEGER NOT NULL DEFAULT 300 CHECK (timeout_secs > 0),
    status          TEXT NOT NULL DEFAULT 'idle'
                    CHECK (status IN ('idle', 'running', 'paused', 'error', 'disabled')),
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_run_at     TEXT
);

-- One row per agent. Default values are deny-by-default.
CREATE TABLE agent_permissions (
    agent_id              TEXT PRIMARY KEY NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    fs_read               INTEGER NOT NULL DEFAULT 0 CHECK (fs_read IN (0, 1)),
    fs_write              INTEGER NOT NULL DEFAULT 0 CHECK (fs_write IN (0, 1)),
    fs_delete             INTEGER NOT NULL DEFAULT 0 CHECK (fs_delete IN (0, 1)),
    allowed_dirs          TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allowed_dirs)),
    network_enabled       INTEGER NOT NULL DEFAULT 0 CHECK (network_enabled IN (0, 1)),
    allowed_domains       TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(allowed_domains)),
    allowed_http_methods  TEXT NOT NULL DEFAULT '["GET"]' CHECK (json_valid(allowed_http_methods)),
    max_actions           INTEGER NOT NULL DEFAULT 50 CHECK (max_actions > 0),
    max_iterations        INTEGER NOT NULL DEFAULT 10 CHECK (max_iterations > 0),
    timeout_secs          INTEGER NOT NULL DEFAULT 300 CHECK (timeout_secs > 0),
    budget_usd            REAL NOT NULL DEFAULT 1.0 CHECK (budget_usd >= 0),
    approval_mode         TEXT NOT NULL DEFAULT 'manual'
                          CHECK (approval_mode IN ('auto', 'manual', 'deny')),
    updated_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE agent_tools (
    agent_id    TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    tool_id     TEXT NOT NULL,
    policy      TEXT NOT NULL DEFAULT 'allowed' CHECK (policy IN ('allowed', 'denied')),
    config      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(config)),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (agent_id, tool_id)
);

CREATE TABLE agent_runs (
    id                 TEXT PRIMARY KEY NOT NULL,
    agent_id           TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    mission            TEXT NOT NULL,
    model_id           TEXT NOT NULL,
    status             TEXT NOT NULL DEFAULT 'queued'
                       CHECK (status IN ('queued', 'running', 'paused', 'awaiting_approval',
                                         'completed', 'failed', 'cancelled')),
    iterations         INTEGER NOT NULL DEFAULT 0 CHECK (iterations >= 0),
    prompt_tokens      INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
    completion_tokens  INTEGER NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
    cost_usd           REAL NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
    error              TEXT,
    started_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    finished_at        TEXT
);
CREATE INDEX idx_agent_runs_agent ON agent_runs(agent_id, started_at DESC);
CREATE INDEX idx_agent_runs_status ON agent_runs(status);

CREATE TABLE agent_messages (
    id            TEXT PRIMARY KEY NOT NULL,
    run_id        TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    seq           INTEGER NOT NULL CHECK (seq >= 0),
    role          TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
    content       TEXT NOT NULL DEFAULT '',
    tool_call_id  TEXT,
    tool_calls    TEXT CHECK (tool_calls IS NULL OR json_valid(tool_calls)),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (run_id, seq)
);

CREATE TABLE tool_executions (
    id           TEXT PRIMARY KEY NOT NULL,
    run_id       TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    tool_id      TEXT NOT NULL,
    arguments    TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(arguments)),
    risk_level   TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'awaiting_approval', 'approved', 'rejected',
                                   'denied', 'running', 'succeeded', 'failed')),
    result       TEXT CHECK (result IS NULL OR json_valid(result)),
    error        TEXT,
    duration_ms  INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    finished_at  TEXT
);
CREATE INDEX idx_tool_executions_run ON tool_executions(run_id, created_at);

-- An approval is bound to one exact action: tool + canonical params (params_hash = SHA-256).
CREATE TABLE approval_requests (
    id                 TEXT PRIMARY KEY NOT NULL,
    run_id             TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
    agent_id           TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    tool_execution_id  TEXT REFERENCES tool_executions(id) ON DELETE CASCADE,
    tool_id            TEXT NOT NULL,
    action             TEXT NOT NULL,
    params             TEXT NOT NULL CHECK (json_valid(params)),
    params_hash        TEXT NOT NULL,
    affected_paths     TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(affected_paths)),
    risk_level         TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    reason             TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'revoked')),
    created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    decided_at         TEXT
);
CREATE INDEX idx_approval_requests_status ON approval_requests(status, created_at);

-- Audit rows outlive the agent they mention, hence no foreign key on agent_id/run_id.
CREATE TABLE audit_logs (
    id          TEXT PRIMARY KEY NOT NULL,
    ts          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    agent_id    TEXT,
    run_id      TEXT,
    event_type  TEXT NOT NULL,
    outcome     TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'denied', 'info')),
    risk_level  TEXT CHECK (risk_level IS NULL OR risk_level IN ('low', 'medium', 'high', 'critical')),
    metadata    TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata))
);
CREATE INDEX idx_audit_logs_ts ON audit_logs(ts DESC);
CREATE INDEX idx_audit_logs_agent ON audit_logs(agent_id, ts DESC);
CREATE INDEX idx_audit_logs_type ON audit_logs(event_type, ts DESC);

CREATE TABLE model_preferences (
    model_id     TEXT PRIMARY KEY NOT NULL,
    is_favorite  INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
    is_default   INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_model_preferences_single_default
    ON model_preferences(is_default) WHERE is_default = 1;

CREATE TABLE usage_records (
    id                 TEXT PRIMARY KEY NOT NULL,
    run_id             TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
    agent_id           TEXT,
    model_id           TEXT NOT NULL,
    prompt_tokens      INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
    completion_tokens  INTEGER NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
    -- NULL when OpenRouter did not report a cost and pricing was unknown.
    cost_usd           REAL CHECK (cost_usd IS NULL OR cost_usd >= 0),
    created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_usage_records_created ON usage_records(created_at);
CREATE INDEX idx_usage_records_agent ON usage_records(agent_id, created_at);

-- Memory is scoped to one agent; cross-agent access must be granted explicitly by the runtime.
CREATE TABLE memory_entries (
    id          TEXT PRIMARY KEY NOT NULL,
    agent_id    TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('conversation', 'mission', 'persistent', 'structured')),
    key         TEXT,
    content     TEXT NOT NULL,
    run_id      TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_memory_entries_agent ON memory_entries(agent_id, kind, updated_at DESC);

CREATE TABLE application_settings (
    key         TEXT PRIMARY KEY NOT NULL,
    value       TEXT NOT NULL CHECK (json_valid(value)),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
