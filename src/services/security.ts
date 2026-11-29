import { call } from "@/services/ipc";

export interface Approval {
  id:string; runId:string; agentId:string; agentName:string; toolId:string; action:string;
  params:unknown; paramsHash:string; affectedPaths:string[]; riskLevel:"low"|"medium"|"high"|"critical";
  reason:string; createdAt:string;
}
export interface AuditEvent {
  id:string; timestamp:string; agentId:string|null; runId:string|null; eventType:string;
  outcome:string; riskLevel:string|null; metadata:unknown;
}
export interface ActivityFilters {agentId:string|null;fromDate:string|null;toDate:string|null;eventType:string|null;riskLevel:string|null;outcome:string|null}
export const security={
 pending:()=>call<Approval[]>("security_pending_approvals"),
 approve:(approvalId:string)=>call<unknown>("security_approve_once",{approvalId}),
 reject:(approvalId:string)=>call<void>("security_reject",{approvalId}),
 revoke:(approvalId:string)=>call<void>("security_revoke_permissions",{approvalId}),
 stopAll:()=>call<number>("security_stop_all"),
 activity:(filters:ActivityFilters)=>call<AuditEvent[]>("security_activity",{...filters,limit:500}),
 timeline:(runId:string)=>call<Array<{id:string;sequence:number;role:string;content:string;toolCalls:string|null;toolCallId:string|null;timestamp:string}>>("security_run_timeline",{runId}),
};
