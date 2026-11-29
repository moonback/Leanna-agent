import {
  Activity,
  Bot,
  Brain,
  Cpu,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Wrench,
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
    label: "Dashboard",
    description: "Vue d'ensemble du runtime et des exécutions",
    icon: LayoutDashboard,
    phase: 1,
  },
  {
    path: "/agents",
    label: "Agents",
    description: "Créer, configurer et exécuter des agents IA",
    icon: Bot,
    phase: 3,
    planned: [
      "Création, modification, duplication et suppression d'agents",
      "Instructions système, modèle, température, limites et timeout",
      "Lancement de missions, arrêt, pause et historique d'exécution",
    ],
  },
  {
    path: "/models",
    label: "Models",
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
    path: "/tools",
    label: "Tools",
    description: "Registre centralisé des outils d'agents",
    icon: Wrench,
    phase: 4,
    planned: [
      "File Reader, File Writer, Directory Listing, Text Search",
      "Calculator, Date & Time, HTTP Request (politique réseau explicite)",
      "Schémas JSON, niveaux de risque, timeouts et activation par outil",
    ],
  },
  {
    path: "/security",
    label: "Security",
    description: "Permissions, approbations et arrêt d'urgence",
    icon: ShieldCheck,
    phase: 5,
    planned: [
      "Permissions par agent : fichiers, réseau, outils, budget, itérations",
      "Approbations liées à une action et des paramètres précis",
      "Bouton STOP ALL et isolation des processus (Job Objects)",
    ],
  },
  {
    path: "/activity",
    label: "Activity",
    description: "Journal d'audit et suivi des exécutions",
    icon: Activity,
    phase: 5,
    planned: [
      "Journal d'audit persistant dans SQLite (sans aucun secret)",
      "Filtres par agent, date, type, niveau de risque et résultat",
      "Timeline détaillée des missions en temps réel",
    ],
  },
  {
    path: "/memory",
    label: "Memory",
    description: "Mémoire locale isolée par agent",
    icon: Brain,
    phase: 6,
    planned: [
      "Mémoire de conversation, de mission et persistante",
      "Consultation, recherche, modification et suppression",
      "Isolation stricte par agent (pas de mémoire vectorielle dans le MVP)",
    ],
  },
  {
    path: "/settings",
    label: "Settings",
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
