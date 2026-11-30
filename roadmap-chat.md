# Roadmap — Chat Workspace Leanna

> **Statut :** route dédiée `/chat` implémentée ; les autres évolutions de la roadmap restent à réaliser  
> **Périmètre :** espace de discussion autonome sur une route dédiée, séparée du dashboard, avec chat OpenRouter et lancement de missions d'agents  
> **Branche de référence :** `feature/chat-phase-1-composer-drafts` (travaux Phase 1 en cours)  
> **Objectif :** faire évoluer le chat actuel en un véritable espace de travail fiable, lisible, configurable et extensible, sans fragiliser le runtime des agents.

## Suivi d'implémentation

| Phase | État | Branche |
|---|---|---|
| Phase 0 — Fiabiliser le socle | En cours — récupération et build desktop validés sur Windows ; wrappers IPC Webview et scénario complet redémarrage desktop encore à couvrir | `feature/chat-phase-0-startup-recovery` |
| Phase 1 — Route et expérience de chat | En cours — gestion multi-conversations implémentée et validée sur Windows (77 tests réussis) ; autres éléments de la roadmap à réaliser | `feature/chat-phase-1-composer-drafts` |
| Phases 2 à 5 | À commencer | — |

### Journal de livraison

- **Phase 1 / gestion des conversations :** ajout du renommage avec validation du titre, de la suppression avec confirmation explicite, de l’affichage de la date d’activité, de la recherche dans les titres et contenus, et du tri par activité récente/ancienne ou titre. La liste reste filtrée sans modifier les données persistées ; supprimer la dernière conversation en crée une nouvelle vide. Tests de service et parcours UI ajoutés. Validation Windows confirmée : typecheck, 77 tests et build réussis.

- **Validation Windows / PR #34 — conversations multiples, commit `1791ed3` :** validation utilisateur confirmée : `pnpm typecheck` réussi ; `pnpm test` réussi (**9 fichiers, 74 tests, 0 échec**) ; `pnpm build` réussi (**2 478 modules transformés**). Avertissement Vite non bloquant : bundle principal de 580,67 kB, au-dessus du seuil de 500 kB. Les correctifs de normalisation des titres, d'état initial et de sélecteurs UI sont validés.
- **Validation Windows / PR #34 — rendu Markdown :** validation utilisateur confirmée sur le commit `ea65fb3` : `pnpm typecheck` réussi ; `pnpm test` réussi (8 fichiers, 62 tests, 0 échec) ; `pnpm build` réussi (2 477 modules transformés). Avertissement Vite non bloquant conservé : bundle principal de 580,67 kB, au-dessus du seuil de 500 kB.
- **Validation Windows / PR #34 :** validation utilisateur confirmée sur le commit `3fa5108` : `pnpm typecheck` réussi ; `pnpm test` réussi (7 fichiers, 58 tests, 0 échec) ; `pnpm build` réussi (2 476 modules transformés). Vite émet uniquement un avertissement non bloquant : bundle principal de 580,67 kB, au-dessus du seuil de 500 kB. L'assertion UI obsolète (`Discussion IA`) a été corrigée dans `549b31a` et la suite complète passe désormais.
- **Validation Windows / PR #34 — tableaux et coloration Markdown :** validation utilisateur confirmée sur le commit `c6ebdba` : `pnpm typecheck` réussi ; `pnpm test` réussi (8 fichiers, 64 tests, 0 échec) ; `pnpm build` réussi (2 477 modules transformés). Avertissement Vite non bloquant conservé : bundle principal de 580,67 kB, au-dessus du seuil de 500 kB. Le test du bloc de code vérifie désormais le contenu via le bouton accessible et le texte du nœud `<code>`.
- **Phase 1 / rendu Markdown (tranche suivante) :** ajout du rendu des tableaux Markdown (en-têtes et cellules, défilement horizontal) et d'une coloration syntaxique légère pour les blocs de code (commentaires, chaînes, nombres, mots-clés et appels de fonction). La copie conserve le texte source exact. Deux tests UI supplémentaires couvrent les tableaux et la coloration ; tranche validée sur Windows.
- **Phase 1 / conversations multiples — première tranche UI :** `ChatWorkspace` utilise désormais le stockage versionné, permet de créer une conversation et de passer de l'une à l'autre ; chaque conversation conserve son historique et son brouillon séparément. Le titre initial est dérivé du premier message utilisateur. Un test UI couvre le changement de conversation et la conservation du brouillon. Renommage, suppression, recherche et tri restent à faire ; validation Windows en attente.
- **Phase 1 / conversations multiples — fondation de persistance :** ajout de `src/services/chat-conversations.ts` avec schéma versionné `leanna.chat-conversations.v1`, validation des enregistrements, limites de stockage, génération de titre initial et migration non destructive depuis `leanna.home-chat.v1`. Les tests couvrent les données invalides, les doublons d'identifiants, les limites, la migration et les erreurs de stockage. Cette tranche prépare l'interface multi-conversations ; elle n'est pas encore intégrée à `ChatWorkspace` et sa validation Windows reste à effectuer.
- **Phase 1 / lot composer (en cours) :** le stockage du brouillon est isolé dans `src/services/chat-draft.ts` ; restauration, sauvegarde, suppression et erreurs/quota sont couverts par `chat-draft.test.ts`. Le parcours manuel `/chat` → autre page → `/chat` a été confirmé fonctionnel. Ajout d'une action de copie du contenu complet des messages via l'API Clipboard, avec gestion des erreurs et tests dédiés (`chat-clipboard.test.ts`). Les nouveaux tests doivent encore être exécutés sur Windows.

