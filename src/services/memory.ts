import {call} from "@/services/ipc";

export type MemoryKind = "conversation" | "mission" | "persistent" | "structured";
export interface MemoryEntry {
  id:string; agentId:string; kind:MemoryKind; key:string|null; content:string;
  runId:string|null; createdAt:string; updatedAt:string;
}
export interface MemoryInput {kind:MemoryKind;key:string|null;content:string;runId:string|null}
export const memory = {
  list:(agentId:string,kind?:MemoryKind)=>call<MemoryEntry[]>("memory_list",{agentId,kind:kind??null,limit:500}),
  search:(agentId:string,query:string,kind?:MemoryKind)=>call<MemoryEntry[]>("memory_search",{agentId,query,kind:kind??null,limit:200}),
  create:(agentId:string,input:MemoryInput)=>call<MemoryEntry>("memory_create",{agentId,input}),
  update:(agentId:string,memoryId:string,input:MemoryInput)=>call<MemoryEntry>("memory_update",{agentId,memoryId,input}),
  remove:(agentId:string,memoryId:string)=>call<void>("memory_delete",{agentId,memoryId}),
};
