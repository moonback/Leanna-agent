import { call } from "@/services/ipc";
import type { Skill, SkillUsage, SkillUpdateStatus, PackageDependencyStatus, SkillReviewSummary } from "@/types/skills";
export const skills = {
 list: () => call<Skill[]>("skills_list"),
 get: (name: string) => call<Skill>("skills_get", { name }),
 selectFolder: () => call<string | null>("tools_select_folder"),
 readResource: (name: string, relativePath: string) => call<string>("skills_read_resource", { name, relativePath }),
 import: (sourcePath: string) => call<Skill>("skills_import", { sourcePath }),
 importZip: (archiveBytes: number[]) => call<Skill>("skills_import_zip", { archiveBytes }),
 remove: (name: string) => call<void>("skills_delete", { name }),
 setEnabled: (name: string, enabled: boolean) => call<Skill>("skills_set_enabled", { name, enabled }),
 importGithub: (repositoryUrl: string) => call<Skill>("skills_import_github", { repositoryUrl }),
 setPermissions: (name: string, permissions: string[]) => call<Skill>("skills_set_permissions", { name, permissions }),
 history: () => call<SkillUsage[]>("skills_history"),\n reviews: () => call<SkillReviewSummary[]>("skills_reviews"),\n saveReview: (name: string, rating: number, comment: string) => call<SkillReviewSummary>("skills_save_review", { name, rating, comment }),
 checkUpdates: () => call<SkillUpdateStatus[]>("skills_check_updates"),
 update: (name: string) => call<Skill>("skills_update", { name }),
 checkPackageDependencies: (name: string) => call<PackageDependencyStatus[]>("skills_check_package_dependencies", { name }),
 installPackageDependencies: (name: string) => call<PackageDependencyStatus[]>("skills_install_package_dependencies", { name }),
 create: (name: string, description: string, version: string, category: string, skillMd: string) => call<Skill>("skills_create", { name, description, version, category, skillMd }),
};
