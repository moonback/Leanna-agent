export interface TeamMember { agentId:string; agentName:string; role:string }
export interface AgentTeam { id:string; name:string; objective:string; members:TeamMember[] }
export interface TeamMemberInput { agentId:string; role:string }
export interface TeamInput { name:string; objective:string; members:TeamMemberInput[] }
