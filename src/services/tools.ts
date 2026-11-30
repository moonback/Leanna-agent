import {call} from "@/services/ipc";

export interface ToolDescriptor {
  id:string; name:string; description:string; parameters:unknown; permissions:string[];
  riskLevel:"low"|"medium"|"high"|"critical"; timeoutMs:number; enabled:boolean;
}
export interface ToolView {descriptor:ToolDescriptor;globalEnabled:boolean;agentEnabled:boolean;config:Record<string,unknown>}
export interface AgentToolPermissions {
  fsRead:boolean;fsWrite:boolean;fsCreate:boolean;fsModify:boolean;fsDelete:boolean;executeEnabled:boolean;networkEnabled:boolean;allowedDirs:string[];
  allowedDomains:string[];allowedMethods:string[];maxActions:number;maxIterations:number;timeoutSecs:number;budgetUsd:number;approvalMode:"manual"|"auto"|"deny"|"sensitive";
}
export interface ExplorerEntry {name:string;kind:"directory"|"file"|"other";size:number}
export interface ExplorerListing {path:string;entries:ExplorerEntry[];truncated:boolean}
export interface FilePreview {name:string;content:string;size:number;extension:string}
export const tools={
  list:(agentId:string|null)=>call<ToolView[]>("tools_list",{agentId}),
  getPermissions:(agentId:string)=>call<AgentToolPermissions>("tools_get_permissions",{agentId}),
  setRegistryEnabled:(toolId:string,enabled:boolean)=>call<void>("tools_set_registry_enabled",{toolId,enabled}),
  setAgentEnabled:(agentId:string,toolId:string,enabled:boolean)=>call<void>("tools_set_agent_enabled",{agentId,toolId,enabled}),
  setPermissions:(agentId:string,permissions:AgentToolPermissions)=>call<void>("tools_set_permissions",{agentId,permissions}),
  selectFolder:()=>call<string|null>("tools_select_folder"),
  explorerList:(agentId:string,path:string)=>call<ExplorerListing>("tools_explorer_list",{agentId,path}),
  explorerPreview:(agentId:string,path:string)=>call<FilePreview>("tools_explorer_preview",{agentId,path}),
};
