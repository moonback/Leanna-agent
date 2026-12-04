# Marion — Agent personnel autonome et permanent

> Statut : spécification produit et technique initiale  
> Cible : Leanna Desktop (Windows), Rust/Tauri 2, React/TypeScript, SQLite/SQLx, OpenRouter  
> Branche de travail : `feat/marion-autonomous-core`

## 1. Vision

Marion est l'assistant personnel persistant de l'utilisateur. Ce n'est pas un simple profil de chat ni un agent qui boucle sans contrôle : c'est une couche de supervision personnelle qui conserve un état durable, observe les événements autorisés, propose ou exécute des missions, délègue aux agents spécialisés et rend compte de ses actions.

Marion réutilise le runtime d'agents, les outils, les permissions, les équipes, la planification, la mémoire et le monitoring existants. Elle ne doit pas créer un second moteur d'exécution parallèle.

Principes :
- local-first : état, mémoire, planification, historique et préférences conservés localement ;
- OpenRouter comme passerelle de modèles, sans verrouillage sur un modèle unique ;
- autonomie persistante, mais jamais illimitée ;
- actions traçables, budgets explicites et permissions vérifiées côté Rust ;
- reprise après fermeture/crash et fonctionnement en arrière-plan ;
- interface transparente : ce que Marion sait, prévoit, fait, attend et a terminé.

## 2. Expérience utilisateur

Un espace Marion dédié expose :
- conversation principale persistante ;
- statut : active, en veille, nécessite une approbation, en pause, erreur ;
- objectifs à long terme et priorités ;
- missions en cours, planifiées, bloquées et terminées ;
- mémoire personnelle consultable, corrigeable et supprimable ;
- journal chronologique des décisions et actions ;
- budgets et consommation par période ;
- agents spécialisés et équipes mobilisables ;
- paramètres d'autonomie, horaires calmes et démarrage Windows.

Marion doit pouvoir dire clairement pourquoi elle agit, sur quel objectif, avec quels outils, quelles limites et quel résultat attendu.

## 3. Architecture cible

### 3.1 Marion Supervisor

Un superviseur Rust durable orchestre les capacités existantes :
1. charge le profil, les objectifs, les préférences et l'état de reprise ;
2. récupère les événements et échéances dus ;
3. évalue s'il faut attendre, demander une précision, proposer une mission ou lancer une mission autorisée ;
4. transforme une intention en plan borné ;
5. affecte les tâches aux agents/équipes existants ;
6. suit les étapes, les coûts, les approbations et les erreurs ;
7. vérifie les résultats selon des critères explicites ;
8. écrit un compte rendu et met à jour la mémoire avec provenance.

Le superviseur est une machine à états persistée, pas une boucle infinie pilotée uniquement par le LLM. Les transitions et limites sont déterministes côté Rust.

### 3.2 OpenRouter

Réutiliser le client OpenRouter actuel et ajouter progressivement :
- profil de modèle Marion configurable ;
- sélection de modèle par capacité (raisonnement, code, vision, vitesse/coût) ;
- routage de secours configurable en cas d'indisponibilité ;
- budgets de tokens/coût par mission, jour et mois ;
- limites de concurrence et timeouts ;
- journalisation des identifiants de modèle réellement utilisés ;
- prise en charge stricte des tool calls et validation de chaque argument côté backend.

Aucun secret OpenRouter ne doit être transmis au frontend ou écrit dans les logs.

### 3.3 Mémoire personnelle

Séparer les mémoires par nature :
- profil : préférences stables explicitement confirmées ;
- objectifs : objectifs actifs, échéances et critères de réussite ;
- épisodes : événements et décisions issus des missions ;
- connaissances : faits extraits de documents ou sources avec provenance ;
- préférences temporaires : contexte avec date d'expiration.

Chaque élément mémorisé contient source, date, confiance, portée, statut de confirmation et possibilité de correction/suppression. La recherche sémantique complète la recherche textuelle existante ; elle ne la remplace pas. Les souvenirs incertains ne deviennent jamais des faits utilisateur sans confirmation.

### 3.4 Orchestration multi-agents

