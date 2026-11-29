import {call} from "@/services/ipc";

export interface ToolDescriptor {
  id:string; name:string; description:string; parameters:unknown; permissions:string[];
  riskLevel:"low"|"medium"|"high"|"critical"; timeoutMs:number; enabled:boolean;
}
export interface ToolView {descriptor:ToolDescriptor;globalEnabled:boolean;agentEnabled:boolean;config:Record<string,unknown>}
export interface AgentToolPermissions {
  fsRead:boolean;fsWrite:boolean;fsDelete:boolean;networkEnabled:boolean;allowedDirs:string[];
  allowedDomains:string[];allowedMethods:string[];maxActions:number;maxIterations:number;timeoutSecs:number;budgetUsd:number;approvalMode:"manual"|"auto"|"deny";
}
export const tools={
  list:(agentId:string|null)=>call<ToolView[]>("tools_list",{agentId}),
  getPermissions:(agentId:string)=>call<AgentToolPermissions>("tools_get_permissions",{agentId}),
  setRegistryEnabled:(toolId:string,enabled:boolean)=>call<void>("tools_set_registry_enabled",{toolId,enabled}),
  setAgentEnabled:(agentId:string,toolId:string,enabled:boolean)=>call<void>("tools_set_agent_enabled",{agentId,toolId,enabled}),
  setPermissions:(agentId:string,permissions:AgentToolPermissions)=>call<void>("tools_set_permissions",{agentId,permissions}),
  selectFolder:()=>call<string|null>("tools_select_folder"),
};
