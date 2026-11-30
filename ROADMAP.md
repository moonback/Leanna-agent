# Roadmap Leanna

Dernière mise à jour : 2026-11-30

## État d'avancement

**Les phases applicatives 1 à 6 sont intégrées dans `master`. La plateforme Skills a également terminé ses phases 1 à 5 : socle de gestion, import ZIP, mises à jour des sources GitHub, dépendances déclaratives, compatibilité d'import Agent Skills/OpenAI-Codex et évaluations locales. La Phase 7 applicative reste en cours.**

| Phase | Domaine | État |
|---|---|---|
| 1 | Foundation : application desktop, architecture, SQLite, navigation et socle de sécurité | Terminée |
| 2 | OpenRouter : configuration de la clé, catalogue de modèles et chat en streaming | Terminée |
| 3 | Agent Runtime : CRUD agents, exécution, streaming, limites, reprise et arrêt | Terminée |
| 4 | Tool Engine : registre d'outils, validation, permissions, risques et exécution contrôlée | Terminée |
| 5 | Security : approbations, révocation, permissions, limites et STOP ALL | Terminée |
| 6 | Memory & Monitor : mémoire locale, suivi d'exécution, statistiques et paramètres | Terminée |
| 7 | Stabilisation, internationalisation complète, performances et préparation de release | En cours |

## Chat Workspace — livraison intégrée

La première tranche du Chat Workspace est intégrée à `master` via la **PR #34**, squash-merge `130570c` (30 novembre 2026). Elle apporte :

- route dédiée `/chat` et navigation entre plusieurs conversations ;
- brouillons et historiques isolés par conversation, avec stockage versionné `localStorage` et migration non destructive de l'ancien historique ;
- création, renommage, suppression avec confirmation, recherche dans les titres/messages, tri et date d'activité ;
- rendu Markdown sûr des réponses assistant, tableaux, coloration légère des blocs de code et actions de copie ;
- restauration et persistance tolérantes aux erreurs de stockage.

**Validation Windows rapportée avant fusion :** `pnpm typecheck` réussi ; `pnpm test` réussi (**77 tests, 0 échec, 9 fichiers**) ; `pnpm build` réussi (**2 478 modules transformés**). Le build conserve un avertissement Vite non bloquant sur le bundle principal (580,71 kB, seuil indicatif 500 kB). Ces résultats correspondent au dernier commit validé de la PR avant fusion ; ils ne constituent pas une nouvelle exécution sur `master` après fusion.

La feuille de route détaillée et les travaux restants du chat sont suivis dans [roadmap-chat.md](roadmap-chat.md). La Phase 0 conserve deux validations de bout en bout à compléter : automatisation des wrappers IPC depuis une WebView Tauri et scénario manuel complet de fermeture/redémarrage de l'application Windows.


## Plateforme Skills — feuille de route dédiée

Les étapes ci-dessous suivent l'évolution de la plateforme Skills indépendamment des phases applicatives 1 à 7.

| Étape | Domaine | État |
|---|---|---|
| 1 | Socle Skills : découverte, activation, ressources, gestion locale et interface | Terminée |
| 2 | Import ZIP sécurisé | Terminée |
| 3 | Sources distantes GitHub, vérification et mise à jour des Skills | Terminée |
| 4 | Déclaration, vérification et installation contrôlée des dépendances npm/pip | Terminée |
| 5 | Import des formats Agent Skills/OpenAI-Codex et évaluations locales (notes/commentaires) | Terminée |
| 6 | Publication et distribution de Skills | À planifier |
| 7 | Catalogue / marketplace de Skills, découverte et partage | À planifier |

### Détail des étapes Skills livrées

