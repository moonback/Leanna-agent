# Rapport — Phase 1 : Foundation

Date : 2026-11-29 · Statut : **terminée, sans erreur bloquante**

## État initial du dépôt

Dossier vide, sans dépôt git. Outils présents : Node 24.16, pnpm 10.33, Rust 1.94 (MSVC),
Visual Studio Build Tools 2022, WebView2 158. Aucun CLI Tauri installé ; il a été ajouté
comme dépendance de dev (`@tauri-apps/cli`) plutôt qu'avec `cargo install`.

## 1. Fonctionnalités développées

- Projet Tauri 2 + React 19 + TypeScript strict + Vite 8 + Tailwind v4 + shadcn/ui.
- Design system sombre par défaut (tokens OKLCH, accent violet électrique, Inter et JetBrains
  Mono embarquées localement).
- Layout principal : sidebar (8 modules, statut système, statut OpenRouter, version,
  utilisateur local), header (titre de page, recherche globale `Ctrl+K`, indicateur IA,
  version du schéma, profil local).
- Routage par hash (fonctionne avec le protocole custom du bundle) et page d'erreur ou 404.
- Composants réutilisables : `EmptyState`, `ErrorState`, toasts (Sonner), squelettes,
  boîtes de dialogue (Dialog, AlertDialog) installées pour les phases suivantes.
- Dashboard : « Agents configurés » est lu dans SQLite. Les autres métriques affichent « — »
  avec une légende explicite, car elles ne sont pas encore suivies.
- Settings : sections Général, IA, Stockage (chemin, taille et version réels de la base),
  Sécurité, À propos (version, plateforme réelles).
- Modules Agents, Models, Tools, Security, Activity et Memory : page `PlannedPage` qui indique
  la phase de livraison et les fonctionnalités prévues. Aucune fausse donnée, aucun bouton
  inactif.
- Backend Rust : `AppError` central sérialisé en `{ code, message }`, pool SQLx, migrations
  embarquées appliquées au démarrage, commande `get_system_status`.
- SQLite : base dans `%LOCALAPPDATA%\com.leanna.desktop\leanna.db`, mode WAL, clés étrangères
  activées sur chaque connexion, `busy_timeout` de 5 s.
- Migration `0001_initial.sql` avec les 12 tables de la spec, contenant :
  - les clés étrangères avec `ON DELETE CASCADE` ou `SET NULL` ;
  - des contraintes `CHECK` sur les statuts, rôles, niveaux de risque, booléens, températures,
    limites positives et JSON valide ;
  - des index sur les exécutions, les approbations, l'audit, la consommation et la mémoire ;
  - des permissions refusées par défaut et des approbations manuelles par défaut ;
  - des approbations liées à `params` et `params_hash` (une approbation = une action précise) ;
  - un seul modèle par défaut possible, garanti par un index unique partiel ;
  - un journal d'audit sans clé étrangère, pour survivre à la suppression d'un agent ;
  - aucune colonne pour les secrets.
- Sécurité de la coque :
  - capabilities réduites à `core:default` (aucun plugin fs, shell ou http) ;
  - CSP stricte, où la WebView ne peut joindre que l'IPC ;
  - `freezePrototype` activé.
- Packaging : installateur NSIS « utilisateur courant » (sans droits administrateur), en
  français et anglais, avec WebView2 installé par bootstrapper si besoin.

## 2. Fichiers créés

```
package.json, pnpm-lock.yaml, tsconfig.json, tsconfig.app.json, tsconfig.node.json,
vite.config.ts, index.html, components.json, .gitignore, app-icon.svg, README.md,
docs/phase-1-report.md
src/main.tsx
src/app/App.tsx, router.tsx, navigation.ts, app.test.tsx
src/layouts/app-layout.tsx
src/pages/dashboard.tsx, settings.tsx, planned.tsx, route-error.tsx
src/components/empty-state.tsx, error-state.tsx, global-search.tsx
src/components/ui/{alert-dialog,badge,button,card,dialog,input,scroll-area,separator,skeleton,sonner,tooltip}.tsx
src/services/ipc.ts, src/hooks/use-system-status.ts, src/types/system.ts
src/lib/utils.ts, src/lib/format.ts, src/styles/globals.css, src/test/setup.ts
src-tauri/Cargo.toml, Cargo.lock, build.rs, tauri.conf.json, capabilities/default.json
src-tauri/src/main.rs, lib.rs, core/{mod,error}.rs, database/mod.rs, commands/{mod,system}.rs
src-tauri/migrations/0001_initial.sql
src-tauri/icons/* (générées par `tauri icon`)
```

## 3. Fichiers modifiés

