import { call } from "@/services/ipc";

export type OrchestrationStrategy = "sequential" | "parallel" | "hybrid";
export type OrchestrationTaskInput = {
  id: string;
  title: string;
  instructions?: string;
  agentId?: string | null;
  dependsOn?: string[];
};
export type OrchestrationTask = OrchestrationTaskInput & {
  status: string;
  result: string | null;
  error: string | null;
  position?: number;
};
export type OrchestrationPlan = {
  id: string;
  objective: string;
  strategy: OrchestrationStrategy;
  status: string;
  tasks: OrchestrationTask[];
};

export const orchestrator = {
  createPlan: (input: { objective: string; strategy?: OrchestrationStrategy; tasks: OrchestrationTaskInput[] }) =>
    call<OrchestrationPlan>("orchestrator_create_plan", { input }),
  getPlan: (orchestrationId: string) =>
    call<OrchestrationPlan>("orchestrator_get_plan", { orchestrationId }),
  readyTasks: (orchestrationId: string) =>
    call<OrchestrationTask[]>("orchestrator_ready_tasks", { orchestrationId }),
  updateTask: (orchestrationId: string, taskId: string, status: string, result?: string | null, error?: string | null) =>
    call<void>("orchestrator_update_task", { orchestrationId, taskId, status, result: result ?? null, error: error ?? null }),
};