- **Étape 1 — Socle** : découverte de `.leanna/skills/` et du dossier local de configuration, lecture du manifeste `SKILL.md`, activation à la demande, ressources, interface de gestion et validation des chemins.
- **Étape 2 — Import ZIP** : limites de taille et de profondeur, refus des chemins traversants, liens symboliques et fichiers spéciaux, extraction temporaire puis installation atomique.
- **Étape 3 — Mises à jour** : suivi des sources GitHub, comparaison des versions/révisions, vérification depuis la page Skills et remplacement avec sauvegarde/rollback. Les Skills GitHub installés avant l'activation du suivi doivent être réimportés pour être suivis.
- **Étape 4 — Dépendances** : déclaration `packages` dans le frontmatter, prise en charge npm et pip, vérification et installation explicites avec restrictions de sécurité. L'installation de dépendances n'est pas un sandbox et les scripts des Skills ne sont pas exécutés automatiquement.
- **Étape 5 — Formats et évaluations** : détection des métadonnées `agents/openai.yaml`, import des Skills Agent Skills/OpenAI-Codex et signalement des intégrations non prises en charge ; note de 1 à 5 et commentaire conservés localement, avec une évaluation par Skill et par installation.

### Prochaines évolutions Skills

1. Définir et implémenter un mécanisme de publication/versionnement des Skills, avec provenance et contrôles de confiance.
2. Concevoir un catalogue de découverte et de distribution, puis préciser les règles de soumission, de modération et de mise à jour.
3. Étudier le partage et les évaluations communautaires. Les notes actuelles restent strictement locales et ne sont ni publiées ni synchronisées.
4. Ajouter des tests d'intégration et une documentation utilisateur pour les parcours de publication et de distribution avant de déclarer ces étapes terminées.

## Détail des phases livrées

### Phase 1 — Foundation
- Socle Tauri/React/Rust et configuration desktop.
- Base SQLite et migrations.
- Navigation et structure de l'application.
- Socle de sécurité et accès backend via IPC.

### Phase 2 — OpenRouter
- Configuration et vérification de la clé API.
- Catalogue de modèles.
- Communication avec OpenRouter et streaming des réponses.

### Phase 3 — Agent Runtime
- Gestion CRUD des agents.
- Exécution des missions avec streaming.
- Limites de temps, d'itérations et de budget.
- Retry, pause, reprise et arrêt.
- Persistance et dashboard.

### Phase 4 — Tool Engine
- Registre central des outils et validation JSON Schema.
- Permissions et classification des risques.
- Exécution avec timeout et intégration des tool calls.
- Outils fichiers, recherche, calculatrice, date/heure et HTTP avec contrôles réseau.

### Phase 5 — Security
- Approbations manuelles persistées et autorisations ponctuelles liées aux paramètres.
- Acceptation, rejet et révocation des approbations.
- Refus des opérations critiques et arrêt global coopératif.
- Permissions par agent, limites et journal d'activité.

### Phase 6 — Memory & Monitor
- Mémoire locale de conversation, de mission et persistante, isolée par agent.
- Recherche textuelle et gestion CRUD des entrées mémoire.
- Enregistrement des missions, réponses assistant et résultats d'outils.
- Execution Monitor : états, étapes, durée, itérations, appels IA/outils, tokens, coûts et erreurs.
- Statistiques par agent, modèle et jour, avec filtres de dates.
- Paramètres de thème, langue, notifications, politique réseau et permissions par défaut.
- Sauvegarde SQLite et consultation des sauvegardes.

## Phase 7 — Stabilisation et préparation de release (en cours)

### Travaux réalisés sur la branche
- Dictionnaire français/anglais partagé et prise en compte du paramètre de langue dans la navigation, la recherche, les états d'erreur, le tableau de bord et plusieurs écrans.
- Chargement différé des pages principales afin de produire des chunks par route.
- Correction des déclencheurs CI : validation sur `master`, pull requests vers `master` et branche Phase 7.
- Ajout d'un workflow de packaging Windows NSIS et de publication GitHub Release sur les tags `v*`.
- Ajout d'un test d'interface pour vérifier la langue anglaise dans les paramètres.

