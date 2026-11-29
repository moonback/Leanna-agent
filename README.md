# Leanna

Runtime desktop **local-first** pour agents IA autonomes, sous Windows 10/11.
Principe : *l'IA propose, Leanna contrôle, le moteur de sécurité autorise, le runtime exécute.*

> État : **Phases 1 (Foundation) et 2 (OpenRouter) terminées.** Voir
> [docs/phase-1-report.md](docs/phase-1-report.md) et [docs/phase-2-report.md](docs/phase-2-report.md).
> Les modules Agents, Tools, Security, Activity et Memory affichent explicitement
> la phase qui les livrera ; aucune donnée n'est simulée.

## Prérequis

| Outil | Version testée |
|---|---|
| Windows | 10 22H2 (x64) |
| Node.js | 24 |
| pnpm | 10 |
| Rust (toolchain MSVC) | 1.94 stable |
| Visual Studio Build Tools | 2022, composant « C++ x64/x86 » |
| WebView2 Runtime | préinstallé sur Windows 10/11 |

## Commandes

```powershell
pnpm install          # dépendances frontend + CLI Tauri
pnpm tauri dev        # application desktop en mode développement
pnpm test             # tests frontend (Vitest + React Testing Library)
pnpm test:rust        # tests Rust (migrations, contraintes SQLite)
pnpm typecheck        # vérification TypeScript stricte
pnpm tauri build      # exécutable release + installateur NSIS
```

L'installateur est produit dans `src-tauri/target/release/bundle/nsis/`.
Il installe Leanna pour l'utilisateur courant, **sans droits administrateur**.

## Architecture

```
src/                      Frontend React (aucun accès direct aux fichiers, à la base ou aux secrets)
  app/                    Providers, routeur (hash), table de navigation
  components/ui/          Composants shadcn/ui (Radix + Tailwind v4)
  components/             Composants partagés (états vides, erreurs, recherche globale)
  layouts/                Layout principal : sidebar, header
  pages/                  Pages ; les modules futurs utilisent PlannedPage
  services/ipc.ts         Point d'entrée unique vers le backend (invoke + erreurs typées)
  hooks/, types/, lib/    Requêtes TanStack Query, types miroirs du Rust, utilitaires
src-tauri/
  src/core/error.rs       AppError central, sérialisé en { code, message }, jamais de secret
  src/database/           Pool SQLx, options SQLite (foreign_keys, WAL), migrations embarquées
  src/openrouter/         Client HTTP (catalogue, /key, chat en streaming), décodeur SSE, types
  src/security/secrets.rs Windows Credential Manager (clé OpenRouter)
  src/audit/              Écriture du journal d'audit (jamais de secret)
  src/commands/           Commandes Tauri exposées au frontend
  migrations/             Migrations SQL versionnées (sqlx::migrate!)
  capabilities/           Permissions Tauri minimales (core:default uniquement)
  tauri.conf.json         Fenêtre, CSP stricte, bundle NSIS
docs/                     Rapports de phase et documentation technique
```

Les dossiers des modules futurs (`agents/`, `openrouter/`, `security/`, `sandbox/`…) sont créés
dans la phase qui les implémente, pour ne pas laisser de code vide.

### Données

- Base : `%LOCALAPPDATA%\com.leanna.desktop\leanna.db` (profil local, non itinérant ; mode WAL).
- Les clés étrangères sont activées sur chaque connexion (`PRAGMA foreign_keys = ON`).
- Le schéma v1 contient les 12 tables de la spécification ; les permissions par défaut
  refusent tout (lecture, écriture, réseau désactivés ; approbations manuelles).
- **Aucun secret n'est stocké en base.** La clé OpenRouter est dans le Windows Credential
  Manager (service `com.leanna.desktop`, compte `openrouter-api-key`). Elle n'est jamais
  renvoyée au frontend.

### OpenRouter

Configurer la clé dans **Models**. Elle est vérifiée par `GET /key` avant d'être stockée.
Le catalogue (`GET /models`) est mis en cache 10 min. Les conversations passent par
`POST /chat/completions` en SSE, transmis au frontend via un `Channel` Tauri, et peuvent
être annulées. Chaque appel est enregistré dans `usage_records` et `audit_logs`.

### Sécurité de la coque desktop

- Capabilities Tauri réduites à `core:default` : aucun plugin fs, shell ou http côté frontend.
- CSP stricte : scripts `self` uniquement, aucune connexion réseau depuis la WebView
  (`connect-src` limité à l'IPC Tauri). Les appels à OpenRouter passeront par Rust.
- Polices embarquées localement (aucun CDN).

## Ajouter une migration

Créer `src-tauri/migrations/000N_description.sql`. Elle est embarquée à la compilation et
appliquée au démarrage. Ne jamais modifier une migration déjà publiée.
