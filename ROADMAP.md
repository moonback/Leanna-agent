# Roadmap Leanna

Dernière mise à jour : 2026-11-29

## État d'avancement

**Phases 1 à 6 intégrées dans master.**

| Phase | Domaine | État |
|---|---|---|
| 1 | Foundation : application desktop, architecture, SQLite, navigation et socle de sécurité | Terminée |
| 2 | OpenRouter : configuration de la clé, catalogue de modèles et chat en streaming | Terminée |
| 3 | Agent Runtime : CRUD agents, exécution, streaming, limites, reprise et arrêt | Terminée |
| 4 | Tool Engine : registre d'outils, validation, permissions, risques et exécution contrôlée | Terminée |
| 5 | Security : approbations, révocation, permissions, limites et STOP ALL | Terminée |
| 6 | Memory & Monitor : mémoire locale, suivi d'exécution, statistiques et paramètres | Terminée |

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

## Limites connues

- La mémoire vectorielle n'est pas implémentée ; la recherche mémoire actuelle est textuelle.
- Le réglage de langue est disponible, mais la traduction complète de toutes les pages en anglais reste à terminer.
- Le build frontend a signalé un chunk JavaScript supérieur au seuil indicatif Vite de 500 kB ; une optimisation du découpage peut réduire le chargement initial.

## Prochaines priorités proposées

Ces points constituent le backlog de stabilisation après la Phase 6 ; ils ne sont pas encore une phase engagée.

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