### Fonctionnalité livrée — accès aux dossiers locaux par agent
- Sélecteur natif Windows depuis la page Outils pour choisir un dossier existant.
- Liste d'autorisation distincte pour chaque agent, avec possibilité de retirer un dossier.
- Les permissions de lecture et d'écriture restent indépendantes et doivent être activées explicitement.
- Contrôles Rust existants réutilisés pour vérifier les chemins, les canonicaliser et refuser les liens symboliques/jonctions hors périmètre.
- La sélection d'un dossier ne suffit pas à autoriser la lecture ou l'écriture : configurer aussi les cases de permissions correspondantes et enregistrer les changements.

### Fonctionnalités agents — PR #11

- **Duplication d'agents** : création d'un nouveau brouillon modifiable prérempli avec la description, le prompt système, le modèle et les limites d'exécution de l'agent source. Le nom reçoit le suffixe « (copie) ».
- Les permissions et dossiers autorisés ne sont volontairement pas clonés afin de ne pas répliquer des privilèges sans contrôle.
- **Équipes d'agents** : création et persistance d'équipes avec nom, objectif partagé, membres sélectionnés et rôle configurable pour chaque membre.
- Migration SQLite `0006_agent_teams.sql`, commandes Rust, services/hooks frontend et interface de gestion.
- Les équipes restent organisationnelles : l'orchestration et l'exécution coordonnée de missions multi-agents sont toujours au backlog (fonctionnalité 14).

### Reste à faire
1. Terminer la traduction de tous les libellés, formulaires, notifications et états des écrans secondaires.
2. Exécuter `pnpm typecheck`, `pnpm test`, `pnpm build`, `cargo check` et `cargo test` sur la branche ; mesurer les tailles des chunks après découpage.
3. Vérifier le workflow CI sur Windows et le workflow de release avec un tag de préversion.
4. Vérifier le packaging NSIS, la signature éventuelle, les notes de version et le parcours d'installation/mise à jour.
5. Tester la restauration réelle des sauvegardes et compléter les scénarios d'intégration et de récupération.

## Limites connues

- La mémoire vectorielle n'est pas implémentée ; la recherche mémoire actuelle est textuelle.
- Le réglage de langue est disponible, mais la traduction complète de toutes les pages en anglais reste à terminer.
- Le build frontend a signalé un chunk JavaScript supérieur au seuil indicatif Vite de 500 kB ; une optimisation du découpage peut réduire le chargement initial.

## Backlog de stabilisation

Les priorités suivantes sont suivies dans le cadre de la Phase 7 ; elles ne sont pas considérées comme terminées avant validation.

1. **Internationalisation complète** : finaliser les traductions et vérifier le changement de langue dans toutes les pages.
2. **Performance frontend** : analyser les bundles, mettre en place du code splitting lorsque pertinent et réduire le poids du chargement initial.
3. **Fiabilité des sauvegardes** : vérifier le cycle complet création, restauration et gestion des erreurs.
4. **Durcissement et qualité** : compléter les tests d'intégration des parcours agent → outil → approbation → mémoire, et documenter les scénarios de récupération.
5. **Préparation de release** : définir la version, les artefacts Windows, la procédure de mise à jour et les notes de version.

## Règles de suivi

- Une phase est considérée terminée lorsque son code est intégré à master et que ses vérifications sont documentées.
- Les fonctionnalités non implémentées doivent rester identifiées comme telles ; ne pas présenter une capacité prévue comme disponible.
- Toute évolution SQLite doit utiliser une nouvelle migration.
- Les changements touchant aux outils, au réseau ou aux permissions doivent préserver le refus par défaut et être testés.


## Backlog produit — 50 fonctionnalités et améliorations proposées

> **Statut général : backlog proposé.** Les éléments explicitement marqués comme livrés sont disponibles dans `master` ; les autres restent à planifier ou à valider.

### A. Expérience utilisateur et ergonomie

