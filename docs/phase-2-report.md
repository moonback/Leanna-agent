# Rapport — Phase 2 : OpenRouter

Date : 2026-11-29 · Statut : **terminée** · Réserve : aucun appel authentifié réel n'a été
testé, faute de clé (voir § 7).

## 1. Fonctionnalités développées

**Clé API**
- Saisie dans un champ masqué, puis validation de format côté Rust (20 à 512 caractères
  ASCII, sans espace).
- La clé est vérifiée en direct (`GET /key`) avant d'être enregistrée : une clé invalide
  n'est jamais stockée.
- Elle est stockée dans le Windows Credential Manager (crate `keyring`, backend natif
  Windows ; service `com.leanna.desktop`, compte `openrouter-api-key`).
- Elle n'est jamais renvoyée au frontend, journalisée, stockée en base ni incluse dans un
  message d'erreur. Un test vérifie ce dernier point.
- Suppression avec confirmation, et test de connexion qui affiche le libellé de la clé, la
  consommation et la limite.

**Catalogue** (`GET /models`)
- Récupéré dynamiquement, sans aucune liste codée en dur, avec un cache mémoire de 10 min
  et une actualisation manuelle.
- Le parsing tolère les champs absents, `null` ou nouveaux. Les prix sont des chaînes USD par
  token ; un prix négatif signifie « variable » et est traité comme inconnu.
- Affichés : nom, identifiant, fournisseur, description, contexte, sortie maximale, prix
  d'entrée et de sortie par million de tokens, modalités, paramètres supportés, modération.
