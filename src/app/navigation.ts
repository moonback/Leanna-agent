import {
  Activity,
  Bot,
  Brain,
  Cpu,
  LayoutDashboard,
  MessageSquare,
  Gauge,
  GitBranch,
  Settings,
  ShieldCheck,
  Wrench,
  BookOpen,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Development phase that delivers the page's functionality (spec §17). */
  phase: number;
  /** What the phase will deliver, shown honestly until it ships. */
  planned?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    path: "/",
    label: "Tableau de bord",
    description: "Vue d'ensemble du runtime et des exécutions",
    icon: LayoutDashboard,
    phase: 1,
  },
  {
    path: "/chat",
    label: "Chat",
    description: "Discussion avec Leanna et lancement de missions d’agents",
    icon: MessageSquare,
    phase: 1,
  },
  {
    path: "/agents",
    label: "Agents",
    description: "Créer, configurer et exécuter des agents IA",
    icon: Bot,
    phase: 3,
  },
  {
    path: "/models",
    label: "Modèles",
    description: "Catalogue OpenRouter et modèle par défaut",
    icon: Cpu,
    phase: 2,
    planned: [
      "Clé API stockée dans le Windows Credential Manager",
      "Catalogue de modèles récupéré dynamiquement depuis OpenRouter",
      "Recherche, filtres, favoris, prix et longueur de contexte",
    ],
  },
  {
    path: "/skills",
    label: "Skills",
    description: "Importer et gérer les compétences spécialisées",
    icon: BookOpen,
    phase: 4,
  },
  {
    path: "/tools",
    label: "Outils",
    description: "Registre centralisé des outils d'agents",
    icon: Wrench,
    phase: 4,
  },
  {
    path: "/security",
    label: "Sécurité",
    description: "Permissions, approbations et arrêt d'urgence",
    icon: ShieldCheck,
    phase: 5,
  },
  {
    path: "/activity",
    label: "Activité",
    description: "Journal d'audit et suivi des exécutions",
    icon: Activity,
    phase: 5,
  },
  {
    path: "/planning",
    label: "Planification",
    description: "Graphe des étapes, dépendances et blocages des missions",
    icon: GitBranch,
    phase: 6,
  },
  {
    path: "/monitor",
    label: "Suivi d’exécution",
    description: "Suivi en temps réel des missions et des coûts",
    icon: Gauge,
    phase: 6,
  },
  {
    path: "/memory",
    label: "Mémoire",
    description: "Mémoire locale isolée par agent",
    icon: Brain,
    phase: 6,
  },
  {
    path: "/settings",
    label: "Paramètres",
    description: "Préférences, stockage et informations techniques",
    icon: Settings,
    phase: 1,
  },
];

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) =>
    item.path === "/" ? pathname === "/" : pathname.startsWith(item.path),
  );
}
