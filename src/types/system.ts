/** Mirrors `commands::system::SystemStatus` (camelCase). */
export interface SystemStatus {
  appVersion: string;
  databasePath: string;
  databaseSizeBytes: number;
  schemaVersion: number | null;
  agentCount: number;
  username: string | null;
  os: string;
  arch: string;
}