- Recherche par nom ou identifiant, filtres (Favoris, Gratuits, Vision, Appels d'outils) et
  tris (nom, prix, contexte, date).
- Favoris et modèle par défaut persistés dans `model_preferences`. L'unicité du modèle par
  défaut est garantie par un index et une transaction.

**Requêtes de conversation** (`POST /chat/completions`, streaming SSE)
- Décodeur SSE maison : il tolère les fragments coupés n'importe où (y compris au milieu d'un
  caractère UTF-8 ou d'un CRLF), ignore les commentaires `: OPENROUTER PROCESSING` et
  s'arrête sur `[DONE]`.
- Le texte est transmis au frontend au fil de l'eau via un `Channel` Tauri, propre à chaque
  requête.
- Annulation immédiate par `CancellationToken`. La connexion HTTP est fermée, ce qui est la
  méthode d'annulation documentée par OpenRouter.
- Timeouts : 10 s pour la connexion, 60 s pour la première réponse, 90 s d'inactivité dans le
  flux, 30 s pour les requêtes simples.

**Gestion des erreurs**
- Chaque erreur a un code stable et un message en français :
  - 400 : `provider_bad_request`
  - 401 : `provider_unauthorized`
  - 402 : `provider_payment_required`
  - 403 : `provider_forbidden`
  - 408 et timeouts : `provider_timeout`
  - 429 : `provider_rate_limited`, avec le délai `Retry-After`
  - 5xx : `provider_upstream`
  - réseau : `provider_network`
  - JSON invalide : `provider_invalid_response`
  - flux coupé ou erreur en cours de flux (`error` + `finish_reason: "error"`) :
    `provider_stream_interrupted` ou le code correspondant
- Le détail renvoyé par OpenRouter est inclus, tronqué à 300 caractères.

**Consommation**
- Les tokens et le coût sont lus dans `usage` (dernier fragment avant `[DONE]`, toujours
  inclus d'après la documentation).
- Le coût (`usage.cost`, en crédits OpenRouter, 1 crédit = 1 USD) est enregistré dans
  `usage_records`. À défaut, il est estimé à partir des prix du catalogue et marqué
  « (estimé) ».
- Chaque appel IA et chaque changement de configuration (clé enregistrée ou supprimée, modèle
  par défaut) est journalisé dans `audit_logs`, sans secret.

**Interface**
- Page Models : carte de la clé, playground de test en streaming (instructions système,
  température, bouton Arrêter, tokens et coût affichés), catalogue.
- Statut OpenRouter réel dans la sidebar et le header (« IA prête », « IA hors ligne »).
- Settings > IA : état de la clé, modèle par défaut, lien vers Models.
- Dashboard : « Tokens consommés » et « Coût estimé » proviennent de `usage_records`.

**Divers**
- Fenêtre par défaut ramenée à 1280×760 (problème connu de la Phase 1).

## 2. Fichiers créés

```
src-tauri/src/openrouter/{mod,client,sse,types}.rs
src-tauri/src/security/{mod,secrets}.rs
src-tauri/src/audit/mod.rs
src-tauri/src/commands/openrouter.rs
src/types/openrouter.ts, src/services/openrouter.ts, src/hooks/use-openrouter.ts
src/features/models/{api-key-card,model-catalog,playground}.tsx, models.test.tsx
src/pages/models.tsx
src/components/ui/{select,textarea,label}.tsx
docs/phase-2-report.md
```

## 3. Fichiers modifiés

- `src-tauri/`
  - `Cargo.toml`
  - `tauri.conf.json` (taille de fenêtre)
  - `src/lib.rs` (état OpenRouter, 9 commandes)
  - `src/core/error.rs` (erreurs fournisseur, `NotConfigured`, `Secret`)
  - `src/commands/{mod,system}.rs` (`get_usage_summary`)
- `src/`
  - `app/router.tsx`, `app/app.test.tsx`
  - `layouts/app-layout.tsx`
  - `pages/{dashboard,settings}.tsx`
  - `lib/format.ts`
  - `components/ui/*` : un second passage de `shadcn add` avait réécrit l'import de `cn` en
    `"cn"`, corrigé en `@/lib/utils`.
- `README.md`

## 4. Dépendances ajoutées

Rust :
- `reqwest` 0.13 (`native-tls` = SChannel Windows, `json`, `stream`, `http2`, `charset`).
  Le TLS natif évite aws-lc (CMake/NASM) et utilise le magasin de certificats Windows.
- `keyring` 3 (`windows-native`)
- `futures-util`, `tokio-util` (`CancellationToken`), `uuid` (v4)
- Features `sync` et `time` de tokio
- Dev : `wiremock` (serveur HTTP de test)

Frontend : composants shadcn `select`, `textarea`, `label` (Radix, déjà installé).

## 5. Tests exécutés

| Suite | Contenu |
|---|---|
| `cargo test` | 30 tests au total |
| | SSE : commentaires, fragments coupés en UTF-8 et CRLF, données sur plusieurs lignes, flux non terminé |
| | Types : conversion du catalogue, entrées clairsemées, prix variables, modèles gratuits, estimation de coût |
| | Client HTTP (wiremock) : catalogue, `GET /key` avec en-tête Bearer, 401, 402 et 500 (avec vérification que la clé n'apparaît pas dans l'erreur), 429 avec `Retry-After`, JSON invalide, réseau injoignable, streaming complet avec usage, erreur en cours de flux, flux tronqué, annulation en moins de 5 s |
| | Credential Manager réel : écriture, lecture et suppression sous un nom de test |
| | Validation des entrées, journal d'audit, tests de la Phase 1 |
| `pnpm test` | 12 tests : `selectModels` (recherche, filtres, tri, modèle par défaut en tête), page Models (catalogue, envoi de la clé puis champ vidé, favori, modèle par défaut, recherche), shell et Dashboard (tokens et coût réels) |
| `tsc -b` | 0 erreur |
| `cargo clippy --all-targets -D warnings` | voir § 6 |
| `pnpm tauri build` | voir § 6 |

## 6. Résultats

Voir le récapitulatif final dans la conversation : résultat de clippy, du build release et
de la vérification de l'exécutable (catalogue OpenRouter chargé en direct dans la fenêtre
desktop).

## 7. Problèmes connus et limites

- **Aucun appel authentifié réel n'a été testé.** Enregistrer la clé, tester la connexion et
  utiliser le playground réel demandent la clé de l'utilisateur, que l'assistant ne doit pas
  manipuler. Ces chemins sont couverts par les tests HTTP mockés, fidèles à la documentation
  OpenRouter du 2026-11-29.
- **Appels d'outils (`tool_calls`) non agrégés en streaming** : arrive en Phase 4, avec le
  registre d'outils.
- **Pas de retry automatique sur 429 et 5xx** : l'erreur et le délai `Retry-After` sont
  affichés. Le retry avec backoff sera ajouté dans la boucle d'agent (Phase 3), qui en
  contrôle le budget.
- **Pas de limite de dépense globale pour le playground** : chaque appel est réel et facturé.
  Les budgets par agent arrivent en Phase 3 et 5.
- **Unité du coût** : `usage.cost` est exprimé en crédits OpenRouter, affichés en dollars
  (1 crédit = 1 USD).
- **Catalogue limité au texte** : `GET /models` renvoie par défaut les modèles à sortie texte,
  ce qui convient aux agents.
- **Taille du bundle JS** : l'avertissement Vite (plus de 500 Ko) persiste. Le découpage par
  route reste à faire.

## 8. Prochaine étape — Phase 3 : Agent Management

1. CRUD des agents (créer, modifier, dupliquer, supprimer), avec permissions par défaut
   refusées et modèle par défaut prérempli.
2. Configuration : instructions système, modèle, température, limite de tokens, timeout,
   itérations maximales, budget.
3. Exécution simple d'une mission :
   - boucle contrôlée sur `OpenRouterClient::chat_stream` ;
   - limites d'itérations, de timeout et de budget ;
   - annulation et pause.
4. Historique : `agent_runs` et `agent_messages`, consommation par exécution, statistiques
   réelles du Dashboard.
5. Événements Tauri pour suivre une exécution en temps réel.