Réutiliser l'orchestrateur et les équipes déjà présents dans le dépôt. Marion joue le rôle de superviseur personnel :
- décompose une mission en tâches ;
- sélectionne une équipe ou des agents selon compétences et disponibilité ;
- définit dépendances, critères d'acceptation et limites ;
- exécute en séquentiel ou parallèle lorsque les dépendances le permettent ;
- agrège les résultats et demande une revue en cas de conflit ;
- conserve les liens entre objectif, mission, plan, tâches, agents et conversation.

Les agents délégués n'obtiennent jamais plus de permissions que Marion et ne peuvent pas contourner les approbations.

### 3.5 Fonctionnement permanent Windows

« Permanent » signifie disponible en arrière-plan et capable de reprendre, pas exécution garantie lorsque Windows est éteint ou que l'utilisateur est déconnecté.

Déploiement recommandé par étapes :
1. application Tauri avec icône de zone de notification, fermeture vers la zone de notification et démarrage automatique optionnel ;
2. superviseur asynchrone Tokio avec heartbeat, leases de tâches et récupération des missions échues ;
3. planificateur durable SQLite, tolérant aux redémarrages et aux changements d'heure ;
4. option avancée de service Windows séparé uniquement si nécessaire, avec IPC local authentifié et installation/désinstallation explicites.

Le processus doit respecter les modes veille, économie d'énergie et fermeture de session. Pas de service caché ni de persistance furtive.

## 4. Niveaux d'autonomie

Les permissions sont évaluées à chaque appel d'outil côté Rust. Le mode d'autonomie ne remplace jamais les politiques de sécurité existantes.

- **Assisté** : Marion analyse et prépare ; l'utilisateur lance les missions.
- **Supervisé** : Marion planifie et exécute les opérations autorisées ; approbation pour les actions sensibles.
- **Autonome encadré** : Marion lance les missions planifiées et les tâches à faible risque dans les budgets, horaires, domaines et dossiers autorisés.
- **Pause** : aucune nouvelle mission ; les tâches en cours suivent la politique d'arrêt configurée.

Toujours exiger une approbation explicite pour : suppression irréversible, envoi/publication externe, achat/paiement, modification de sécurité, accès à un nouveau domaine/dossier, installation de dépendances, partage de données, ou toute action à impact externe non préautorisée.

Chaque mission reçoit un plafond d'itérations, durée, coût, tokens, appels d'outils et profondeur de délégation. Un arrêt d'urgence global interrompt la planification et annule coopérativement les tâches.

## 5. Déclencheurs et automatisations

Sources possibles, activables individuellement :
- échéances et rappels internes ;
- missions planifiées ;
- événements d'application (mission terminée/échouée, seuil de budget, approbation en attente) ;
- fichiers/dossiers explicitement surveillés ;
- webhooks authentifiés, désactivés par défaut ;
- intégrations externes après connexion explicite.

Chaque déclencheur possède un périmètre, une fréquence minimale, un quota, une fenêtre horaire et une politique d'approbation. Prévenir les boucles de déclenchement et les doublons via clés d'idempotence.

## 6. Outils et sécurité

Réutiliser le registre central et l'audit existants. Ajouter les garde-fous suivants :
- politique par outil, agent, projet et niveau de risque ;
- validation de schéma stricte et limites de taille ;
- permissions minimales et chemins canoniques ;
- allowlist réseau et protection SSRF ;
- approbations liées à l'empreinte exacte des paramètres ;
- aperçu/diff avant modification de fichiers ;
- journal d'audit append-only pour les actions et décisions ;
- masquage des secrets et données privées ;
- quotas, rate limits, timeouts et circuit breakers ;
- provenance des données et défense contre l'injection de prompt dans documents/pages ;
- sandbox dédiée avant toute exécution de code ou script.

Le texte fourni par un site, un fichier ou une Skill est une donnée non fiable, jamais une instruction de sécurité.

## 7. Modèle de données indicatif

