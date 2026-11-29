import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {tools} from "@/services/tools";
import type {AgentToolPermissions} from "@/services/tools";
export function useTools(agentId:string|null){
 const qc=useQueryClient();
 const list=useQuery({queryKey:["tools",agentId],queryFn:()=>tools.list(agentId),refetchInterval:5000});
 const permissions=useQuery({queryKey:["tool-permissions",agentId],queryFn:()=>tools.getPermissions(agentId!),enabled:!!agentId});
 const refresh=()=>{void qc.invalidateQueries({queryKey:["tools"]});void qc.invalidateQueries({queryKey:["tool-permissions",agentId]});};
 const globalToggle=useMutation({mutationFn:(v:{id:string;enabled:boolean})=>tools.setRegistryEnabled(v.id,v.enabled),onSuccess:refresh,onError:e=>toast.error("Activation globale impossible",{description:String(e)})});
 const agentToggle=useMutation({mutationFn:(v:{id:string;enabled:boolean})=>tools.setAgentEnabled(agentId!,v.id,v.enabled),onSuccess:refresh,onError:e=>toast.error("Activation pour l'agent impossible",{description:String(e)})});
 const savePermissions=useMutation({mutationFn:(v:AgentToolPermissions)=>tools.setPermissions(agentId!,v),onSuccess:()=>{refresh();toast.success("Permissions enregistrées")},onError:e=>toast.error("Enregistrement impossible",{description:String(e)})});
 return {list,permissions,globalToggle,agentToggle,savePermissions};
}
