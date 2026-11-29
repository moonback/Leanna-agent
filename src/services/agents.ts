import {Channel} from "@tauri-apps/api/core";
import {call} from "@/services/ipc";
import type {Agent,AgentInput,AgentRun,RunEvent} from "@/types/agents";
export const agents={
 list:()=>call<Agent[]>("agents_list"),
 create:(input:AgentInput)=>call<Agent>("agents_create",{input}),
 update:(agentId:string,input:AgentInput)=>call<Agent>("agents_update",{agentId,input}),
 duplicate:(agentId:string)=>call<Agent>("agents_duplicate",{agentId}),
 remove:(agentId:string)=>call<void>("agents_delete",{agentId}),
 history:(agentId:string)=>call<AgentRun[]>("agents_history",{agentId}),
 pause:(runId:string)=>call<void>("agents_pause",{runId}),
 resume:(runId:string)=>call<void>("agents_resume",{runId}),
 stop:(runId:string)=>call<void>("agents_stop",{runId}),
 run:(agentId:string,mission:string,onEvent:(event:RunEvent)=>void)=>{
  const onEventChannel=new Channel<RunEvent>(); onEventChannel.onmessage=onEvent;
  return call<string>("agents_run",{agentId,mission,onEvent:onEventChannel});
 }
};
