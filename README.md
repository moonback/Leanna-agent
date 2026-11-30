<div align="center">

# Leanna

### Votre espace de travail local-first pour les agents IA

**Créer · Orchestrer · Contrôler · Comprendre**

Application desktop Windows construite avec **Tauri 2, React 19, TypeScript et Rust**. Leanna réunit un chat IA, des agents configurables, des outils contrôlés, une mémoire locale et une plateforme de Skills dans une interface unique.

[Roadmap](ROADMAP.md) · [Roadmap Chat](roadmap-chat.md) · [Documentation](docs/)

</div>

---

## Sommaire

- [Présentation](#présentation)
- [Fonctionnalités](#fonctionnalités)
- [Architecture](#architecture)
- [Stack technique](#stack-technique)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Commandes de développement](#commandes-de-développement)
- [Configuration IA](#configuration-ia)
- [Données et sécurité](#données-et-sécurité)
- [Structure du dépôt](#structure-du-dépôt)
- [Tests et qualité](#tests-et-qualité)
- [Build et distribution](#build-et-distribution)
- [Documentation](#documentation)
- [État du projet](#état-du-projet)
- [Contribution](#contribution)

## Présentation

Leanna est une application desktop **local-first** destinée à concevoir et superviser des agents IA autonomes. L'interface React communique avec un backend Rust embarqué dans Tauri. SQLite conserve les données applicatives, tandis que les appels aux modèles sont réalisés via des fournisseurs externes configurés par l'utilisateur.

Le principe architectural est de garder les opérations sensibles côté Rust : accès à la base, stockage des secrets, contrôle des permissions, exécution des outils et accès réseau. Le frontend présente les fonctionnalités et communique avec le backend par IPC Tauri.

> **État au 30 novembre 2026 :** les phases applicatives 1 à 6 sont intégrées. La stabilisation et la préparation de release (phase 7) sont en cours. Le Chat Workspace, les équipes d'agents, les missions planifiées et les fonctionnalités avancées de Skills sont présents dans le dépôt. La roadmap distingue les fonctionnalités livrées des validations et évolutions encore attendues.

## Fonctionnalités

### Chat Workspace

- Espace de conversation dédié à l'adresse `/chat`.
- Plusieurs conversations avec brouillons indépendants.
- Création, renommage, suppression avec confirmation, recherche et tri.
- Historique local versionné dans `localStorage`, avec migration de l'ancien format.
- Streaming des réponses, annulation et gestion explicite des erreurs et interruptions.
- Rendu Markdown contrôlé : titres, listes, tableaux, liens HTTP(S) et blocs de code.
- Copie d'un message ou d'un bloc de code.
- Possibilité de dialoguer avec Leanna ou de cibler un agent existant.
- Le chat principal peut créer, modifier et exécuter des agents via les fonctions internes de Leanna, avec validation des entrées et permissions restrictives par défaut.

**Limite actuelle :** les conversations du Chat Workspace sont stockées côté navigateur, séparément de la base SQLite des missions et agents. Le choix du modèle par conversation, les paramètres de génération et la stratégie de contexte restent à finaliser. Voir [roadmap-chat.md](roadmap-chat.md).

### Agents et missions

- Création, modification, suppression et duplication d'agents.
- Paramètres par agent : modèle, prompt système, température, tokens, durée maximale, nombre d'itérations et budget.
- Modèles d'agents prêts à l'emploi pour le développement, la recherche, la QA, la documentation et l'analyse.
- Exécution avec streaming des événements et des réponses.
- Pause, reprise, arrêt, annulation et historique des missions.
- Limites d'exécution et suivi des tokens, coûts et durées lorsque les données fournisseur sont disponibles.
- Missions planifiées avec persistance, récupération et commandes de gestion.
- Équipes persistantes avec objectif commun, membres et rôles configurables.

Les équipes peuvent être sélectionnées lors de la création d'un plan d'orchestration. Le plan conserve son équipe de rattachement ; les tâches sans agent explicitement choisi sont distribuées aux membres dans l'ordre de l'équipe, et les agents explicitement affectés doivent appartenir à cette équipe. Le rôle de chaque membre et l'objectif de l'équipe sont ajoutés au contexte des tâches. Les plans créés sans équipe conservent l'affectation individuelle existante.

**Limite actuelle :** la pause/reprise, l'annulation depuis l'interface, les reprises automatiques et la consolidation automatique restent à intégrer.

### Planification et supervision

- Vue de planification représentant une mission, ses étapes et les appels d'outils.
- États visuels : terminée, en cours, bloquée, en échec ou en attente.
- Execution Monitor : exécutions, étapes, durée, itérations, appels IA/outils, tokens, coûts et erreurs.
- Historique d'activité et timeline des opérations sensibles.
- Dashboard et statistiques agrégées par agent, modèle et jour.
- Recherche globale dans les contenus applicatifs pris en charge.

### Outils intégrés

Le moteur d'outils utilise un registre central, des paramètres validés, des permissions explicites, des niveaux de risque et des délais d'expiration.

| Outil | Fonction |
|---|---|
| File Reader | Lire un fichier texte dans un dossier autorisé |
| File Writer | Créer ou modifier un fichier selon l'opération autorisée |
| File Deleter | Supprimer un fichier avec contrôle renforcé |
| Directory Listing | Lister le contenu d'un dossier autorisé |
| Text Search | Rechercher du texte dans les fichiers autorisés |
| Calculator | Calcul arithmétique via un analyseur dédié, sans `eval` |
| Date & Time | Obtenir la date et l'heure UTC |
| HTTP Request | Requête HTTP vers un domaine explicitement autorisé |
| Browser Search | Recherche Web via DuckDuckGo et extraction des résultats |
| Browser Read | Navigation Playwright et extraction de page sur les domaines autorisés |
| Browser Interact | Clic, saisie et défilement dans une session Playwright éphémère, avec approbation en mode sensible |

La page Outils permet de configurer les outils, les permissions par agent, les domaines réseau autorisés et les dossiers locaux. Le mode d'approbation « sensible » laisse passer les lectures à faible risque et soumet les actions à risque à l'approbation. L'explorateur intégré fournit une navigation limitée au périmètre autorisé et un aperçu de fichiers texte pris en charge.

### Sécurité et permissions

- Approbations manuelles persistées et autorisations ponctuelles liées à l'outil et à ses paramètres.
- Vérification d'empreinte SHA-256 des paramètres au moment de l'approbation.
- Acceptation, rejet et révocation des autorisations.
- Refus systématique des opérations classées critiques.
- Arrêt global coopératif des missions.
- Permissions distinctes par agent et par opération fichier : lecture, création, modification et suppression.
- Dossiers autorisés configurables par agent ; contrôles de chemins canoniques et refus des liens symboliques/jonctions hors périmètre.
- Politique réseau globale et restrictions des domaines/méthodes autorisés.
- Journal d'audit et historique de sécurité.

### Mémoire et stockage

- Mémoire de conversation, de mission et persistante, isolée par agent.
- Opérations CRUD et recherche textuelle.
- Historique des missions, réponses assistant et résultats d'outils en base SQLite.
- Migrations SQL versionnées.
- Sauvegarde SQLite et consultation des sauvegardes depuis les paramètres.

**Limite actuelle :** la recherche mémoire est textuelle ; aucun moteur vectoriel/embedding n'est livré. La restauration réelle des sauvegardes doit faire l'objet d'une validation dédiée.

### Plateforme Skills

- Découverte des Skills locaux depuis `.leanna/skills/` et le répertoire de configuration local.
- Activation à la demande et lecture des ressources associées.
- Import depuis un dossier, une archive ZIP ou une source GitHub.
- Contrôles sur les archives : taille/profondeur, chemins traversants, liens symboliques et fichiers spéciaux ; installation atomique.
- Suivi des révisions GitHub, vérification des mises à jour et remplacement avec sauvegarde/rollback.
- Déclaration des dépendances npm et pip, vérification et installation explicites.
- Import des formats Agent Skills/OpenAI-Codex et détection de métadonnées `agents/openai.yaml`.
- Notes et commentaires locaux par Skill et par installation.

Les scripts des Skills ne sont pas exécutés automatiquement. L'installation de dépendances n'est pas un sandbox. Les évaluations actuelles sont locales : elles ne sont ni publiées ni synchronisées. La publication et la marketplace ne sont pas encore implémentées.

### Assistant vocal

Le dépôt inclut un assistant vocal temps réel basé sur Gemini Live, avec microphone, lecture audio et fonctions d'interaction avec les agents (liste, lancement de mission et historique). Cette fonctionnalité nécessite une clé Gemini Live configurée dans les paramètres et les autorisations micro/audio du système.

## Architecture

```text
Leanna/
├── src/                         # Frontend React + TypeScript
│   ├── app/                     # Application, navigation et routage
│   ├── components/              # UI partagée, Chat Workspace, vocal
│   ├── features/models/         # Catalogue, clé API et playground
│   ├── hooks/                   # Hooks de données et mutations
│   ├── layouts/                 # Layout desktop
│   ├── lib/                     # i18n, templates et utilitaires
│   ├── pages/                   # Agents, Chat, Tools, Skills, etc.
│   ├── services/                # Services IPC Tauri
│   ├── styles/                  # Styles globaux
│   └── types/                   # Contrats TypeScript
├── src-tauri/
│   ├── src/
│   │   ├── commands/            # Commandes IPC
│   │   ├── database/            # SQLite et migrations
│   │   ├── openrouter/           # Client API et streaming SSE
│   │   ├── security/            # Gestion des secrets
│   │   ├── tools/               # Registre et exécuteur d'outils
│   │   └── audit/               # Journal d'audit
│   ├── migrations/              # Schéma SQLite versionné
│   ├── capabilities/            # Permissions Tauri
│   └── tauri.conf.json          # Configuration desktop
├── docs/                        # Rapports et documentation
├── .github/workflows/           # CI et release Windows
├── README.md
├── ROADMAP.md
└── roadmap-chat.md
```

### Flux applicatif

1. Les pages et composants React consomment les services et hooks frontend.
2. Les services appellent les commandes exposées par Tauri IPC.
3. Les commandes Rust valident les entrées et appliquent les politiques d'accès.
4. SQLite conserve les données métier ; les secrets sont confiés au coffre système via `keyring`.
5. Le client Rust communique avec OpenRouter ou Gemini Live selon la fonctionnalité.
6. Les événements de streaming sont transmis au frontend pour actualiser l'interface.

## Stack technique

| Couche | Technologies |
|---|---|
| Desktop | Tauri 2 |
| Frontend | React 19, TypeScript 7, Vite 8 |
| UI | Tailwind CSS 4, Radix UI, lucide-react |
| État serveur | TanStack Query |
| Backend | Rust stable, Tokio |
| Base de données | SQLite, SQLx 0.8, migrations |
| IA principale | OpenRouter, streaming HTTP/SSE |
| Voix temps réel | Gemini Live |
| Secrets | keyring (coffre natif Windows) |
| Tests frontend | Vitest, React Testing Library, jsdom |
| Tests backend | Cargo test, tempfile, wiremock |
| Package manager | pnpm |

Les versions exactes des dépendances sont définies dans `package.json`, `pnpm-lock.yaml` et `src-tauri/Cargo.toml`.

## Prérequis

Environnement de développement ciblé : **Windows 10/11**.

- Node.js compatible avec la version de Vite du projet.
- Pour la navigation web : Playwright et Chromium installés séparément (voir `docs/web-automation-orchestration.md`).
- pnpm.
- Rust stable et toolchain MSVC.
- Visual Studio Build Tools avec les composants C++ nécessaires.
- WebView2 Runtime.
- Connexion réseau pour les fournisseurs IA et l'installation des dépendances.

## Installation

Cloner le dépôt puis installer les dépendances :

```powershell
git clone https://github.com/moonback/Leanna-agent.git
cd Leanna-agent
pnpm install --frozen-lockfile
```

Démarrer l'application desktop en mode développement :

```powershell
pnpm tauri dev
```

Pour démarrer uniquement le serveur frontend Vite :

```powershell
pnpm dev
```

## Configuration IA

### OpenRouter

1. Ouvrir la page **Modèles** ou les paramètres de fournisseur.
2. Ajouter une clé API OpenRouter.
3. Vérifier la connexion.
4. Choisir le modèle par défaut et gérer les favoris depuis le catalogue.

La clé est stockée côté backend via le gestionnaire de secrets du système. Ne jamais la committer, l'inclure dans un rapport de bug ou l'écrire dans les logs.

### Navigation web et orchestration

La navigation utilise un sidecar Playwright contrôlé par Rust. Les outils de recherche et de lecture sont classés à faible risque ; les interactions (clic/saisie/défilement) sont classées à risque élevé. Les domaines, les permissions réseau, les limites d'actions et les approbations sont vérifiés côté backend. Les pages sont des données non fiables : elles ne peuvent pas redéfinir les instructions de l'agent.

Le constructeur de plans multi-agents persiste l'objectif, les tâches, les agents affectés et leurs dépendances. Le démarrage exécute réellement les tâches via le runtime des agents : le mode séquentiel traite une tâche à la fois, tandis que les modes hybride et parallèle lancent jusqu'à quatre tâches prêtes simultanément, sans exécuter deux fois le même agent dans un lot. Les statuts, résultats, erreurs et événements sont persistés et transmis à l'interface. Les dépendances attendent la réussite de leurs prérequis ; une tâche échouée ou annulée interrompt la progression du plan. Les limites actuelles sont l'absence de pause/reprise/annulation du plan, de retry automatique et de consolidation automatique des résultats. Une tâche finale confiée à un agent coordinateur peut servir à consolider les sorties précédentes. Les équipes d'agents restent distinctes du moteur de plans.

### Gemini Live

La fonctionnalité vocale utilise une clé Gemini Live distincte. La clé et l'état de configuration sont gérés par les commandes backend dédiées. L'accès au microphone doit être autorisé dans Windows.

## Commandes de développement

```powershell
# Vérification TypeScript
pnpm typecheck

# Tests frontend
pnpm test

# Build frontend (TypeScript + Vite)
pnpm build

# Tests Rust
pnpm test:rust

# Vérification Rust
cargo check --manifest-path src-tauri/Cargo.toml

# Application desktop
pnpm tauri dev

# Package desktop
pnpm tauri build
```

Les tests frontend sont lancés par Vitest. Les tests Rust sont exécutés avec Cargo. Une commande réussie doit être vérifiée sur l'état courant de la branche : les résultats historiques mentionnés dans les rapports ne remplacent pas une exécution locale récente.

## Données et sécurité

- La base SQLite est créée dans le répertoire de données applicatives Tauri.
- Les évolutions de schéma passent par une nouvelle migration dans `src-tauri/migrations/`. Une migration déjà livrée ne doit pas être modifiée rétroactivement.
- Les secrets ne doivent jamais être exposés au frontend ou aux journaux.
- Les outils sensibles sont contrôlés côté Rust, pas uniquement par l'interface.
- Les opérations fichier doivent rester confinées aux dossiers explicitement autorisés.
- Les opérations à risque nécessitent une approbation lorsque la politique le prévoit ; les opérations critiques sont refusées.
- Les changements touchant au réseau, aux permissions, aux archives ZIP ou aux dépendances doivent conserver le refus par défaut et être couverts par des tests.
- Les conversations Chat Workspace sont actuellement dans `localStorage` : elles ne bénéficient pas encore du même cycle de sauvegarde SQLite que les données backend.

Aucune clé API, donnée personnelle ou base de production ne doit être ajoutée aux commits ou aux issues.

## Build et distribution

Le bundle Tauri est configuré pour produire un installateur Windows **NSIS**, en mode d'installation utilisateur courant. WebView2 utilise le mode bootstrapper configuré par Tauri.

```powershell
pnpm tauri build
```

Les artefacts sont générés sous :

```text
src-tauri/target/release/bundle/
```

Le workflow GitHub Actions de release est configuré pour les tags `v*`. La présence du workflow ne signifie pas que le packaging, la signature, l'installation, la mise à jour et la publication ont déjà été validés sur un poste Windows propre. Voir [ROADMAP.md](ROADMAP.md).

## Documentation

| Document | Contenu |
|---|---|
| [ROADMAP.md](ROADMAP.md) | Phases, état réel, priorités et backlog produit |
| [roadmap-chat.md](roadmap-chat.md) | Phases et validations du Chat Workspace |
| [docs/web-automation-orchestration.md](docs/web-automation-orchestration.md) | Installation Playwright, navigation web, approbations et orchestration hybride |
| [docs/skills.md](docs/skills.md) | Formats et fonctionnement des Skills |
| [docs/skills-management.md](docs/skills-management.md) | Gestion, import et mise à jour des Skills |
| [docs/security-phase-5.md](docs/security-phase-5.md) | Conception et contrôles de sécurité |
| [docs/phase-1-report.md](docs/phase-1-report.md) | Rapport de fondation |
| [docs/phase-2-report.md](docs/phase-2-report.md) | Rapport OpenRouter |

## État du projet

| Domaine | État |
|---|---|
| Foundation, SQLite et IPC | Livré |
| OpenRouter et catalogue de modèles | Livré |
| Runtime agents et outils | Livré |
| Permissions, approbations et audit | Livré |
| Mémoire textuelle, monitor et statistiques | Livré |
| Plateforme Skills — étapes 1 à 5 | Livré |
| Chat Workspace — première tranche | Intégrée, validations complémentaires restantes |
| Équipes d'agents | Gestion organisationnelle livrée ; plans multi-agents disponibles séparément dans Agents |
| Missions planifiées | Socle backend présent, validation complète à poursuivre |
| Internationalisation complète | En cours |
| Optimisation des bundles | En cours |
| Packaging et release Windows | À valider |
| Mémoire vectorielle et marketplace Skills | À planifier |

Consulter [la roadmap détaillée](ROADMAP.md) pour les critères de sortie et le backlog priorisé.

## Contribution

1. Créer une branche dédiée à la modification.
2. Garder les changements ciblés et documenter les décisions structurantes.
3. Ajouter une migration SQL additive pour toute évolution du schéma.
4. Ajouter ou adapter les tests frontend/Rust concernés.
5. Exécuter les vérifications pertinentes avant de soumettre une PR.
6. Pour tout changement de sécurité, documenter le modèle de menace, le refus par défaut et les cas limites.

Les fonctionnalités prévues dans la roadmap ne doivent pas être décrites comme disponibles tant qu'elles ne sont pas implémentées et validées.

---

<div align="center">

**Leanna — local-first AI agent workspace**

</div>
