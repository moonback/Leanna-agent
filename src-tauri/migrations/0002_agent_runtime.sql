ALTER TABLE agents ADD COLUMN max_iterations INTEGER NOT NULL DEFAULT 5 CHECK (max_iterations BETWEEN 1 AND 50);
ALTER TABLE agents ADD COLUMN budget_usd REAL NOT NULL DEFAULT 1.0 CHECK (budget_usd >= 0);
UPDATE agents SET max_iterations = COALESCE((SELECT max_iterations FROM agent_permissions WHERE agent_permissions.agent_id = agents.id), 5);
UPDATE agents SET budget_usd = COALESCE((SELECT budget_usd FROM agent_permissions WHERE agent_permissions.agent_id = agents.id), 1.0);
