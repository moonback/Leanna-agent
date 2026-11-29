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

export interface RecentRun {
  id: string;
  agentId: string;
  agentName: string;
  mission: string;
  modelId: string;
  status: string;
  iterations: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  startedAt: string;
  finishedAt: string | null;
}

export interface DashboardSummary {
  activeAgents: number;
  completedRuns: number;
  failedRuns: number;
  runningRuns: number;
  totalExecutionMs: number;
  recentRuns: RecentRun[];
}
