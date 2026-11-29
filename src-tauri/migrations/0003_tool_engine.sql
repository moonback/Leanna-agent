CREATE TABLE tool_registry (
    tool_id TEXT PRIMARY KEY NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO tool_registry(tool_id,enabled) VALUES
 ('file_reader',1),('file_writer',1),('directory_listing',1),('text_search',1),
 ('calculator',1),('date_time',1),('http_request',1);
