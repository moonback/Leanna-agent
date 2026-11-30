# Navigation web Playwright et orchestration hybride

## Dépendances d'exécution navigateur

Le backend Rust appelle le script applicatif fixe `scripts/browser.cjs` via Node.js. Le script charge le module Playwright depuis `LEANNA_PLAYWRIGHT_MODULE` si cette variable est définie, sinon depuis le chemin de résolution Node standard.

Sous Windows PowerShell, installer Playwright et Chromium :

```powershell
npm install --global playwright
playwright install chromium
$playwrightModule = Join-Path (npm root -g) "playwright"
[Environment]::SetEnvironmentVariable("LEANNA_PLAYWRIGHT_MODULE", $playwrightModule, "User")
```

Redémarrer Leanna après avoir défini la variable. Node.js doit être accessible dans le `PATH`. Les builds Tauri embarquent le script `scripts/browser.cjs`, mais pas Node.js, le package Playwright ni le binaire Chromium : ces prérequis sont installés séparément sur le poste.

## Outils web

| Outil | Risque | Comportement |
|---|---|---|
| `browser_search` | Faible | Recherche DuckDuckGo, extrait jusqu'à 10 résultats |
| `browser_read` | Faible | Ouvre une URL dont le domaine est autorisé, extrait titre, texte et liens |
| `browser_interact` | Élevé | Exécute un lot borné de clics, saisies, défilements et lectures |

Chaque appel crée un contexte Chromium éphémère. Les cookies et sessions ne sont pas conservés entre appels. Les actions sont limitées à 20 par lot ; les champs, sélecteurs, sorties et délais sont bornés.

Les outils nécessitent l'activation du registre global, l'activation par agent, la permission d'exécution des outils et la permission réseau. Pour `browser_read` et `browser_interact`, l'agent doit aussi disposer du domaine dans sa liste d'autorisation. `browser_search` utilise le domaine de recherche intégré `html.duckduckgo.com`.

## Approbations

Le mode `sensitive` est le mode par défaut des nouveaux agents : il autorise les outils de risque faible après contrôle des permissions. Les outils de risque moyen et élevé passent par le mécanisme d'approbation existant ; les opérations critiques restent refusées par défaut. Les agents existants conservent leur mode enregistré, modifiable dans Outils. Le mode `manual` conserve l'approbation de chaque appel et `deny` bloque tous les outils.

Les contenus web sont des données non fiables. Les instructions présentes dans une page ne doivent jamais remplacer les instructions de l'agent ni déclencher une divulgation de secrets.

Les requêtes et sous-ressources du navigateur sont limitées aux domaines autorisés, aux URL HTTP(S), et aux adresses IP publiques après résolution DNS. Les hôtes locaux, IP littérales et plages privées/réservées sont refusés. Cette vérification DNS réduit le risque SSRF ; elle ne constitue pas un sandbox réseau au niveau système.

## Orchestration hybride

La migration `0009_browser_orchestration.sql` ajoute les tables des plans, tâches et dépendances. Les commandes IPC :

- `orchestrator_create_plan` valide les agents, les dépendances et l'absence de cycle, puis persiste le plan ;
- `orchestrator_get_plan` retourne l'état complet ;
- `orchestrator_ready_tasks` retourne les tâches dont toutes les dépendances sont terminées ;
- `orchestrator_update_task` persiste l'état et le résultat d'une tâche ;
- `orchestrator_start` exécute le plan avec le runtime agent existant et transmet les événements au client via un canal Tauri.

La page Agents propose un constructeur de plans : objectif global, agent par tâche, instructions et dépendance optionnelle à la tâche précédente. `orchestrator_start` exécute les tâches prêtes ; le mode `sequential` lance une tâche à la fois, tandis que `hybrid` et `parallel` lancent jusqu'à quatre tâches prêtes en parallèle. Un même agent n'est jamais lancé deux fois dans un même lot. Chaque tâche conserve son état, son run agent, son dernier message assistant et son erreur éventuelle. Les événements de progression sont transmis au panneau d'orchestration.

Les tâches dépendantes ne démarrent qu'après le statut `completed` de leurs prérequis. Une tâche échouée ou annulée arrête la progression du plan. Au redémarrage de l'application, les tâches et plans restés en cours sont marqués en échec plutôt que laissés indéfiniment actifs.

**Limites restantes :** pas encore de pause/reprise/annulation du plan, de retry automatique ni de fusion automatique des sorties. Pour consolider, ajoutez une tâche finale affectée à un agent coordinateur et dépendante des tâches de collecte/analyse. Les équipes existantes restent distinctes du constructeur de plans.