1. **Centre de notifications** : regrouper les alertes des agents, demandes d'approbation, erreurs et tâches terminées.
2. **Recherche globale** : rechercher simultanément dans les agents, conversations, missions, outils et mémoires. Livrée dans `master` (PR #12).
3. **Raccourcis clavier personnalisables** : démarrer, arrêter, rechercher et naviguer sans souris.
4. **Tableau de bord personnalisable** : déplacer, masquer et redimensionner les widgets.
5. **Thèmes avancés** : proposer plusieurs palettes, un thème système et des réglages de contraste.
6. **Historique des conversations amélioré** : création, renommage, suppression confirmée, recherche dans les titres/messages, tri et date d'activité livrés via le Chat Workspace (PR #34) ; favoris, archivage et filtres avancés restent à faire.
7. **Export des données** : exporter conversations, missions, journaux et paramètres en formats courants.
8. **Assistant de première configuration** : guider la configuration du fournisseur IA, du modèle, des permissions et du premier agent.
9. **Command palette** : lancer rapidement une action ou ouvrir une page depuis une palette de commandes.
10. **Accessibilité** : navigation clavier complète, libellés accessibles, focus visible et prise en charge des lecteurs d'écran.

### B. Agents et orchestration

11. **Agents spécialisés prêts à l'emploi** : Livré dans master (PR #10) — modèles préconfigurés pour développement, recherche, QA, documentation et analyse.
12. **Duplication et modèles d'agents** : disponible dans le produit ; les permissions et dossiers autorisés ne sont pas clonés.
13. **Équipes d'agents** : création et gestion des équipes disponibles ; l'orchestration multi-agent automatique reste à développer.
14. **Orchestrateur multi-agents** : répartir une mission entre plusieurs agents et agréger leurs résultats.
15. **Dépendances entre tâches** : définir un ordre d'exécution et des conditions de démarrage.
16. **Planification visuelle des missions** : afficher les étapes, dépendances, blocages et progression sous forme de graphe.
17. **Tâches récurrentes** : programmer des missions selon un calendrier avec activation/désactivation.
18. **File d'attente des missions** : priorités, exécution séquentielle ou parallèle et gestion des tâches en attente.
19. **Reprise après fermeture** : restaurer l'état des missions interrompues et proposer une reprise contrôlée.
20. **Évaluation des résultats** : permettre à un agent évaluateur de vérifier un livrable selon des critères définis.

### C. Outils, fichiers et environnement

21. **Explorateur de fichiers intégré** : implémenté sur `feat/file-explorer-operation-permissions` ; navigation limitée aux dossiers autorisés, aperçu UTF-8 des formats texte pris en charge (256 Kio max), liens symboliques/jonctions ignorés.
22. **Permissions par opération** : implémenté sur `feat/file-explorer-operation-permissions` ; droits indépendants de lecture, création, modification, suppression et exécution des outils, avec migration des droits historiques.
23. **Approbations granulaires** : autoriser une action, un outil ou un dossier pour une durée et un périmètre définis.
24. **Historique des modifications de fichiers** : enregistrer les changements réalisés par les agents et faciliter leur annulation.
25. **Prévisualisation des changements** : afficher un diff avant toute écriture ou suppression de fichier.
26. **Mode bac à sable** : exécuter les tâches compatibles dans un environnement isolé et limité.
27. **Terminal contrôlé** : proposer une exécution de commandes avec liste d'autorisation, limites et approbation.
28. **Gestion des projets** : associer dossiers, agents, conversations, consignes et missions à un projet.
29. **Surveillance des dossiers** : détecter les changements dans les dossiers autorisés et déclencher des actions configurées.
30. **Gestion des pièces jointes** : importer, classer et référencer les fichiers dans les conversations et missions.

### D. Mémoire, connaissances et recherche

31. **Recherche sémantique** : ajouter des embeddings et une recherche vectorielle en complément de la recherche textuelle.
32. **Base de connaissances par projet** : indexer des documents autorisés et les rendre consultables avec citations internes.
33. **Mémoire avec expiration** : définir une durée de conservation et des règles d'expiration par catégorie.
34. **Contrôle de la mémoire** : permettre de consulter, corriger, fusionner et supprimer les informations mémorisées.
35. **Sources et provenance** : conserver l'origine, la date et le contexte des éléments de mémoire.
36. **Import de connaissances** : indexer des dossiers documentaires et formats courants avec suivi de progression.
37. **Détection des doublons** : repérer les mémoires et documents redondants avant leur enregistrement.
38. **Partage contrôlé de mémoire** : permettre à plusieurs agents d'accéder à une base commune avec des droits explicites.

### E. Modèles, intégrations et automatisations

39. **Gestion multi-fournisseurs IA** : configurer plusieurs fournisseurs et basculer entre eux selon des règles.
40. **Routage intelligent des modèles** : choisir un modèle selon le coût, la latence, les capacités et la difficulté de la tâche.
41. **Budgets par agent et projet** : définir des plafonds de coûts, tokens et appels avec alertes.
42. **Catalogue d'intégrations** : ajouter des connecteurs activables pour les services externes courants.
43. **Webhooks entrants et sortants** : déclencher ou notifier des workflows via des événements authentifiés.
44. **Automatisations visuelles** : construire des workflows avec déclencheurs, conditions, actions et validations.
45. **API locale documentée** : exposer des fonctions sélectionnées via une API locale authentifiée et désactivée par défaut.

### F. Sécurité, observabilité et fiabilité

46. **Journal d'audit renforcé** : tracer les actions sensibles, décisions d'approbation et changements de permissions.
47. **Gestion des secrets** : stocker les clés API dans un coffre sécurisé du système et éviter leur exposition dans les logs.
48. **Politique de rétention et suppression** : configurer la conservation des conversations, journaux, fichiers temporaires et sauvegardes.
49. **Diagnostics intégrés** : collecter des rapports techniques expurgés des secrets pour faciliter le dépannage.
50. **Sauvegardes planifiées et restauration vérifiée** : automatiser les sauvegardes, vérifier leur intégrité et tester la restauration.

### Proposition d'ordre de réalisation

- **Priorité 1 — fiabilité et sécurité** : 22 à 27, 34, 41, 46 à 50.
- **Priorité 2 — productivité quotidienne** : 2, 6 à 9, 12, 17 à 20, 21, 28, 30.
- **Priorité 3 — capacités avancées** : 13 à 16, 29, 31 à 38, 39 à 45.
- **Priorité 4 — finition et extensibilité** : 1, 3 à 5, 10, 11.

L'ordre proposé devra être ajusté selon les dépendances techniques, les retours d'utilisation et la capacité de test. Chaque fonctionnalité devra disposer de critères d'acceptation, de tests adaptés et, si elle touche aux données ou permissions, d'une stratégie de migration et de récupération.

### Prochaine séquence recommandée

1. **Clore la Phase 7** : valider sur Windows la CI, les workflows NSIS/release, la restauration réelle des sauvegardes, les parcours de récupération et les traductions restantes.
2. **Compléter la Phase 0 du Chat Workspace** : couvrir les wrappers IPC via WebView et le vrai scénario fermeture/redémarrage Windows.
3. **Démarrer la Phase 2 du chat** : choix du modèle par conversation, paramètres de génération et stratégie explicite de contexte. Garder SQLite comme décision d'architecture à instruire avant d'augmenter fortement le volume d'historique.
4. **Enchaîner sur le suivi des missions agent dans le chat**, avec progression, état final, erreurs et consultation après redémarrage.

Éviter de lancer maintenant un marketplace Skills ou un orchestrateur multi-agent autonome : ces chantiers augmenteraient fortement la surface de sécurité avant la stabilisation et la validation de la distribution.