Aucun fichier préexistant, puisque le dépôt était vide. Les composants shadcn générés ont
été retouchés : `sonner.tsx` n'utilise plus `next-themes` et la directive `"use client"`,
inutile hors Next.js, a été retirée.

## 4. Dépendances ajoutées

Frontend :
- react 19, react-dom, react-router 8, @tanstack/react-query 5, @tauri-apps/api 2
- lucide-react, sonner, radix-ui, clsx, tailwind-merge, class-variance-authority
- @fontsource-variable/inter, @fontsource-variable/jetbrains-mono

Développement :
- vite 8, @vitejs/plugin-react, typescript 7, tailwindcss 4, @tailwindcss/vite, tw-animate-css
- @tauri-apps/cli 2
- vitest 5, jsdom, @testing-library/{react,jest-dom,user-event}
- @types/{react,react-dom,node}

Rust :
- tauri 2, tauri-build 2, serde, serde_json, thiserror 2, tokio
- sqlx 0.8 (sqlite, runtime-tokio, migrate ; requêtes à l'exécution, pas de `DATABASE_URL`
  nécessaire)
- tempfile (tests)

## 5. Tests exécutés

| Commande | Contenu |
|---|---|
| `pnpm test:rust` | 7 tests : sérialisation d'`AppError`, création des 12 tables, version du schéma, clés étrangères, cascade agent → permissions/runs, contraintes CHECK, unicité du modèle par défaut, réouverture idempotente |
| `pnpm test` | 6 tests RTL avec IPC mocké : sidebar complète, compteur d'agents issu du backend, badge de phase, infos de stockage, affichage des erreurs backend, navigation via la recherche globale |
| `tsc -b` | typage strict |
| `pnpm build` | bundle Vite de production |
| `cargo clippy --all-targets -D warnings` | lint Rust |
| `pnpm tauri build` | exécutable release + installateur NSIS |
| Lancement de `leanna.exe` | processus vivant après 20 s, fenêtre « Leanna » affichée |

## 6. Résultats

- Rust : 7/7. Frontend : 6/6. TypeScript : 0 erreur. Build Vite : OK.
- Build release : OK en 11 min 45 s (premier build, LTO).
- Installateur : `src-tauri/target/release/bundle/nsis/Leanna_0.1.0_x64-setup.exe` (3,15 Mo).
- Démarrage Windows vérifié sur l'exécutable release :
  - la base est créée avec `_sqlx_migrations` v1 (« initial », succès), les 12 tables
    présentes et `journal_mode = wal` (inspection via `node:sqlite`) ;
  - une capture de la fenêtre montre le dashboard rendu avec « Agents configurés : 0 » lu
    via IPC, ce qui confirme que la CSP, l'IPC et les migrations fonctionnent ensemble.

## 7. Problèmes connus et limites

- **Installateur non testé** : il a été généré mais pas exécuté.
- **Mode `tauri dev` non lancé** : la CSP a été validée sur le build release uniquement.
- **Pas de cloche de notifications dans le header** : elle arrive avec les approbations en
  Phase 5, pour éviter un bouton sans fonction.
- **Recherche globale limitée** : elle couvre les sections de l'application. Les agents,
  exécutions et logs y seront indexés avec leurs modules.
- **Thème** : sombre uniquement. Les tokens du thème clair existent, mais le sélecteur n'est
  pas encore implémenté.
- **Taille de fenêtre** : la taille par défaut (1360×860) dépasse légèrement les écrans de
  768 px de haut ; à ajuster.
- **Taille du bundle JS** : 523 Ko non compressé (avertissement Vite). Le découpage par route
  est à faire quand les modules grossiront.
- **Sauvegardes de la base** : non implémentées (prévues avec Settings > Stockage).
- **Tests end-to-end Tauri** (WebDriver) : non configurés, prévus en Phase 7.
- **Installateur non signé** : sans certificat de signature de code, Windows SmartScreen
  affichera un avertissement.

## 8. Prochaine étape — Phase 2 : OpenRouter

1. Module Rust `openrouter/` : client reqwest, `GET /models`, `POST /chat/completions`,
   streaming SSE, annulation, gestion de 401, 402, 429, 5xx, des timeouts et des réponses
   invalides.
2. Clé API dans le Windows Credential Manager (crate `keyring`), jamais exposée au frontend
   ni écrite dans les logs.
3. Page Models : catalogue dynamique, recherche, filtres, prix, longueur de contexte,
   favoris et modèle par défaut (`model_preferences`).
4. Statut OpenRouter réel dans la sidebar, le header et Settings > IA.
5. Tests : parsing du catalogue et du SSE, et mapping des erreurs HTTP avec un serveur mocké.
