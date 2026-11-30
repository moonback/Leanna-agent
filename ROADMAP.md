# Roadmap Leanna

> **Dernière revue : 30 novembre 2026**  
> Référence de code : branche `master` du dépôt `moonback/Leanna-agent`.  
> Cette feuille de route sépare les fonctionnalités présentes dans le code, les livraisons documentées, les validations encore à effectuer et les idées non engagées.

## Légende

- [x] Livré dans le dépôt / intégré
- [~] Implémenté en partie ou présent mais validation finale incomplète
- [ ] À développer ou à valider
- **Bloquant release** : doit être traité avant une première distribution stable

## 1. Vue d'ensemble

Leanna est une application desktop local-first basée sur Tauri 2, React 19, TypeScript et Rust. Le produit couvre aujourd'hui le chat IA, les agents, les outils, les contrôles de sécurité, la mémoire locale, la supervision, les Skills et un assistant vocal temps réel.

| Domaine | État | Commentaire |
|---|---|---|
| Phase 1 — Foundation | [x] Terminée | Desktop, IPC, SQLite, migrations et navigation |
| Phase 2 — OpenRouter | [x] Terminée | Clé API, modèles et streaming |
| Phase 3 — Agent Runtime | [x] Terminée | CRUD, exécution, événements, limites et contrôle |
| Phase 4 — Tool Engine | [x] Terminée | Registre, validation, permissions et outils intégrés |
| Phase 5 — Security | [x] Terminée | Approbations, révocation, audit et arrêt global |
| Phase 6 — Memory & Monitor | [x] Terminée | Mémoire textuelle, monitor, statistiques et paramètres |
| Phase 7 — Stabilisation & release | [~] En cours | i18n, qualité, sauvegardes, performances et packaging |
| Chat Workspace — tranche initiale | [~] Intégrée | Multi-conversations et stockage local ; validation IPC/redémarrage restante |
| Plateforme Skills — étapes 1 à 5 | [x] Terminées | Import, sources GitHub, dépendances et évaluations locales |

### Priorités immédiates

1. **P0 — Stabilisation release :** valider CI, tests backend/frontend, sauvegardes/restauration, sécurité et installateur Windows.
2. **P0 — Chat Workspace :** terminer les validations WebView/IPC et le scénario fermeture/redémarrage.
3. **P1 — Fiabilité des missions :** valider les missions planifiées et la récupération après interruption.
4. **P1 — Qualité produit :** finir les traductions, l'accessibilité et le découpage des bundles.
5. **P2 — Évolution du chat :** choix du modèle, paramètres et stratégie de contexte par conversation.
6. **P2 — Productivité :** intégration du suivi des missions agents dans le chat.
7. **P3 — Capacités avancées :** orchestrateur multi-agent, mémoire sémantique et intégrations extensibles.

---

## 2. Phase 1 — Foundation

**Statut : [x] Terminée**

- [x] Socle desktop Tauri 2.
- [x] Frontend React / TypeScript / Vite.
- [x] Backend Rust et commandes IPC.
- [x] Initialisation SQLite via SQLx.
- [x] Migrations versionnées.
- [x] Navigation, layout et composants communs.
- [x] Configuration CSP et capabilities Tauri.

**Critère de sortie :** le frontend ne contourne pas le backend pour les opérations sensibles ; les données métier sont gérées côté Rust/SQLite.

## 3. Phase 2 — Fournisseur IA et modèles

**Statut : [x] Terminée**

- [x] Configuration, test et suppression de la clé OpenRouter.
- [x] Stockage du secret côté backend avec keyring.
- [x] Catalogue des modèles.
- [x] Favoris et modèle par défaut.
- [x] Client HTTP et streaming SSE.
- [x] Gestion des erreurs et annulation des requêtes.

**À conserver comme exigences :** ne jamais exposer les clés au frontend, masquer les secrets dans les erreurs et distinguer les données de coût fournisseur des estimations locales.

## 4. Phase 3 — Agent Runtime

**Statut : [x] Terminée pour le socle runtime**

