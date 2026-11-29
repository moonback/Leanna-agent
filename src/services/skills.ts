import { call } from "@/services/ipc";
import type { Skill } from "@/types/skills";

export const skills = {
  list: () => call<Skill[]>("skills_list"),
  get: (name: string) => call<Skill>("skills_get", { name }),
  readResource: (name: string, relativePath: string) =>
    call<string>("skills_read_resource", { name, relativePath }),
};
