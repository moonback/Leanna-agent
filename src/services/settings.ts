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
}
export interface BackupInfo {fileName:string;sizeBytes:number;createdAtUnix:number}
export const settings = {
  get:()=>call<Partial<AppSettings>>("settings_get"),
  set:(key:keyof AppSettings,value:AppSettings[keyof AppSettings])=>call<void>("settings_set",{key,value}),
  backups:()=>call<BackupInfo[]>("database_backup_list"),
  createBackup:()=>call<BackupInfo>("database_backup_create"),
};