- [x] CRUD des agents.
- [x] Paramètres par agent : prompt, modèle, température, tokens, timeout, itérations et budget.
- [x] Templates spécialisés.
- [x] Duplication d'agent en brouillon.
- [x] Streaming des événements et deltas.
- [x] Pause, reprise, arrêt et annulation.
- [x] Historique des missions.
- [x] Contrôles de durée, d'itérations et de budget.
- [x] Missions planifiées : commandes de création, liste, claim, fin, annulation et récupération présentes dans le backend.

**À valider :**
- [ ] Parcours complet de planification depuis l'interface jusqu'à l'exécution effective.
- [ ] Gestion des fuseaux horaires, des changements d'heure et des tâches manquées.
- [ ] Reprise contrôlée après arrêt brutal de l'application.
- [ ] Scénarios de concurrence : deux tentatives de claim d'une même mission.

## 5. Phase 4 — Tool Engine

**Statut : [x] Terminée pour les outils intégrés**

- [x] Registre central des outils.
- [x] Validation des arguments et schémas.
- [x] Permissions par outil et par agent.
- [x] Classification des risques et timeouts.
- [x] File Reader, File Writer, File Deleter.
- [x] Directory Listing et Text Search.
- [x] Calculator sans exécution dynamique de code.
- [x] Date & Time.
- [x] HTTP Request avec politique réseau.
- [x] Sélection de dossiers autorisés par agent.
- [x] Explorateur de fichiers et aperçu texte avec périmètre contrôlé.
- [x] Permissions fichier séparées : lecture, création, modification et suppression.

**À renforcer :**
- [ ] Tests de non-régression sur chemins Windows, UNC, jonctions, liens symboliques et conditions de course.
- [ ] Diff avant écriture/suppression et historique réversible des modifications.
- [ ] Environnement isolé pour les opérations nécessitant une exécution de code.

## 6. Phase 5 — Security

**Statut : [x] Terminée pour le socle de sécurité**

- [x] Approbations manuelles persistées.
- [x] Autorisations ponctuelles liées à l'outil et aux paramètres exacts.
- [x] Empreinte SHA-256 vérifiée lors de l'approbation.
- [x] Acceptation, rejet et révocation.
- [x] Revalidation des permissions et de l'état de l'outil avant exécution.
- [x] Refus des opérations critiques.
- [x] Arrêt global coopératif.
- [x] Journal d'audit et timeline.
- [x] Politique réseau et permissions par agent.

**À renforcer avant release :**
- [ ] Revue de sécurité du cycle complet approbation → révocation → exécution.
- [ ] Vérifier qu'aucun secret ou contenu sensible ne fuit dans les logs, rapports ou messages d'erreur.
- [ ] Documenter les limites de sécurité des Skills et des dépendances externes.
- [ ] Formaliser le modèle de menace et les scénarios de réponse aux incidents.

## 7. Phase 6 — Memory & Monitor

**Statut : [x] Terminée pour la mémoire textuelle et le monitoring**

- [x] Mémoire de conversation, de mission et persistante isolée par agent.
- [x] Recherche textuelle.
- [x] Création, modification et suppression des mémoires.
- [x] Persistance des missions, messages assistant et résultats d'outils.
- [x] Execution Monitor : état, étapes, durée, itérations, appels IA/outils, tokens, coûts et erreurs.
- [x] Statistiques par agent, modèle et jour.
- [x] Paramètres : thème, langue, notifications, réseau et permissions par défaut.
- [x] Création et liste des sauvegardes SQLite.

**Limites connues :**
- [ ] Recherche vectorielle et embeddings non implémentés.
- [ ] Restauration réelle d'une sauvegarde à valider.
- [ ] Politique de rétention, export et suppression complète à définir.

---

## 8. Phase 7 — Stabilisation et préparation de release

**Statut : [~] En cours — priorité P0**

### 8.1 Qualité et intégration continue

- [x] Workflow CI présent dans `.github/workflows/ci.yml`.
- [x] Déclencheurs configurés pour la branche principale et les pull requests.
- [ ] Exécuter et vérifier la CI sur un runner Windows propre.
- [ ] Vérifier les versions de Node, pnpm, Rust et WebView2 utilisées par le pipeline.
- [ ] Ajouter/valider des tests de bout en bout des parcours critiques.
- [ ] Publier un rapport de validation reproductible pour chaque release candidate.

