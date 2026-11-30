# Roadmap — Chat Workspace Leanna

Dernière mise à jour : 2026-11-30

> **État :** la Phase 1 est intégrée à `master` via la PR #34. La Phase 0 est fonctionnellement avancée, mais conserve deux validations de bout en bout à compléter. Les phases suivantes ne sont pas démarrées.
> **Périmètre :** espace de discussion dédié à `/chat`, séparé du dashboard, avec chat OpenRouter et pilotage progressif des missions d'agents.

## Suivi des phases

| Phase | État | Livrable / reste principal |
|---|---|---|
| Phase 0 — Fiabilité du socle | Partiellement validée | États de requête, annulation, récupération SQLite et tests runtime intégrés ; wrappers IPC en WebView et scénario complet de fermeture/redémarrage Windows encore à couvrir |
| Phase 1 — Espace de chat et conversations | <badge>Terminée</badge> | PR #34 fusionnée dans `master` le 2026-11-30 |
| Phase 2 — Modèle et contexte | À commencer | Choix du modèle et paramètres par conversation, estimation et maîtrise du contexte |
| Phase 3 — Missions d'agents intégrées | À commencer | Progression, logs, coûts, actions et historique des runs dans le chat |
| Phase 4 — Productivité | À planifier | Pièces jointes contrôlées, prompts favoris, export et recherche avancée |
| Phase 5 — Fonctions avancées | À planifier | Workflows, planification, notifications, comparaison de modèles |

## Phase 1 livrée — PR #34

