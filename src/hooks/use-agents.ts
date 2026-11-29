import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {agents} from "@/services/agents";
import type {AgentInput} from "@/types/agents";
const key=["agents"] as const;
export function useAgents(){return useQuery({queryKey:key,queryFn:agents.list,refetchInterval:5000});}
export function useAgentHistory(id:string|null){return useQuery({queryKey:["agent-history",id],queryFn:()=>agents.history(id!),enabled:!!id,refetchInterval:5000});}
export function useAgentMutations(){
 const qc=useQueryClient(); const refresh=()=>qc.invalidateQueries({queryKey:key});
 const create=useMutation({mutationFn:(v:AgentInput)=>agents.create(v),onSuccess:()=>{void refresh();toast.success("Agent créé")},onError:e=>toast.error("Création impossible",{description:String(e)})});
 const update=useMutation({mutationFn:(v:{id:string;input:AgentInput})=>agents.update(v.id,v.input),onSuccess:()=>{void refresh();toast.success("Agent enregistré")},onError:e=>toast.error("Enregistrement impossible",{description:String(e)})});
 const duplicate=useMutation({mutationFn:agents.duplicate,onSuccess:()=>{void refresh();toast.success("Agent dupliqué")},onError:e=>toast.error("Duplication impossible",{description:String(e)})});
 const remove=useMutation({mutationFn:agents.remove,onSuccess:()=>{void refresh();toast.success("Agent supprimé")},onError:e=>toast.error("Suppression impossible",{description:String(e)})});
 return {create,update,duplicate,remove};
}