**Commandes de référence :**

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

Ne pas marquer cette étape comme validée sur la seule base d'anciens résultats de PR : les commandes doivent être relancées sur le commit candidat.

### 8.2 Internationalisation

- [x] Dictionnaire partagé français/anglais.
- [x] Prise en compte de la langue dans la navigation et plusieurs écrans principaux.
- [ ] Couvrir tous les libellés, formulaires, dialogues, notifications, erreurs et états vides.
- [ ] Vérifier les changements de langue à chaud sur toutes les pages.
- [ ] Vérifier les textes longs, les dates, les nombres et les formats locaux.
- [ ] Ajouter une vérification automatisée des clés de traduction manquantes.

### 8.3 Performance frontend

- [x] Chargement différé des pages principales.
- [~] Découpage en chunks par route.
- [ ] Mesurer les tailles réelles des chunks de production.
- [ ] Identifier les dépendances lourdes et les imports qui empêchent le découpage.
- [ ] Réduire le chargement initial sans dégrader le parcours Chat/Agents.
- [ ] Documenter une référence de performance et un budget de bundle.

Un build antérieur a signalé un chunk principal de 580,71 kB, supérieur au seuil indicatif Vite de 500 kB. Ce chiffre est un résultat historique, pas une mesure garantie du dernier commit.

### 8.4 Sauvegarde et récupération

- [x] Commandes backend de création et de liste des sauvegardes.
- [ ] Tester une sauvegarde sur une base représentative.
- [ ] Restaurer cette sauvegarde dans un profil de test distinct.
- [ ] Vérifier l'intégrité, les migrations et la cohérence des données restaurées.
- [ ] Tester les erreurs : fichier manquant, archive invalide, espace disque insuffisant et fermeture pendant l'opération.
- [ ] Documenter la procédure utilisateur de sauvegarde et de récupération.
- [ ] Décider de la rétention et de la rotation des sauvegardes.

### 8.5 Packaging et publication Windows

- [x] Configuration Tauri pour un bundle NSIS.
- [x] Installation utilisateur courant.
- [x] Workflow de release présent pour les tags `v*`.
- [ ] Tester un tag de préversion et les artefacts produits.
- [ ] Installer sur un Windows propre sans environnement de développement.
- [ ] Vérifier le bootstrapper WebView2 hors ligne/en ligne et les messages d'échec.
- [ ] Tester mise à niveau, désinstallation et conservation des données.
- [ ] Définir versionnement, notes de version et politique de rollback.
- [ ] Décider de la signature du binaire et du certificat de publication.
- [ ] Vérifier les permissions, le stockage des secrets et les chemins de données après installation.

### 8.6 Chat Workspace — validation initiale

- [x] Route dédiée `/chat`.
- [x] Conversations multiples, brouillons isolés et historique local versionné.
- [x] Création, renommage, suppression confirmée, recherche et tri.
- [x] Rendu Markdown contrôlé et copie des messages/blocs de code.
- [x] Gestion des états de requête, erreurs, annulation et réponses interrompues.
- [ ] Automatiser les wrappers IPC depuis une WebView Tauri réelle ou un harnais IPC équivalent.
- [ ] Scénario Windows complet : lancer une conversation et une mission, fermer pendant l'activité, redémarrer et vérifier l'état récupéré.
- [ ] Clarifier les limites de persistance navigateur et les cas où le stockage peut être indisponible.

La première tranche a été intégrée via la PR #34. Les résultats rapportés avant fusion étaient : `pnpm typecheck` réussi, 77 tests frontend réussis et build Vite réussi (2 478 modules transformés). Ces résultats ne remplacent pas une nouvelle exécution sur le commit courant.

**Critère de sortie de phase 7 :** CI verte sur Windows, tests frontend/Rust réussis, restauration vérifiée, parcours de fermeture/redémarrage documenté, traductions essentielles terminées et installateur NSIS testé sur un poste propre.

---

## 9. Plateforme Skills — roadmap dédiée

**État : étapes 1 à 5 terminées ; publication et catalogue à planifier.**

