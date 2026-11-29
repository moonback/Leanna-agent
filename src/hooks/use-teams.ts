import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {toast} from "sonner";
import {teams} from "@/services/teams";
import type {TeamInput} from "@/types/teams";
const key=["teams"] as const;
export function useTeams(){return useQuery({queryKey:key,queryFn:teams.list});}
export function useTeamMutations(){
 const qc=useQueryClient();
 const refresh=()=>qc.invalidateQueries({queryKey:key});
 const create=useMutation({mutationFn:(input:TeamInput)=>teams.create(input),onSuccess:()=>{void refresh();toast.success("Équipe créée");},onError:e=>toast.error("Création de l'équipe impossible",{description:String(e)})});
 const remove=useMutation({mutationFn:teams.remove,onSuccess:()=>{void refresh();toast.success("Équipe supprimée");},onError:e=>toast.error("Suppression de l'équipe impossible",{description:String(e)})});
 return {create,remove};
}