PR : [#34 — Phase 1: multi-conversation chat workspace](https://github.com/moonback/Leanna-agent/pull/34)  
Commit de fusion squash : [`130570c`](https://github.com/moonback/Leanna-agent/commit/130570cfb1b5cc0dd2ab1eb3d52aa45a85ffbc78)

- Route dédiée `/chat` et navigation entre conversations.
- Création et sélection de conversations ; historique et brouillon propres à chacune.
- Titres initiaux dérivés du premier message utilisateur.
- Renommage avec normalisation/validation, suppression avec confirmation, création automatique d'une conversation vide si la dernière est supprimée.
- Date d'activité, recherche dans titres et messages, tri par activité récente/ancienne ou titre.
- Persistance versionnée `leanna.chat-conversations.v1`, migration non destructive depuis `leanna.home-chat.v1`, validation des données et gestion des erreurs de stockage.
- Brouillons persistés à travers la navigation, avec action d'effacement.
- Rendu Markdown sûr des réponses assistant : titres, listes, citations, tableaux, liens HTTP(S), blocs de code avec coloration légère ; HTML arbitraire non exécuté.
- Copie d'un message complet ou d'un bloc de code.

### Validation Windows rapportée avant fusion

- `pnpm typecheck` : réussi.
- `pnpm test` : **77 tests réussis, 0 échec** (9 fichiers).
- `pnpm build` : réussi (2 478 modules transformés).
- Avertissement Vite non bloquant : bundle principal de 580,71 kB, au-dessus du seuil indicatif de 500 kB.

Ces résultats ont été rapportés par l'utilisateur sur le dernier commit validé de la PR avant fusion. Ils ne constituent pas une nouvelle exécution des commandes sur `master` après fusion.

## Phase 0 — points restant à valider

Déjà couverts : cycle de vie explicite des requêtes, filtrage des événements tardifs, gestion des erreurs/réponses vides, annulation, récupération des exécutions interrompues au démarrage, tests SQLite et tests d'intégration des cycles runtime OpenRouter/agents.

À terminer :
1. Ajouter une couverture d'automatisation qui invoque les wrappers `#[tauri::command]` depuis une WebView Tauri réelle ou un harnais IPC équivalent.
2. Effectuer et documenter un scénario Windows complet : lancer une conversation et une mission, fermer l'application pendant une activité, redémarrer, puis vérifier la récupération et l'état affiché.
3. Distinguer dans le rapport les tests automatisés, les validations manuelles et les limites non couvertes.

## Phase 2 — Contrôle du modèle et du contexte

**Objectif :** rendre chaque génération prévisible et configurable sans surcharger le parcours standard.

### Paramètres par conversation
- [ ] Choisir un modèle OpenRouter par conversation, avec le modèle par défaut comme valeur initiale.
- [ ] Afficher clairement le modèle actif et les capacités disponibles.
- [ ] Ajouter température et limite de tokens de sortie si le fournisseur/modèle les prend en charge.
- [ ] Gérer les modèles indisponibles et permettre un retour rapide au modèle par défaut.
- [ ] Persister les paramètres avec la conversation et les restaurer au rechargement.

### Gestion du contexte
- [ ] Définir précisément quels messages sont envoyés au modèle.
- [ ] Afficher le nombre de messages et une estimation des tokens/contextes lorsque l'information est disponible.
- [ ] Définir une limite d'historique configurable et prévenir avant dépassement.
- [ ] Préparer le résumé des conversations longues, en indiquant explicitement les parties résumées.
- [ ] Conserver l'historique local complet consultable.

### Décision de persistance à instruire
Les conversations sont actuellement conservées dans `localStorage`, avec une limite de 100 conversations et 100 messages par conversation. Avant d'augmenter ces limites ou d'ajouter pièces jointes et recherche lourde, comparer le maintien d'un stockage local versionné à une migration SQLite via Tauri. Définir une stratégie de migration, sauvegarde, suppression et rétention avant toute coexistence de deux stockages.

**Critères d'acceptation**
- Le modèle et les paramètres réellement utilisés sont identifiables.
- Les paramètres sont restaurés avec la conversation.
- Le contexte envoyé est borné et prévisible.
- Les limites et résumés sont compréhensibles et ne suppriment pas l'historique consultable.

## Phase 3 — Missions d'agents intégrées

- [ ] Recherche/filtre des agents et affichage de leur disponibilité.
- [ ] Aperçu du prompt et de l'agent avant lancement.
- [ ] Affichage des étapes, progression, événements et journaux utiles.
- [ ] Présentation des tokens, coûts et durées uniquement quand disponibles ; distinguer estimation et valeur fournisseur.
- [ ] Statuts finaux explicites : terminée, arrêtée ou en échec.
- [ ] Actions sûres : arrêter, relancer, copier le prompt et le résultat.
- [ ] Associer chaque run à la conversation, à l'agent et au message déclencheur.
- [ ] Consulter les résultats après redémarrage et ouvrir le détail de l'exécution.

## Phase 4 — Productivité

- [ ] Pièces jointes avec formats, tailles, extraction et destinations autorisées explicites.
- [ ] Aucune pièce jointe envoyée sans action explicite de l'utilisateur.
- [ ] Prompts favoris et modèles de mission.
- [ ] Export Markdown/JSON et recherche avec navigation vers le message.
- [ ] Filtres par agent, modèle, statut et période.
- [ ] Affichage des coûts par conversation et alertes de budget, sans présenter une estimation comme une facturation.

## Phase 5 — Fonctions avancées

À engager seulement après stabilisation des phases précédentes :
- [ ] Conversations épinglées, archivées et organisées par projet.
- [ ] Comparaison de réponses entre modèles.
- [ ] Routage vers un agent avec confirmation avant lancement.
- [ ] Workflows multi-agents et planification de missions.
- [ ] Notifications de fin d'exécution.
- [ ] Mode vocal si l'expérience et les API le justifient.

## Architecture et sécurité — règles à conserver

- Séparer transport OpenRouter et runtime agents : leurs événements et capacités ne sont pas identiques.
- Ne jamais persister la clé API ni d'autres secrets dans les conversations.
- Ne pas journaliser le contenu sensible des prompts par défaut.
- Traiter les réponses modèles/agents comme des données non fiables ; ne jamais exécuter de HTML arbitraire.
- Maintenir les permissions et approbations du runtime comme autorité : le chat ne doit pas les contourner.
- Toute évolution SQLite doit utiliser une nouvelle migration additive.
- Ne pas ajouter d'abstraction frontend sans bénéfice mesurable ; suivre les conventions existantes du dépôt.

## Definition of Done

- [ ] États vide, chargement, succès et erreur traités.
- [ ] Erreurs compréhensibles et données conservées lorsque c'est possible.
- [ ] Données persistées validées et migrables.
- [ ] Contrôles accessibles au clavier.
- [ ] Tests unitaires, intégration et UI pertinents ajoutés.
- [ ] `pnpm typecheck`, `pnpm test` et `pnpm build` validés.
- [ ] `pnpm test:rust` / `cargo check` / `cargo test` validés si le backend Rust est touché.
- [ ] Parcours manuel Windows effectué pour les comportements desktop concernés.
- [ ] Roadmap et README mis à jour.

## Prochaine étape recommandée

Ne pas démarrer immédiatement les pièces jointes ou les workflows multi-agents. D'abord terminer les validations desktop de la Phase 0, puis démarrer la **Phase 2 par le choix du modèle par conversation**. Ajouter ensuite les paramètres de génération et le contrôle du contexte dans des PR petites, chacune avec tests et validation Windows.
