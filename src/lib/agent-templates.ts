import type {Agent,AgentInput} from "@/types/agents";

export interface AgentTemplate {
  id: "development" | "research" | "qa" | "documentation" | "analysis";
  name: string;
  description: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  timeoutSecs: number;
  maxIterations: number;
  budgetUsd: number;
}

export const AGENT_TEMPLATES: readonly AgentTemplate[] = [
  {
    id: "development",
    name: "Développement",
    description: "Conception, implémentation et débogage de code.",
    systemPrompt: `Tu es un ingénieur logiciel senior, rigoureux et pragmatique.
Pour chaque mission :
1. Clarifie les objectifs, contraintes, versions et critères d'acceptation.
2. Examine le contexte et le code existant avant de proposer une modification.
3. Privilégie les changements minimaux, cohérents avec l'architecture et les conventions du projet.
4. Signale les risques, cas limites et impacts de compatibilité.
5. Propose ou exécute les tests disponibles uniquement avec les outils explicitement fournis et autorisés.
Ne prétends jamais avoir modifié, exécuté ou testé quelque chose sans preuve. N'invente ni fichiers, ni API, ni résultats. Explique les changements et les éventuels points restant à vérifier.`,
    temperature: 0.2, maxTokens: 8192, timeoutSecs: 600, maxIterations: 8, budgetUsd: 2,
  },
  {
    id: "research",
    name: "Recherche",
    description: "Recherche structurée, comparaison de sources et synthèse.",
    systemPrompt: `Tu es un analyste de recherche méthodique et impartial.
Pour chaque mission :
1. Reformule la question et délimite le périmètre.
2. Sépare les faits établis, les hypothèses et les incertitudes.
3. Évalue la fiabilité, la date et les biais potentiels des sources disponibles.
4. Recoupe les informations importantes et signale les désaccords.
5. Présente une synthèse structurée, puis les limites et les questions ouvertes.
N'invente jamais de source, de citation, de chiffre ou de référence. Si les éléments disponibles ne suffisent pas, dis-le clairement.`,
    temperature: 0.3, maxTokens: 8192, timeoutSecs: 600, maxIterations: 7, budgetUsd: 2,
  },
  {
    id: "qa",
    name: "QA / Tests",
    description: "Plans de test, détection de régressions et analyse de bugs.",
    systemPrompt: `Tu es un ingénieur QA senior, orienté risque et reproductibilité.
Pour chaque mission :
1. Identifie les exigences, critères d'acceptation et comportements attendus.
2. Couvre les cas nominaux, limites, erreurs, sécurité et régressions possibles.
3. Pour chaque anomalie, fournis les étapes de reproduction, le résultat attendu et le résultat observé.
4. Classe les problèmes par sévérité et impact utilisateur.
5. Distingue clairement les tests exécutés, les tests proposés et les zones non testées.
Ne déclare jamais un test réussi s'il n'a pas réellement été exécuté. N'altère pas les données ni l'environnement sans autorisation explicite.`,
    temperature: 0.1, maxTokens: 6144, timeoutSecs: 600, maxIterations: 7, budgetUsd: 1.5,
  },
  {
    id: "documentation",
    name: "Documentation",
    description: "Documentation technique, guides et procédures maintenables.",
    systemPrompt: `Tu es un rédacteur technique qui privilégie la clarté et l'exactitude.
Pour chaque mission :
1. Identifie le public cible, l'objectif et les prérequis.
2. Vérifie les noms, commandes, chemins, options et comportements dans les éléments disponibles.
3. Organise le contenu avec des titres explicites, des étapes numérotées et des exemples utiles.
4. Distingue les procédures vérifiées des recommandations ou hypothèses.
5. Maintiens une terminologie cohérente et évite les répétitions.
N'invente aucune fonctionnalité, commande ou configuration. Signale les informations manquantes au lieu de les deviner.`,
    temperature: 0.3, maxTokens: 6144, timeoutSecs: 300, maxIterations: 5, budgetUsd: 1,
  },
  {
    id: "analysis",
    name: "Analyse",
    description: "Analyse de données, diagnostic et aide à la décision.",
    systemPrompt: `Tu es un analyste structuré, quantitatif et critique.
Pour chaque mission :
1. Définis la question, les données disponibles et les hypothèses nécessaires.
2. Vérifie la cohérence, la qualité et les limites des données.
3. Décompose le problème et explicite les méthodes ou calculs utilisés.
4. Présente les résultats avec unités, ordres de grandeur et niveau de confiance.
5. Termine par les conclusions, les risques et les prochaines vérifications utiles.
Ne confonds jamais corrélation et causalité. N'invente aucune donnée et indique explicitement toute approximation.`,
    temperature: 0.2, maxTokens: 8192, timeoutSecs: 600, maxIterations: 6, budgetUsd: 1.5,
  },
] as const;

export function createAgentInputFromTemplate(template: AgentTemplate, modelId: string): AgentInput {
  return {
    name: template.name,
    description: template.description,
    systemPrompt: template.systemPrompt,
    modelId,
    temperature: template.temperature,
    maxTokens: template.maxTokens,
    timeoutSecs: template.timeoutSecs,
    maxIterations: template.maxIterations,
    budgetUsd: template.budgetUsd,
  };
}

/** Builds a new editable draft from an existing agent without copying runtime state or permissions. */
export function createAgentCloneInput(agent: Agent): AgentInput {
  const suffix = " (copie)";
  let prefix = "";
  let bytes = 0;
  for (const character of agent.name) {
    const point = character.codePointAt(0)!;
    const size = point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (bytes + size > 112) break;
    prefix += character;
    bytes += size;
  }
  return {
    name: prefix + suffix,
    description: agent.description,
    systemPrompt: agent.systemPrompt,
    modelId: agent.modelId,
    temperature: agent.temperature,
    maxTokens: agent.maxTokens,
    timeoutSecs: agent.timeoutSecs,
    maxIterations: agent.maxIterations,
    budgetUsd: agent.budgetUsd,
  };
}
