-- Split legacy filesystem write grants into explicit create and modify rights.
ALTER TABLE agent_permissions ADD COLUMN fs_create INTEGER NOT NULL DEFAULT 0 CHECK (fs_create IN (0, 1));
ALTER TABLE agent_permissions ADD COLUMN fs_modify INTEGER NOT NULL DEFAULT 0 CHECK (fs_modify IN (0, 1));
ALTER TABLE agent_permissions ADD COLUMN execute_enabled INTEGER NOT NULL DEFAULT 0 CHECK (execute_enabled IN (0, 1));

-- Preserve access that was explicitly granted before this migration.
UPDATE agent_permissions SET fs_create = fs_write, fs_modify = fs_write, fs_write = 0;
UPDATE agent_permissions
SET execute_enabled = 1
WHERE EXISTS (
  SELECT 1 FROM agent_tools
  WHERE agent_tools.agent_id = agent_permissions.agent_id
    AND agent_tools.policy = 'allowed'
);

-- Destructive file deletion is available only after explicit global activation.
INSERT INTO tool_registry(tool_id, enabled) VALUES ('file_deleter', 0);
