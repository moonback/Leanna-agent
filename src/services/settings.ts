import {call} from "@/services/ipc";

export interface PermissionDefaults {
  fsRead:boolean;fsWrite:boolean;fsDelete:boolean;networkEnabled:boolean;
  approvalMode:"manual"|"auto"|"deny";
}
export interface AppSettings {
  "appearance.theme":"dark"|"light";
  "general.language":"fr"|"en";
  "notifications.enabled":boolean;
  "network.policy":"allowlist"|"disabled";
  "permissions.defaults":PermissionDefaults;
  "voice.enabled":boolean;
  "voice.system_prompt":string;
}

export const DEFAULT_VOICE_SYSTEM_PROMPT = "Tu es Leanna, l'assistante vocale de l'application Leanna. Réponds en français, naturellement et brièvement. Tu peux consulter les agents, démarrer une mission et lire leur historique uniquement via les outils fournis. Avant de démarrer une mission, assure-toi que l'utilisateur a clairement demandé son lancement et que l'agent ainsi que la mission sont identifiés. Ne prétends jamais qu'une mission est terminée si son statut ne le confirme pas. Ne lance aucune mission sans demande explicite.";
export interface BackupInfo {fileName:string;sizeBytes:number;createdAtUnix:number}
export const settings = {
  get:()=>call<Partial<AppSettings>>("settings_get"),
  set:(key:keyof AppSettings,value:AppSettings[keyof AppSettings])=>call<void>("settings_set",{key,value}),
  backups:()=>call<BackupInfo[]>("database_backup_list"),
  createBackup:()=>call<BackupInfo>("database_backup_create"),
};