| Étape | Domaine | État |
|---|---|---|
| 1 | Découverte, activation, ressources, gestion locale | [x] |
| 2 | Import ZIP sécurisé | [x] |
| 3 | Sources GitHub, vérification et mise à jour | [x] |
| 4 | Dépendances npm/pip déclaratives et installation explicite | [x] |
| 5 | Formats Agent Skills/OpenAI-Codex et évaluations locales | [x] |
| 6 | Publication et distribution | [ ] |
| 7 | Catalogue / marketplace | [ ] |

### Prochaines étapes Skills

- [ ] Définir un format de publication/versionnement stable.
- [ ] Conserver provenance, source, révision, empreinte et historique de mise à jour.
- [ ] Définir des règles de confiance, validation et modération.
- [ ] Concevoir un catalogue consultable sans exécuter les Skills.
- [ ] Documenter les risques des instructions, ressources et dépendances externes.
- [ ] Étudier le partage communautaire des évaluations ; les avis actuels restent locaux.
- [ ] Ajouter des tests d'intégration et une documentation utilisateur avant de déclarer ces étapes terminées.

**Décision produit :** ne pas prioriser une marketplace avant la stabilisation du cœur desktop et la clarification du modèle de confiance.

---

## 10. Chat Workspace — évolutions produit

Le suivi détaillé est dans [roadmap-chat.md](roadmap-chat.md). Ordre recommandé :

### Phase Chat 0 — validation de fiabilité

- [x] Cycle de vie des requêtes et états de message.
- [x] Gestion des erreurs, annulation et réponses interrompues.
- [x] Persistance locale versionnée et migration.
- [ ] Couverture IPC réelle et scénario de redémarrage Windows.

### Phase Chat 2 — modèle et contexte

- [ ] Choisir un modèle OpenRouter par conversation.
- [ ] Afficher le modèle et les capacités effectivement utilisés.
- [ ] Persister les paramètres de génération par conversation.
- [ ] Paramètres de température et limite de tokens lorsque pris en charge.
- [ ] Définir et afficher les limites de contexte et une estimation des tokens.
- [ ] Préparer le résumé des conversations longues sans supprimer l'historique original.
- [ ] Décider si et quand migrer les conversations de `localStorage` vers SQLite.

### Phase Chat 3 — missions d'agents dans le chat

- [ ] Lancer une mission depuis une conversation avec agent explicitement sélectionné.
- [ ] Afficher progression, étapes, approbations et erreurs.
- [ ] Afficher coûts/tokens en distinguant estimations et valeurs fournisseur.
- [ ] Retrouver l'état final et les résultats après redémarrage.
- [ ] Définir les règles de liaison entre conversation, agent et mission.

### Phase Chat 4 — expérience avancée

- [ ] Pièces jointes avec limites et politique de stockage.
- [ ] Recherche dans l'historique.
- [ ] Export et suppression contrôlée des conversations.
- [ ] Favoris, archivage et filtres avancés.
- [ ] Accessibilité clavier et navigation optimisée.

---

## 11. Backlog produit priorisé

Les éléments ci-dessous sont des propositions. Ils ne sont pas considérés comme livrés tant que le code et les critères d'acceptation ne sont pas validés.

### P0 — Sécurité, fiabilité et release

- [ ] Restaurer et vérifier les sauvegardes SQLite.
- [ ] Durcir les tests des permissions fichiers et du réseau.
- [ ] Ajouter des tests d'intégration agent → outil → approbation → résultat.
- [ ] Vérifier la récupération des missions après fermeture inattendue.
- [ ] Définir la politique de rétention et suppression des données.
- [ ] Protéger les secrets dans tous les parcours de diagnostic.
- [ ] Tester l'installateur, la mise à niveau et la désinstallation Windows.

### P1 — Productivité quotidienne

- [ ] Assistant de première configuration pour fournisseur, modèle, permissions et premier agent.
- [ ] Palette de commandes et raccourcis clavier personnalisables.
- [ ] Centre de notifications unifié.
- [ ] Tableau de bord personnalisable.
- [ ] Export des conversations, missions, journaux et paramètres.
- [ ] Favoris, archivage et filtres de conversations.
- [ ] Projets : dossiers, agents, conversations, consignes et missions associés.
- [ ] File d'attente de missions et reprise contrôlée.
- [ ] Prévisualisation diff avant toute modification/suppression de fichier.

