import { Channel } from "@tauri-apps/api/core";
import { call } from "@/services/ipc";

export type OrchestrationStrategy = "sequential" | "parallel" | "hybrid";
export type OrchestrationTaskInput = {
  id: string;
  title: string;
  instructions?: string;
  agentId?: string | null;
  dependsOn?: string[];
  verificationCriteria?: string;
};
export type OrchestrationTask = OrchestrationTaskInput & {
  status: string;
  result: string | null;
  error: string | null;
  position?: number;
  verificationStatus?: "not_required" | "pending" | "verified" | "unverified";
  verificationResult?: string | null;
};
export type OrchestrationEvent =
  | { type: "taskStarted"; orchestrationId: string; taskId: string; agentId: string }
  | { type: "agentEvent"; orchestrationId: string; taskId: string; event: Record<string, unknown> }
  | { type: "taskFinished"; orchestrationId: string; taskId: string; status: string; runId: string | null; result: string | null; error: string | null }
  | { type: "planFinished"; orchestrationId: string; status: string };
export type OrchestrationPlan = {
  id: string;
  objective: string;
  strategy: OrchestrationStrategy;
  status: string;
  tasks: OrchestrationTask[];
  teamId?: string | null;
};
export type RevisionTask = { id: string; title: string; instructions: string; agentId: string | null; dependsOn: string[]; verificationCriteria: string };
export type RevisionProposal = { id: string; revisionNumber: number; rationale: string; proposal: { rationale: string; tasks: RevisionTask[] }; status: string };

export const orchestrator = {
  createPlan: (input: { objective: string; strategy?: OrchestrationStrategy; teamId?: string | null; tasks: OrchestrationTaskInput[] }) =>
    call<OrchestrationPlan>("orchestrator_create_plan", { input }),
  getPlan: (orchestrationId: string) =>
    call<OrchestrationPlan>("orchestrator_get_plan", { orchestrationId }),
  readyTasks: (orchestrationId: string) =>
    call<OrchestrationTask[]>("orchestrator_ready_tasks", { orchestrationId }),
  updateTask: (orchestrationId: string, taskId: string, status: string, result?: string | null, error?: string | null) =>
    call<void>("orchestrator_update_task", { orchestrationId, taskId, status, result: result ?? null, error: error ?? null }),
  setVerificationCriteria: (orchestrationId: string, taskId: string, criteria: string) =>
    call<void>("orchestrator_set_verification_criteria", { orchestrationId, taskId, criteria }),
  verifyTask: (orchestrationId: string, taskId: string) =>
    call<{ status: "verified" | "unverified"; findings: string }>("orchestrator_verify_task", { orchestrationId, taskId }),
  proposeRevision: (orchestrationId: string) =>
    call<RevisionProposal>("orchestrator_propose_revision", { orchestrationId }),
  applyRevision: (revisionId: string) =>
    call<void>("orchestrator_apply_revision", { revisionId }),
  start: (orchestrationId: string, onEvent: (event: OrchestrationEvent) => void) => {
    const onEventChannel = new Channel<OrchestrationEvent>();
    onEventChannel.onmessage = onEvent;
    return call<OrchestrationPlan>("orchestrator_start", { orchestrationId, onEvent: onEventChannel });
  },
};