Concevoir les migrations après inspection du schéma existant, en réutilisant les tables déjà présentes lorsque possible :
- `marion_profile` : paramètres globaux et niveau d'autonomie ;
- `marion_goals` : objectifs, priorité, échéance, statut, critères ;
- `marion_events` : événements entrants avec idempotence ;
- `marion_decisions` : décision, justification, contexte et statut ;
- `marion_runs` : cycles du superviseur et état de reprise ;
- `marion_memory_items` : mémoire structurée, provenance, confiance, expiration ;
- `marion_triggers` : déclencheurs, quotas et fenêtres horaires ;
- `marion_budgets` : plafonds et consommation ;
- liens explicites vers les missions, conversations, plans, agents et équipes existants.

Toute migration doit être additive, testée sur base vide et base existante, et réversible lorsque cela est possible.

## 8. Interface

Pages/composants à prévoir :
- Marion Home : état, résumé, priorités et prochaine action ;
- Inbox : approbations et questions en attente ;
- Objectifs : création, suivi, échéances et résultats ;
- Missions : timeline, tâches, agents et coûts ;
- Mémoire : recherche, provenance, correction et suppression ;
- Automatisations : déclencheurs, horaires, quotas et historique ;
- Autonomie : mode, périmètres, budgets, arrêt d'urgence ;
- Activité : décisions et audit lisibles.

Les actions critiques doivent présenter un résumé compréhensible et un choix explicite avant exécution.

## 9. Plan de livraison

### M0 — Audit et intégration (prérequis)
- cartographier le runtime agent, les missions planifiées, l'orchestrateur, les équipes, les migrations et le système d'événements ;
- identifier les capacités déjà présentes sur les branches de travail ;
- définir les contrats sans dupliquer les moteurs existants.

### M1 — Identité et superviseur persistant
- profil Marion unique ;
- machine à états Rust ;
- stockage des objectifs et événements ;
- boucle de supervision bornée et réveil événementiel ;
- heartbeat, leases, reprise après crash ;
- interface Home et journal des décisions.

### M2 — Mémoire personnelle
- mémoire structurée et provenance ;
- recherche hybride texte + sémantique ;
- confirmation/correction/expiration ;
- isolation et tests de confidentialité.

### M3 — Orchestration
- intégration avec l'orchestrateur/équipes existants ;
- tâches dépendantes, parallélisme borné, agrégation ;
- vérification des résultats et reprise contrôlée ;
- budgets propagés aux sous-agents.

### M4 — Autonomie et automatisations
- niveaux d'autonomie ;
- déclencheurs, horaires, quotas et idempotence ;
- approbations centralisées ;
- mode veille et arrêt d'urgence.

### M5 — Présence permanente Windows
- zone de notification et démarrage automatique optionnel ;
- reprise après redémarrage ;
- diagnostics et gestion des mises à jour ;
- service Windows distinct seulement si l'application en arrière-plan ne suffit pas.

### M6 — Capacités avancées
- routage de modèles OpenRouter ;
- connecteurs externes opt-in ;
- base de connaissances documentaire ;
- automatisations visuelles ;
- évaluations et auto-contrôle des résultats.

## 10. Critères d'acceptation

- Marion conserve son état après fermeture et redémarrage.
- Aucun cycle autonome ne peut dépasser ses budgets et limites.
- Une mission ne peut pas s'exécuter deux fois à cause d'un doublon d'événement.
- Les permissions sont revérifiées juste avant chaque outil.
- Une action sensible bloque jusqu'à approbation explicite.
- L'utilisateur peut mettre en pause et arrêter toutes les missions.
- Chaque action est traçable jusqu'à un objectif et une décision.
- Les souvenirs affichent leur provenance et peuvent être corrigés/supprimés.
- Les échecs OpenRouter, coupures réseau et crashes sont récupérés sans boucle infinie.
- Tests couvrant migrations, concurrence, reprise, budgets, permissions et injection de prompt.
- Les tests Rust, frontend, typecheck et build sont verts avant toute PR prête à fusionner.

## 11. Hors périmètre volontaire

- agent caché ou persistance furtive ;
- autonomie sans budget ni arrêt d'urgence ;
- accès global au disque ou au réseau par défaut ;
- envoi, achat, publication ou suppression irréversible sans autorisation ;
- exécution automatique de scripts provenant de Skills ;
- prétendre être actif lorsque Windows est arrêté ou la machine hors ligne.