- **Phase 0 / lot 2 (en cours) :** ajout et intégration dans `ChatWorkspace` d’une machine à états explicite pour les requêtes (`idle`, `starting`, `active`, `cancellation_requested`, `completed`, `cancelled`, `failed`). Les transitions sont synchronisées avec les deltas, les événements `step`/`finished` et les retours des demandes d’arrêt ; un arrêt refusé ramène la requête à l’état actif. Les tests unitaires couvrent les transitions valides et invalides, l’annulation avant réception du `runId` et la reprise après refus. Les tests d’intégration OpenRouter/agents, les scénarios de fermeture et les validations complètes restent à faire.

- **Phase 0 / lot 1 :** états explicites des réponses, identifiants de requête/exécution, filtrage des événements tardifs, distinction des erreurs et des réponses vides, conservation du résultat final et de `finishReason`.
- **Annulation :** la demande d'arrêt reste en attente de confirmation du runtime ; l'interface ne repasse plus prématurément à l'état inactif. Pour les agents, une demande faite avant la réception du `runId` est mise en attente.
- **Tests ajoutés :** transitions du cycle de vie, plusieurs deltas ordonnés, isolation de requêtes concurrentes, erreurs avant/après le premier delta, préservation du contenu partiel, événements terminaux tardifs, réponse vide et classification/masquage des erreurs.
- **Validation locale finale (Windows) :** `pnpm typecheck` réussi ; `pnpm test` réussi (4 fichiers, 34 tests) ; `pnpm build` réussi (2 473 modules transformés). Vite émet uniquement un avertissement non bloquant : bundle principal de 580,67 kB, au-dessus du seuil de 500 kB. Les deux tests UI initialement signalés en échec passent isolément, ensemble et dans la suite complète ; l'échec précédent n'est pas reproductible.
- **CI GitHub :** le run #283 échoue avant l'exécution des étapes du job (`steps: null`), comme les runs précédents #280 et #279. Aucun échec TypeScript/test/build n'est donc remonté par ces runs ; la validation locale reste verte.
- **Phase 0 / lot récupération et intégration runtime :** au démarrage, les exécutions agent restées `running` ou `paused` sont clôturées comme interrompues et les agents repassent à `idle` ; les tests SQLite couvrent l'idempotence et la fermeture/réouverture de la même base. L'historique local valide les entrées, limite les données à 100 messages et convertit les réponses assistant `pending`/`streaming` retrouvées après redémarrage en erreurs d'interruption en conservant le contenu partiel. Les tests de persistance couvrent les données absentes/corrompues, les entrées invalides, la récupération et la limite d'historique. La commande d'annulation OpenRouter mémorise une demande arrivée avant l'enregistrement du flux et ignore les demandes après clôture. Le client SSE vérifie l'annulation entre événements décodés, y compris lorsqu'un paquet réseau contient plusieurs événements. Les cycles injectables `openrouter_chat_runtime` et `run_agent_runtime` sont désormais exercés avec SQLite temporaire, provider Wiremock et vrai `tauri::ipc::Channel` : succès et persistance, annulation avant démarrage provider, pendant le flux après un delta, et après fin provider juste avant l'événement `finished`. Les fonctions testées sont les mêmes cycles de vie appelés par les commandes, mais les wrappers `#[tauri::command]` ne sont pas invoqués depuis une Webview et le processus desktop complet n'est pas redémarré dans ces tests. Le stockage local est tolérant aux erreurs d'accès/quotas du navigateur.
- **Validation locale Windows confirmée :** `pnpm typecheck` réussi ; `pnpm test` réussi (5 fichiers, 49 tests) ; `pnpm build` réussi (2 474 modules transformés ; avertissement Vite non bloquant sur le bundle principal de 580,67 kB) ; `pnpm test:rust` réussi après les derniers ajouts (86 tests, 0 échec ; inclut les 7 tests d'intégration `openrouter_chat_runtime` et `run_agent_runtime`).
- **Phase 0 / initialisation de démarrage :** extraction de `database::initialize_for_startup`, désormais utilisée par `run()`, pour regrouper ouverture/migrations SQLite, remise en file des missions planifiées interrompues et récupération des runs actifs. Un test de redémarrage couvre ces trois états sur le même fichier SQLite et l'idempotence. **Validation utilisateur Windows sur la PR #33 :** `pnpm test:rust` réussi (87 tests, 0 échec) ; `pnpm tauri build` réussi, avec génération de l'installeur NSIS x64 (4,52 MiB).

---

## 1. Vision produit

Le Chat Workspace doit devenir le point d'entrée principal pour travailler avec Leanna et ses agents.

L'utilisateur doit pouvoir :

1. discuter avec Leanna en utilisant un modèle OpenRouter ;
2. sélectionner un agent et lui confier une mission ;
3. suivre l'avancement d'une mission et comprendre ce que l'agent fait ;
4. interrompre, reprendre ou retrouver une exécution ;
5. retrouver ses conversations après fermeture de l'application ;
6. maîtriser le contexte envoyé au modèle, les coûts et les données conservées ;
7. passer naturellement d'une conversation à une action concrète.

### Principes directeurs

- **Fiabilité avant sophistication :** une réponse ou une mission ne doit pas disparaître silencieusement.
- **Contrôle utilisateur :** contexte, modèle, coût, historique et exécution doivent rester compréhensibles.
- **Séparation des responsabilités :** interface, orchestration de conversation, transport OpenRouter et runtime agents ne doivent pas être confondus.
- **Progressivité :** livrer par incréments testables, en conservant le fonctionnement existant.
- **Sécurité par défaut :** ne jamais exposer la clé API, limiter les données persistées et rendre explicites les actions sensibles.

---

## 2. État initial observé

L'implémentation actuelle fournit une base fonctionnelle. Le chat a été déplacé du dashboard vers une page autonome `src/pages/chat.tsx`, accessible via la route `/chat` (URL Tauri : `/#/chat`).\n\n

- composant principal : `src/components/chat-workspace.tsx` ;
- page dédiée : `src/pages/chat.tsx`, montée sur `/chat` ;
- navigation principale : entrée « Chat » avec état actif ;
- dashboard : réservé aux statistiques et à l'activité, sans `ChatWorkspace` ;
- client OpenRouter : `src/services/openrouter.ts` ;
- client agents : `src/services/agents.ts` ;
- types : `src/types/openrouter.ts` et `src/types/agents.ts` ;
- statut OpenRouter et liste des agents via les hooks React Query ;
- streaming de texte via les événements Tauri `Channel` ;
- historique local limité aux 100 dernières entrées ;
- sélection de Leanna ou d'un agent ;
- lancement d'une mission, affichage de certains événements et demande d'arrêt ;
- liens vers la configuration des modèles et la gestion des agents.

### Limites à traiter

| Domaine | Situation actuelle | Conséquence |
|---|---|---|
| Historique | Stockage dans un seul élément localStorage | Pas de conversations multiples, recherche, renommage ou synchronisation |
| Contexte | Les 30 derniers messages non vides sont envoyés | Pas de contrôle du contexte, de résumé ni de limite de tokens côté interface |
| Modèle | Le modèle par défaut est imposé au chat | Pas de choix de modèle par conversation |
| Streaming | Les deltas sont affichés, mais les métadonnées de fin sont peu exploitées | Coût, tokens, durée et raison de fin peu visibles |
| Erreurs | Le texte d'erreur peut être inséré dans une réponse vide | Distinction insuffisante entre réponse, erreur et annulation |
| Exécution agent | Les événements sont partiellement exploités | Progression, usage et état final incomplets |
| Annulation | L'identifiant de run est récupéré au premier événement `step` | Fenêtre possible où l'arrêt ne connaît pas encore le run |
| Persistance | Les messages sont conservés sans gestion de versions ou de conversations | Migration et nettoyage difficiles |
| Rendu | Le contenu est rendu comme texte brut | Code, Markdown et longues réponses moins lisibles |
| Tests | Les tests existants valident les principaux parcours dashboard | Les scénarios de streaming, concurrence et interruption doivent être renforcés |

Cette section décrit le point de départ et les limites encore présentes ; la route dédiée et le retrait du chat du dashboard sont désormais implémentés.

---

## 3. Priorités

- **P0 — Critique :** fiabilité, intégrité des conversations, annulation et gestion des erreurs.
- **P1 — Haute :** fonctionnalités essentielles d'un chat quotidien.
- **P2 — Moyenne :** productivité, contexte et expérience avancée.
- **P3 — Évolution :** capacités collaboratives et automatisation.

Ordre recommandé : terminer P0 avant d'investir dans les fonctions avancées.

---

## 4. Phase 0 — Fiabiliser le socle (P0)

**But :** garantir que chaque requête possède un cycle de vie explicite et que l'interface reste cohérente en cas d'erreur, d'annulation ou de fermeture.

### 4.1 Cycle de vie des messages

- [x] Introduire un type de message explicite : `pending`, `streaming`, `completed`, `cancelled`, `failed`.
- [x] Distinguer le contenu de la réponse, les erreurs techniques et les métadonnées.
- [x] Associer chaque réponse à un `requestId` ou `runId`.
- [x] Empêcher qu'un événement tardif modifie une conversation ou une réponse qui n'est plus active.
- [x] Afficher un état de chargement dédié, sans utiliser le contenu vide comme seul indicateur.
- [x] Gérer le cas où le serveur termine sans envoyer de delta.
- [x] Afficher clairement les raisons de fin disponibles (`finishReason`, annulation, erreur).

**Critères d'acceptation**

- Une erreur ne peut pas être confondue avec une réponse normale.
- Une réponse terminée ne reçoit plus de deltas.
- Deux requêtes successives ne mélangent jamais leurs contenus.
- Un message vide après une réponse valide reste distinguable d'une requête encore en cours.

### 4.2 Annulation fiable

- [ ] Formaliser les états d'une requête : démarrage, active, annulation demandée, terminée.
- [x] Conserver l'identifiant d'exécution dès qu'il est disponible et traiter explicitement la fenêtre précédant sa réception.
- [x] Désactiver les actions incompatibles pendant une annulation.
- [x] Attendre la confirmation de l'arrêt ou afficher que l'arrêt est encore en cours.
- [x] Ne pas remettre artificiellement l'interface à l'état inactif si le runtime exécute toujours la mission.
- [ ] Tester l'arrêt pendant le démarrage, pendant le streaming et juste avant la fin dans des scénarios intégrés Tauri/provider.
- [x] Définir le comportement si l'application se ferme pendant une exécution : récupération au prochain démarrage et clôture des runs interrompus.

**Critères d'acceptation**

- Le statut affiché correspond au statut réel retourné par le runtime.
- Une annulation ne transforme pas une exécution encore active en exécution terminée.
- Une erreur d'arrêt est visible et permet de réessayer ou de vérifier l'état.

### 4.3 Gestion des erreurs et reprise

- [x] Centraliser la conversion des erreurs IPC/OpenRouter en erreurs compréhensibles.
- [x] Distinguer erreurs réseau, authentification, quota, modèle indisponible, timeout et erreur runtime.
- [ ] Ajouter une action « Réessayer » sans dupliquer le message utilisateur.
- [ ] Permettre de copier les détails techniques utiles, sans inclure de secret.
- [ ] Prévoir un état de dégradation si le chargement des agents ou de la configuration échoue.
- [ ] Ne pas effacer un brouillon ou une réponse partielle lors d'une erreur.

**Critères d'acceptation**

- Chaque erreur possède un message utilisateur et, si pertinent, une action corrective.
- Une erreur de chargement des agents n'empêche pas de discuter avec Leanna.
- Une erreur OpenRouter n'empêche pas d'accéder aux conversations existantes.

### 4.4 Tests de non-régression

- [x] Tests unitaires du cycle de vie d'un message.
- [x] Tests unitaires de plusieurs deltas dans l'ordre.
- [x] Tests d'erreur avant le premier delta et après un delta, avec conservation du contenu partiel.
- [ ] Tests d'intégration réels de la commande OpenRouter et du runtime agent (les tests unitaires des registres/états sont présents).
- [x] Tests unitaires d'événements tardifs et de requêtes concurrentes.
- [x] Tests unitaires de persistance et de données locales invalides ; [ ] scénarios intégrés fermeture/redémarrage à compléter.
- [ ] Tests UI du dashboard avec API indisponible.
- [x] `pnpm typecheck`, `pnpm test`, `pnpm build` et `pnpm test:rust` exécutés avec succès sur la branche.

---

## 5. Phase 1 — Route dédiée et expérience de chat (P1)

**But :** faire du chat une destination principale de l'application, accessible indépendamment du dashboard.

### 5.1 Route autonome (exigence produit)

- [x] Créer la page dédiée `src/pages/chat.tsx` qui héberge le Chat Workspace.
- [x] Ajouter la route dédiée `/chat` dans le routeur.
- [x] Retirer `<ChatWorkspace />` de `src/pages/dashboard.tsx` : le dashboard ne monte plus le chat.
- [x] Conserver le dashboard focalisé sur les statistiques, l'état du système et l'activité récente.
- [x] Ajouter un lien « Chat » dans la navigation principale de l'application.
- [x] Ajouter un état actif au lien de navigation lorsque l'utilisateur se trouve sur `/chat`.
- [ ] Vérifier que l'accès direct à `/chat` fonctionne après lancement et après rechargement de l'application.
- [x] Afficher le chat et l'état de configuration OpenRouter avec un lien vers `/models` lorsque le fournisseur n'est pas configuré.
- [x] Définir un titre de page cohérent avec les conventions du projet.
- [x] Préserver l'historique et les brouillons lors de la navigation entre `/chat`, `/dashboard` et les autres pages.
- [ ] Vérifier les liens entrants vers les agents et les modèles depuis le chat.
- [x] Préserver l'historique et les brouillons lors de la navigation entre `/chat`, `/dashboard` et les autres pages.

**Critères d'acceptation**

- Le chat est accessible à l'adresse `/chat` sans passer par le dashboard.
- Le dashboard ne monte plus le composant `ChatWorkspace`.
- Le chat possède une entrée dédiée dans la navigation principale.
- Le rechargement direct de `/chat` ne provoque ni écran vide ni redirection incorrecte.
- Le déplacement ne casse ni le streaming, ni les missions d'agents, ni la persistance.

### 5.2 Rendu des messages

- [x] Ajouter un rendu Markdown sûr pour les réponses assistant (titres, paragraphes, emphase, code inline, listes et citations).
- [x] Prendre en charge les blocs de code avec coloration syntaxique (coloration légère intégrée, sans dépendance externe).
- [x] Afficher les blocs de code clôturés sans interpréter leur contenu comme du HTML.
- [x] Ajouter un bouton de copie par bloc de code.
- [x] Ajouter une action pour copier le contenu complet d'un message.
- [x] Préserver les retours à la ligne, listes et liens HTTP(S) ; les liens non sûrs restent du texte.
- [x] Préserver les tableaux Markdown.
- [x] Ajouter un indicateur visuel de génération (curseur animé existant).
- [x] Afficher l'heure des messages assistant.
- [x] Prévoir un affichage horizontalement défilant pour les blocs de code longs.
- [x] Ne jamais exécuter le HTML fourni par le modèle (rendu React en texte, sans injection HTML).

### 5.3 Composer

- [x] Auto-ajuster la hauteur du champ jusqu'à une limite raisonnable (Tailwind `field-sizing-content`, avec une hauteur maximale de `max-h-48` dans le composer).
- [ ] Conserver le raccourci Entrée / Maj+Entrée et le rendre configurable si nécessaire.
- [ ] Ajouter un compteur de caractères ou de tokens estimés si utile.
- [x] Ajouter un bouton d'effacement du brouillon.
- [ ] Prévenir la perte d'un brouillon lors d'un changement de conversation.
- [ ] Ajouter un état désactivé explicite lorsqu'aucun modèle n'est configuré.
- [ ] Ajouter une confirmation avant de quitter une conversation avec une requête active, si le comportement de fermeture le permet.

### 5.4 Conversations multiples

- [x] Remplacer l'historique unique par une liste de conversations.
- [x] Ajouter création et sélection ; renommage et suppression restent à faire.
- [ ] Ajouter une date de dernière activité.
- [x] Générer un titre initial depuis le premier message utilisateur ; renommage manuel à faire.
- [x] Ajouter une conversation vide prête à être utilisée.
- [ ] Ajouter une confirmation avant suppression.
- [ ] Ajouter une recherche dans les titres et les messages.
- [ ] Ajouter un tri par activité récente.
- [ ] Prévoir un état vide et un état de chargement dédiés.

### 5.5 Persistance et migration

- [x] Définir un schéma versionné pour les conversations.
- [x] Migrer les données existantes de `leanna.home-chat.v1` sans supprimer la source.
- [x] Valider les données lues avant de les afficher.
- [x] Gérer les données corrompues sans faire planter le dashboard.
- [ ] Définir une politique de rétention et une limite de stockage.
- [ ] Étudier une persistance via le backend local/SQLite si les conversations doivent être durables et partagées entre fenêtres.
- [ ] Éviter de stocker les clés API ou secrets dans l'historique.
- [ ] Ajouter une option d'export et de suppression des données.

**Décision d'architecture à prendre :** conserver localStorage pour un MVP mono-appareil, ou passer à une persistance SQLite via Tauri pour une gestion robuste, recherchable et migrable. Ne pas mélanger les deux sources sans stratégie de synchronisation définie.

---

**But :** rendre la discussion agréable et adaptée à un usage quotidien.

### 5.1 Rendu des messages

- [ ] Ajouter un rendu Markdown sûr pour les réponses assistant.
- [ ] Prendre en charge les blocs de code avec coloration syntaxique.
- [ ] Ajouter un bouton de copie par bloc de code.
- [x] Ajouter une action pour copier le contenu complet d'un message.
- [x] Préserver les retours à la ligne, listes, tableaux et liens.
- [ ] Ajouter un indicateur visuel de génération.
- [ ] Ajouter des timestamps lisibles et éventuellement une date de séparation.
- [ ] Prévoir un affichage adapté aux longues réponses et aux petits écrans.
- [ ] Ne jamais exécuter le HTML fourni par le modèle.

### 5.2 Composer

- [ ] Auto-ajuster la hauteur du champ jusqu'à une limite raisonnable.
- [ ] Conserver le raccourci Entrée / Maj+Entrée et le rendre configurable si nécessaire.
- [ ] Ajouter un compteur de caractères ou de tokens estimés si utile.
- [ ] Ajouter un bouton d'effacement du brouillon.
- [ ] Prévenir la perte d'un brouillon lors d'un changement de conversation.
- [ ] Ajouter un état désactivé explicite lorsqu'aucun modèle n'est configuré.
- [ ] Ajouter une confirmation avant de quitter une conversation avec une requête active, si le comportement de fermeture le permet.

### 5.3 Conversations multiples

- [ ] Remplacer l'historique unique par une liste de conversations.
- [ ] Ajouter création, sélection, renommage et suppression.
- [ ] Ajouter une date de dernière activité.
- [ ] Ajouter un titre automatique basé sur le premier message, modifiable manuellement.
- [ ] Ajouter une conversation vide prête à être utilisée.
- [ ] Ajouter une confirmation avant suppression.
- [ ] Ajouter une recherche dans les titres et les messages.
- [ ] Ajouter un tri par activité récente.
- [ ] Prévoir un état vide et un état de chargement dédiés.

### 5.4 Persistance et migration

- [ ] Définir un schéma versionné pour les conversations.
- [ ] Migrer les données existantes de `leanna.home-chat.v1`.
- [ ] Valider les données lues avant de les afficher.
- [ ] Gérer les données corrompues sans faire planter le dashboard.
- [ ] Définir une politique de rétention et une limite de stockage.
- [ ] Étudier une persistance via le backend local/SQLite si les conversations doivent être durables et partagées entre fenêtres.
- [ ] Éviter de stocker les clés API ou secrets dans l'historique.
- [ ] Ajouter une option d'export et de suppression des données.

**Décision d'architecture à prendre :** conserver localStorage pour un MVP mono-appareil, ou passer à une persistance SQLite via Tauri pour une gestion robuste, recherchable et migrable. Ne pas mélanger les deux sources sans stratégie de synchronisation définie.

---

## 6. Phase 2 — Contrôle du modèle et du contexte (P1)

**But :** donner à l'utilisateur le contrôle de la génération sans complexifier le parcours simple.

### 6.1 Paramètres par conversation

- [ ] Choisir un modèle OpenRouter par conversation.
- [ ] Conserver le modèle par défaut comme valeur initiale.
- [ ] Afficher le fournisseur, le nom du modèle et les principales capacités.
- [ ] Ajouter un sélecteur de température.
- [ ] Ajouter une limite de tokens de sortie.
- [ ] Afficher un avertissement pour les modèles indisponibles ou non configurés.
- [ ] Permettre de revenir rapidement au modèle par défaut.

### 6.2 Gestion du contexte

- [ ] Définir une stratégie explicite de sélection des messages à envoyer.
- [ ] Afficher le nombre de messages et une estimation du contexte utilisé.
- [ ] Ajouter une limite configurable d'historique envoyé au modèle.
- [ ] Prévenir lorsque le contexte approche de la limite du modèle.
- [ ] Ajouter une action pour démarrer une nouvelle conversation sans perdre l'ancienne.
- [ ] Préparer un mécanisme de résumé des conversations longues.
- [ ] Indiquer visuellement lorsqu'un résumé remplace une partie de l'historique.
- [ ] Conserver la possibilité de consulter l'historique complet local.

### 6.3 Instructions système

- [ ] Définir les instructions système de Leanna à un seul endroit.
- [ ] Permettre éventuellement des instructions personnalisées par conversation.
- [ ] Afficher clairement quelles instructions sont actives.
- [ ] Ne jamais envoyer une instruction utilisateur comme instruction système privilégiée.
- [ ] Tester les changements d'instructions sur une nouvelle requête.

**Critères d'acceptation**

- Le modèle utilisé est toujours identifiable.
- Les paramètres sont persistés avec la conversation.
- Le contexte envoyé est prévisible et ne dépasse pas arbitrairement la limite du modèle.
- Une conversation ancienne peut être reprise avec ses paramètres.

---

## 7. Phase 3 — Missions d'agents intégrées (P1/P2)

**But :** faire du chat une interface de pilotage des agents, et pas seulement un formulaire qui lance une mission.

### 7.1 Sélection et présentation des agents

- [ ] Ajouter une recherche et un filtre dans la liste des agents.
- [ ] Afficher nom, description, modèle et statut.
- [ ] Afficher les agents récemment utilisés et les favoris.
- [ ] Afficher un aperçu de la mission avant lancement.
- [ ] Permettre de revenir à Leanna sans perdre le brouillon.
- [ ] Prévoir un état clair si l'agent sélectionné est supprimé ou devient indisponible.

### 7.2 Suivi détaillé des exécutions

- [ ] Exploiter les événements `step`, `delta`, `usage` et `finished`.
- [ ] Afficher la progression et l'étape courante.
- [ ] Afficher les journaux d'exécution dans une zone repliable.
- [ ] Afficher tokens, coût et durée quand les données sont disponibles.
- [ ] Afficher le statut final : terminée, arrêtée ou en échec.
- [ ] Afficher les erreurs du runtime sans les mélanger à la réponse de l'agent.
- [ ] Ajouter un lien vers la fiche détaillée et l'historique de l'agent.
- [ ] Permettre de consulter une exécution terminée après redémarrage de l'application.

### 7.3 Actions sur une mission

- [ ] Arrêter une mission active.
- [ ] Mettre en pause et reprendre si le runtime confirme que ces actions sont prises en charge.
- [ ] Relancer une mission échouée.
- [ ] Dupliquer le prompt d'une mission passée.
- [ ] Copier le résultat final.
- [ ] Afficher une confirmation pour les actions irréversibles.
- [ ] Prévenir les doubles lancements accidentels.

### 7.4 Historique des missions dans le chat

- [ ] Associer chaque mission à la conversation qui l'a déclenchée.
- [ ] Conserver l'identifiant de run et l'identifiant de l'agent.
- [ ] Afficher un résumé de l'exécution dans le fil de discussion.
- [ ] Pouvoir ouvrir le détail complet d'une exécution.
- [ ] Distinguer une réponse de chat d'un résultat de mission.

**Critères d'acceptation**

- L'utilisateur sait quel agent travaille, sur quelle mission et dans quel état.
- Une mission terminée reste consultable après redémarrage.
- Les informations de coût et de progression ne sont affichées que lorsqu'elles sont disponibles.

---

## 8. Phase 4 — Productivité avancée (P2)

### 8.1 Pièces jointes et fichiers

- [ ] Ajouter l'envoi de fichiers texte et de documents compatibles.
- [ ] Afficher le nom, le type et la taille des fichiers joints.
- [ ] Ajouter une action pour retirer une pièce jointe avant envoi.
- [ ] Définir les formats et tailles autorisés.
- [ ] Vérifier les fichiers côté application avant de les transmettre.
- [ ] Définir si les fichiers sont envoyés à OpenRouter, à un agent local ou indexés localement.
- [ ] Ajouter une gestion explicite des erreurs d'extraction.
- [ ] Ne jamais envoyer un fichier sans action explicite de l'utilisateur.

### 8.2 Prompts et modèles de mission

- [ ] Ajouter des prompts prédéfinis.
- [ ] Ajouter des modèles de mission par agent.
- [ ] Permettre d'enregistrer un prompt comme favori.
- [ ] Ajouter des suggestions contextuelles dans l'état vide.
- [ ] Permettre de réutiliser un prompt d'une conversation précédente.

### 8.3 Recherche et navigation

- [ ] Recherche globale dans les conversations.
- [ ] Filtres par agent, modèle, statut et période.
- [ ] Navigation vers le message correspondant.
- [ ] Liens internes vers une mission ou un agent.
- [ ] Export d'une conversation en Markdown ou JSON.

### 8.4 Coûts et quotas

- [ ] Afficher le coût estimé de chaque réponse quand disponible.
- [ ] Afficher le coût d'une mission agent.
- [ ] Afficher le total par conversation.
- [ ] Avertir avant une limite de budget configurable.
- [ ] Ajouter un filtre par période.
- [ ] Préciser quand un coût est estimé et quand il est fourni par le fournisseur.
- [ ] Ne pas présenter une estimation comme une facturation définitive.

---

## 9. Phase 5 — Fonctions avancées (P3)

Ces fonctionnalités ne doivent être engagées qu'après stabilisation des phases précédentes.

- [ ] Conversations épinglées et archivées.
- [ ] Dossiers ou espaces de travail.
- [ ] Conversations liées à un projet.
- [ ] Comparaison de réponses entre plusieurs modèles.
- [ ] Routage automatique vers un agent selon l'intention, avec confirmation avant lancement.
- [ ] Enchaînement de plusieurs agents dans un workflow.
- [ ] Planification d'une mission depuis le chat.
- [ ] Notifications de fin d'exécution.
- [ ] Mode vocal, si les API et l'expérience produit le justifient.
- [ ] Partage/export contrôlé d'une conversation.
- [ ] Raccourcis clavier globaux.
- [ ] Recherche sémantique dans les conversations, après définition d'une politique de stockage et de confidentialité.

---

## 10. Architecture technique recommandée

### 10.1 Découpage du frontend\n\nLa page de chat doit être une page de premier niveau, rendue par la route `/chat`. Le dashboard ne doit pas embarquer le composant de chat. Le composant `ChatWorkspace` reste un composant métier/présentation réutilisable monté depuis la page dédiée. La navigation principale fournit le point d'entrée vers cette route.

Éviter de laisser toute la logique dans `ChatWorkspace`. Découpage cible possible :

```text
src/
  components/
    chat/
      chat-page.tsx\n      chat-workspace.tsx
      chat-sidebar.tsx
      chat-conversation.tsx
      chat-message.tsx
      chat-composer.tsx
      chat-model-picker.tsx
      chat-run-status.tsx
      chat-empty-state.tsx
  hooks/
    use-chat-conversations.ts
    use-chat-stream.ts
    use-chat-persistence.ts
    use-chat-model.ts
  services/
    chat/
      conversation-store.ts
      chat-orchestrator.ts
      chat-context.ts
      chat-migrations.ts
```

Ce découpage est une cible indicative : conserver les conventions du dépôt et éviter de créer une abstraction pour un seul usage sans bénéfice mesurable.

### 10.2 Modèle de données cible

Exemple conceptuel à adapter au stockage retenu :

```ts
type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  modelId: string;
  temperature?: number;
  maxTokens?: number;
  messages: ChatMessageRecord[];
};

type ChatMessageRecord = {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  status: "pending" | "streaming" | "completed" | "cancelled" | "failed";
  createdAt: string;
  requestId?: string;
  runId?: string;
  agentId?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    costUsd: number | null;
  };
  error?: {
    code?: string;
    message: string;
  };
};
```

Règles :

- Les identifiants sont stables et uniques.
- Les dates sont stockées en ISO 8601.
- Les états sont discriminés par type, pas déduits du contenu.
- Les champs d'usage sont optionnels.
- Les données persistées sont validées à la lecture.
- Les secrets ne font jamais partie de ce modèle.

### 10.3 Orchestration

Créer une couche d'orchestration qui gère le cycle de vie des requêtes :

1. valider le prompt, le modèle et la conversation ;
2. créer le message utilisateur et le message assistant en attente ;
3. construire le contexte ;
4. démarrer le transport OpenRouter ou l'exécution agent ;
5. appliquer les événements au bon message ;
6. finaliser le statut et les métadonnées ;
7. persister le résultat ;
8. libérer les ressources même en cas d'erreur.

Les transports OpenRouter et agents doivent rester distincts : ils n'ont pas les mêmes événements ni les mêmes capacités de pause, reprise et annulation.

### 10.4 Persistance

Comparer deux options avant implémentation :

| Option | Avantages | Limites |
|---|---|---|
| localStorage versionné | Simple, rapide, pas de migration backend | Quota limité, pas adapté à une recherche importante ni à plusieurs fenêtres |
| SQLite via Tauri | Durable, requêtes, migrations, volume supérieur | Commandes Rust, migrations et tests supplémentaires |

Décision recommandée : si l'historique devient une fonctionnalité centrale, privilégier SQLite. Prévoir une migration depuis `leanna.home-chat.v1` et une stratégie de sauvegarde/export.

### 10.5 Sécurité et confidentialité

- Ne jamais envoyer la clé OpenRouter au frontend sous forme de donnée persistée.
- Conserver le stockage du secret dans le Credential Manager, comme le fait déjà le service existant.
- Ne pas journaliser les prompts complets ni les secrets dans les logs techniques par défaut.
- Échapper et assainir le rendu Markdown ; interdire l'exécution de HTML arbitraire.
- Définir une politique de conservation et de suppression des conversations.
- Demander un consentement explicite avant tout partage ou envoi de fichiers.
- Limiter la taille des prompts et pièces jointes.
- Traiter le contenu reçu des modèles et des agents comme une donnée non fiable.

---

## 11. Qualité, tests et observabilité

### Tests unitaires

- Construction du contexte et troncature.
- Migration de l'ancien historique.
- Validation des données persistées.
- Transitions d'état d'un message.
- Agrégation des tokens et coûts.
- Gestion des erreurs typées.

### Tests d'intégration

- OpenRouter : succès, streaming, réponse vide, erreur, annulation.
- Agents : lancement, étapes, deltas, usage, fin, échec et arrêt.
- Persistance : création, rechargement, suppression et migration.
- Changement de conversation pendant une requête.
- Redémarrage de l'application avec une exécution précédemment active.

### Tests UI

- Premier lancement sans configuration OpenRouter.
- Chat avec Leanna.
- Sélection d'un agent.
- Mission en cours et mission terminée.
- Arrêt et erreur d'arrêt.
- Historique vide, long et corrompu.
- Affichage mobile et fenêtre étroite.
- Navigation clavier et accessibilité des contrôles.

### Observabilité

Suivre, sans enregistrer le contenu sensible :

- nombre de requêtes ;
- taux de réussite et d'échec ;
- temps jusqu'au premier token ;
- durée totale ;
- taux d'annulation ;
- erreurs par catégorie ;
- tokens et coûts lorsque disponibles.

---

## 12. Indicateurs de réussite

| Indicateur | Cible initiale |
|---|---|
| Tests automatisés | Tous les tests passent sur CI |
| Régression typecheck/build | Aucune |
| Requête interrompue | État final cohérent avec le runtime |
| Perte de messages | Aucune perte lors d'un rechargement normal après persistance confirmée |
| Mélange de réponses | Aucun événement d'une requête ne modifie une autre réponse |
| Coût affiché | Toujours marqué comme estimé ou fournisseur |
| Accessibilité | Contrôles utilisables au clavier et libellés accessibles |
| Erreurs | Chaque erreur critique possède un état visible et une action adaptée |

Les cibles chiffrées de performance devront être mesurées sur des scénarios réels avant d'être figées.

---

## 13. Ordre de livraison proposé

| Lot | Contenu | Priorité | Dépendance |
|---|---|---:|---|
| 1 | États des messages, erreurs typées, cycle de vie du streaming | P0 | Aucune |
| 2 | Annulation robuste et tests des événements tardifs | P0 | Lot 1 |
| 3 | Persistance versionnée et migration de l'historique | P0/P1 | Décision stockage |
| 4 | Route dédiée `/chat`, entrée de navigation et retrait du dashboard | P1 | Routage existant |\n| 5 | Rendu Markdown, code et actions de copie | P1 | Sécurité du rendu |
| 6 | Conversations multiples et navigation | P1 | Lot 3 et route dédiée |
| 7 | Choix du modèle et paramètres par conversation | P1 | Lot 6 |
| 8 | Suivi complet des missions agent et récupération d'état | P1 | Lots 1 et 2 |
| 9 | Contexte, limites de tokens et résumés | P2 | Lots 3 et 7 |
| 10 | Recherche, prompts favoris et export | P2 | Lot 6 |
| 11 | Pièces jointes, workflows multi-agents et planification | P3 | Architecture et sécurité validées |

### Découpage en PR

Privilégier des PR petites et indépendantes :

- **PR A — Chat reliability :** états, erreurs, annulation, tests.
- **PR B — Conversation storage :** schéma, migration, persistance.
- **PR C — Chat route :** page dédiée `/chat`, navigation et retrait du chat du dashboard.\n- **PR D — Chat UX :** Markdown, composer, copie, responsive.
- **PR E — Multi-conversations :** sidebar, création, renommage, suppression.
- **PR F — Model controls :** modèle et paramètres par conversation.
- **PR G — Agent runs :** progression, logs, coûts, historique et récupération.
- **PR H — Context management :** estimation, troncature et résumé.
- **PR I — Productivity :** recherche, prompts, export et pièces jointes.

Ne pas regrouper toute la roadmap dans une seule PR.

---

## 14. Definition of Done

Une fonctionnalité est considérée terminée lorsque :

- [ ] le comportement attendu est décrit et validé ;
- [ ] les états de chargement, vide, succès et erreur sont traités ;
- [ ] les erreurs sont compréhensibles et ne masquent pas les données ;
- [ ] les données persistées sont validées et migrables ;
- [ ] les contrôles sont accessibles au clavier ;
- [ ] les tests unitaires ou d'intégration pertinents sont ajoutés ;
- [ ] `pnpm typecheck` passe ;
- [ ] `pnpm test` passe ;
- [ ] `pnpm build` passe ;
- [ ] une vérification manuelle du parcours concerné est effectuée ;
- [ ] la documentation est mise à jour si le comportement ou la configuration change.

---

## 15. Hors périmètre initial

Pour éviter de disperser le développement, ne pas commencer par :

- un système de collaboration multi-utilisateur ;
- une synchronisation cloud des conversations ;
- un moteur de mémoire vectorielle ;
- un marketplace de prompts ;
- un orchestrateur multi-agents autonome ;
- un mode vocal complet.

Ces sujets pourront être réévalués après validation de l'usage du chat, de la persistance et de la fiabilité des missions.

---

## 16. Première étape recommandée

Commencer par le **Lot 1 — Chat reliability**.

Avant d'ajouter de nouvelles fonctions, extraire le cycle de vie des requêtes du composant React, définir les états de message, exploiter les événements complets des agents et écrire des tests sur les cas suivants :

1. réponse OpenRouter avec plusieurs deltas ;
2. réponse OpenRouter sans contenu ;
3. erreur avant le premier delta ;
4. erreur après un delta ;
5. annulation pendant le streaming ;
6. lancement agent avec événements `step`, `delta`, `usage`, `finished` ;
7. arrêt agent avant et après réception du `runId` ;
8. événement tardif après changement de conversation.

Une fois ces cas fiables, la construction des conversations multiples et de l'expérience avancée reposera sur un socle nettement plus sûr.


## Correctif après validation Windows — sélection des conversations
- Le contrôle Windows a confirmé `pnpm typecheck` et `pnpm build` réussis ; le build transforme 2 478 modules. L'avertissement Vite sur le chunk principal de 580,71 kB reste non bloquant.
- Un test UI supposait à tort que la première conversation était toujours l'ancienne. Le tri par activité récente place normalement la nouvelle conversation active en tête.
- Le test sélectionne désormais la conversation précédente via `aria-current`, sans dépendre de l'ordre de tri.
- Validation Windows du correctif en attente : `pnpm typecheck`, `pnpm test`, `pnpm build`.


## Validation Windows — gestion multi-conversations (commit `9a5c30e`)
Validation utilisateur confirmée :
- `pnpm typecheck` : réussi.
- `pnpm test` : **77 tests réussis, 0 échec** (9 fichiers).
- `pnpm build` : réussi (2 478 modules transformés).
- Avertissement Vite non bloquant : bundle principal de 580,71 kB (> 500 kB).

Le test de changement de conversation sélectionne désormais l'onglet précédent via `aria-current`, sans dépendre de l'ordre de tri. La PR #34 reste ouverte, en brouillon et non fusionnée.
