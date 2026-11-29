export type Skill = {
  name: string;
  description: string;
  path: string;
  skillMd: string;
  resources: string[];
  managed: boolean;
  version: string;
  category: string;
  dependencies: string[];
  missingDependencies: string[];
  enabled: boolean;
};
