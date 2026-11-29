# Leanna

**Leanna** est une application desktop local-first pour créer, exécuter et superviser des agents IA autonomes. Elle repose sur Tauri, React et Rust, avec OpenRouter comme passerelle vers les modèles.

> **État du projet : phases 1 à 6 intégrées dans `master` ; les fonctionnalités de la Phase 7 et les évolutions agents décrites ci-dessous sont en cours d'intégration.**
> Le produit inclut le runtime d'agents, le moteur d'outils, les contrôles de sécurité, la mémoire locale, le suivi d'exécution et les paramètres. Voir la [roadmap](ROADMAP.md).

## Fonctionnalités

- **Agents** : création, configuration et exécution de missions ; modèles spécialisés prêts à l'emploi pour le développement, la recherche, la QA, la documentation et l'analyse.
- **Duplication d'agents** : créer un nouvel agent modifiable à partir des instructions et réglages sélectionnés d'un agent existant. Les permissions et dossiers autorisés ne sont pas copiés : ils doivent être réévalués séparément.
- **Équipes d'agents** : créer des groupes persistants avec un objectif commun, des agents membres et un rôle défini pour chacun. Les équipes sont actuellement organisationnelles ; elles ne déclenchent pas encore d'orchestration multi-agent automatique.
- **Runtime IA** : appels OpenRouter en streaming, gestion des tool calls, limites de temps/itérations/budget, reprise et arrêt des exécutions.
- **Moteur d'outils** : registre central, validation des paramètres JSON Schema, permissions, niveaux de risque et délais d'expiration. Outils intégrés pour les fichiers, la recherche, le calcul, la date/heure et les requêtes HTTP contrôlées. Les dossiers accessibles aux outils fichiers sont configurables individuellement pour chaque agent depuis la page **Outils**, via le sélecteur natif Windows.
- **Sécurité** : approbations manuelles persistées, autorisations ponctuelles liées aux paramètres, révocation, refus des opérations critiques et arrêt global coopératif. Les permissions fichiers sont limitées aux dossiers explicitement autorisés par agent ; lecture et écriture restent soumises à leurs permissions dédiées.
- **Mémoire locale** : mémoire de conversation, de mission et persistante par agent, avec recherche textuelle et opérations CRUD. Les données sont isolées par agent. La recherche vectorielle n'est pas encore implémentée.
- **Execution Monitor** : suivi des exécutions, étapes, appels IA et outils, durée, tokens, coûts et erreurs.
- **Statistiques** : agrégats par agent, modèle et jour, avec filtres de dates.
- **Paramètres** : thème, langue, notifications, politique réseau globale, permissions par défaut et sauvegardes SQLite.

## Phase 7 — Stabilisation et préparation de release (en cours)

- Internationalisation française/anglaise : dictionnaire partagé et traduction progressive de l'interface ; certains libellés de modules restent à couvrir.
- Chargement différé des pages pour répartir le JavaScript en chunks par module.
- CI et workflow de release Windows NSIS à vérifier sur l'environnement cible.
- Documentation et roadmap mises à jour au fil de l'intégration.

La Phase 7 n'est pas encore terminée. La gestion des dossiers locaux autorisés par agent, la duplication d'agents et les équipes d'agents sont développées ; les workflows, la traduction complète et le packaging doivent encore être validés avant toute publication.

## Stack technique

- **Desktop** : Tauri 2
- **Frontend** : React 19, TypeScript, Vite, Tailwind CSS 4
- **Backend** : Rust
- **Données** : SQLite via SQLx et migrations versionnées
- **IA** : OpenRouter
- **Tests frontend** : Vitest et React Testing Library

## Prérequis

- Windows 10/11 (environnement desktop ciblé)
- Node.js et pnpm
- Rust stable avec toolchain MSVC
- Visual Studio Build Tools avec les outils C++ pour Windows
- WebView2 Runtime

Les versions précises peuvent évoluer ; consulter les fichiers de configuration du dépôt pour les versions utilisées par le projet.

## Installation et développement

~~~powershell
pnpm install --frozen-lockfile
pnpm tauri dev
~~~

## Vérifications

~~~powershell
pnpm typecheck
pnpm test
pnpm build
pnpm test:rust
cargo check --manifest-path src-tauri/Cargo.toml
~~~

Pour lancer les tests Rust directement :

~~~powershell
cargo test --manifest-path src-tauri/Cargo.toml
~~~

## Build desktop

~~~powershell
pnpm tauri build
~~~

Les artefacts sont générés dans `src-tauri/target/release/bundle/` selon les formats activés dans la configuration Tauri.

## Architecture

~~~text
src/
  app/                 Providers, routage et navigation
  components/          Composants UI partagés
  pages/               Pages Agents, Tools, Security, Activity,
                       Memory, Monitor, Statistics et Settings
  services/            Accès frontend au backend via IPC Tauri
  hooks/ types/ lib/   Hooks, contrats TypeScript et utilitaires

src-tauri/
  src/                 Commandes Tauri, runtime, services et sécurité Rust
  migrations/          Migrations SQLite versionnées
  capabilities/        Permissions Tauri
  tauri.conf.json      Configuration desktop et build

docs/                  Rapports de phases et documentation technique
~~~

Le frontend communique avec le backend via les commandes IPC Tauri. Les accès sensibles (base de données, secrets, réseau et exécution des outils) restent côté Rust.

## Données et sécurité

- Les données applicatives sont stockées localement dans SQLite.
- Les migrations sont versionnées ; une migration publiée ne doit pas être modifiée rétroactivement.
- La clé OpenRouter est conservée dans le stockage sécurisé du système et ne doit pas être exposée au frontend ni enregistrée dans les logs.
- Les outils sont soumis à des permissions, à une classification du risque et aux contrôles de sécurité avant exécution.
- Les approbations ponctuelles sont liées à l'outil et à ses paramètres ; les opérations critiques sont refusées.
- La duplication d'un agent ne reproduit pas ses permissions ni ses dossiers autorisés.
- Les équipes d'agents regroupent des configurations ; elles ne constituent pas encore un moteur d'exécution coordonnée.

## Documentation

- [Roadmap et état des phases](ROADMAP.md)
- [Rapport Phase 1](docs/phase-1-report.md)
- [Rapport Phase 2](docs/phase-2-report.md)
- [Sécurité — Phase 5](docs/security-phase-5.md)

## Contribution

Avant de proposer une modification, exécuter les vérifications frontend et Rust pertinentes. Toute nouvelle évolution de schéma doit passer par une migration SQL additive. Les changements de sécurité doivent conserver le principe du refus par défaut et être couverts par des tests.

## Skills — compétences spécialisées

Leanna peut découvrir et activer des Skills à la demande. Placez chaque Skill dans `.leanna/skills/<nom>/SKILL.md` depuis le répertoire de travail, ou dans le dossier `skills/` de la configuration locale de Leanna. Les métadonnées `name` et `description` du frontmatter servent à la découverte et à l'activation automatique selon la mission. Les ressources complémentaires sont consultables via les commandes IPC Skills. Les scripts ne sont pas exécutés automatiquement. Voir [la documentation des Skills](docs/skills.md) pour les emplacements, l'API et les limites de sécurité.
