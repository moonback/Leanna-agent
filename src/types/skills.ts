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
  packageDependencies: PackageDependency[];
  permissions: string[];
  approvedPermissions: string[];
  enabled: boolean;
  sourceFormat: "openai" | "agent-skills" | "leanna";
  compatibilityWarnings: string[];
};

export type SkillUsage = { name: string; version: string; usedAt: string };


export type SkillUpdateStatus = {
  name: string;
  installedVersion: string;
  remoteVersion: string | null;
  updateAvailable: boolean;
  repositoryUrl: string;
  lastCheckedAt: string | null;
};

export type PackageDependency = {
  manager: "npm" | "pip";
  package: string;
};

export type PackageDependencyStatus = PackageDependency & {
  managerAvailable: boolean;
  installed: boolean;
};

export type SkillReview = {
  name: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
};

export type SkillReviewSummary = {
  name: string;
  averageRating: number;
  reviewCount: number;
  myReview: SkillReview | null;
};
