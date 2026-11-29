import {call} from "@/services/ipc";

export interface ActiveExecution {
  runId:string;agentId:string;agentName:string;mission:string;modelId:string;status:string;
  currentStep:string;elapsedMs:number;aiCalls:number;iterations:number;promptTokens:number;completionTokens:number;costUsd:number;startedAt:string;
  pendingApprovals:number;toolCalls:number;latestTool:string|null;latestError:string|null;
}
export interface MonitorSnapshot {active:ActiveExecution[];pendingApprovals:number;recentErrors:number}
export interface UsageAggregate {groupKey:string;requests:number;promptTokens:number;completionTokens:number;costUsd:number}
export const monitor = {
  snapshot:()=>call<MonitorSnapshot>("monitor_snapshot"),
  usage:(groupBy:"agent"|"model"|"day",fromDate?:string,toDate?:string)=>
    call<UsageAggregate[]>("monitor_usage",{groupBy,fromDate:fromDate??null,toDate:toDate??null}),
};
