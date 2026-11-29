import {call} from "@/services/ipc";
import type {AgentTeam,TeamInput} from "@/types/teams";
export const teams={
 list:()=>call<AgentTeam[]>("teams_list"),
 create:(input:TeamInput)=>call<AgentTeam>("teams_create",{input}),
 remove:(teamId:string)=>call<void>("teams_delete",{teamId}),
};
