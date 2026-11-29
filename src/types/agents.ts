export interface Agent {
 id:string; name:string; description:string; systemPrompt:string; modelId:string; temperature:number;
 maxTokens:number; timeoutSecs:number; maxIterations:number; budgetUsd:number; status:string;
}
export type AgentInput=Omit<Agent,"id"|"status">;
export interface AgentRun {id:string;mission:string;modelId:string;status:string;iterations:number;promptTokens:number;completionTokens:number;costUsd:number;error:string|null;startedAt:string;finishedAt:string|null}
export type RunEvent =
 | {type:"step";runId:string;step:number;status:string;message:string}
 | {type:"delta";runId:string;text:string}
 | {type:"usage";runId:string;promptTokens:number;completionTokens:number;costUsd:number}
 | {type:"finished";runId:string;status:string;costUsd:number;error:string|null};