### P2 — Orchestration et automatisation

- [ ] Orchestrateur multi-agents avec répartition et agrégation des résultats.
- [ ] Dépendances entre tâches et conditions de démarrage.
- [ ] Planification visuelle des missions et graphe de dépendances.
- [ ] Exécution séquentielle/parallèle et priorités de file.
- [ ] Évaluation des résultats selon des critères explicites.
- [ ] Webhooks entrants/sortants authentifiés.
- [ ] Automatisations visuelles avec déclencheurs, conditions, actions et approbations.

### P2 — Mémoire et connaissances

- [ ] Recherche sémantique avec embeddings en complément de la recherche textuelle.
- [ ] Base de connaissances par projet avec citations internes.
- [ ] Import documentaire avec suivi de progression.
- [ ] Mémoire avec expiration et politique de rétention.
- [ ] Provenance et contexte des éléments mémorisés.
- [ ] Détection des doublons.
- [ ] Partage contrôlé de mémoire entre agents.

### P2 — Fournisseurs et intégrations

- [ ] Plusieurs fournisseurs IA configurables.
- [ ] Routage modèle selon coût, latence, capacités et difficulté.
- [ ] Budgets par agent/projet avec alertes.
- [ ] Catalogue d'intégrations activables.
- [ ] API locale documentée, authentifiée et désactivée par défaut.

### P3 — Extensibilité et expérience avancée

- [ ] Catalogue/marketplace de Skills après définition du modèle de confiance.
- [ ] Publication et distribution versionnées des Skills.
- [ ] Évaluations communautaires avec modération et provenance.
- [ ] Terminal contrôlé avec liste d'autorisation et approbation.
- [ ] Mode sandbox pour les tâches compatibles.
- [ ] Historique réversible des modifications de fichiers.
- [ ] Diagnostics intégrés avec expurgation des secrets.
- [ ] Thèmes avancés, contraste et préférences visuelles.
- [ ] Audit d'accessibilité complet et prise en charge lecteurs d'écran.

---

## 12. Critères transverses de validation

Toute fonctionnalité est considérée terminée uniquement si les conditions applicables sont réunies :

1. Le code est intégré à `master`.
2. Les cas nominaux, erreurs et annulations sont testés.
3. Les tests adaptés frontend et/ou Rust passent sur le commit concerné.
4. Les changements SQLite utilisent une nouvelle migration.
5. Les permissions sont appliquées côté backend et refusées par défaut.
6. Les secrets ne sont ni exposés ni journalisés.
7. La documentation utilisateur et technique est mise à jour.
8. Les limites restantes sont explicites.
9. Les validations manuelles sont distinguées des tests automatisés.
10. Les performances et l'impact sur les données sont évalués.

## 13. Séquence de travail recommandée

| Ordre | Chantier | Résultat attendu |
|---|---|---|
| 1 | Clôture Phase 7 | CI, tests, sécurité, sauvegardes et release Windows validés |
| 2 | Chat Workspace Phase 0 | IPC et reprise après redémarrage démontrés |
| 3 | Missions planifiées | Parcours UI → stockage → déclenchement → récupération validé |
| 4 | Chat Phase 2 | Modèle et contexte configurables par conversation |
| 5 | Chat Phase 3 | Progression et résultats des missions visibles dans le chat |
| 6 | UX et accessibilité | Notifications, palette, raccourcis et accessibilité |
| 7 | Orchestration / mémoire avancée | Après stabilisation et tests de sécurité du socle |

**À ne pas engager avant la stabilisation :** marketplace publique de Skills, exécution arbitraire de commandes et orchestration multi-agent autonome. Ces chantiers augmentent fortement la surface de sécurité et doivent être précédés d'un modèle de confiance, d'une isolation adaptée et de tests approfondis.

---

## 14. Historique de revue

- **2026-11-30** — Revue du dépôt : actualisation de la documentation pour refléter le Chat Workspace, l'assistant vocal Gemini Live, les missions planifiées, les équipes, la planification, l'explorateur de fichiers, les permissions granulaires et l'état réel de la phase de release. Les éléments non validés restent explicitement en attente.
