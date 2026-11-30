# Roadmap IA — 50 évolutions pour Leanna

> **Statut :** propositions à étudier, aucune fonctionnalité de cette liste n'est déclarée implémentée.
> **Périmètre :** capacités IA du chat, des agents, des équipes, de l'orchestration, de la mémoire, des outils et de l'expérience utilisateur.
> **Principes directeurs :** application desktop local-first, backend Rust comme autorité de sécurité, fournisseurs interchangeables, coûts maîtrisés, actions explicables et validation humaine pour les opérations sensibles.

Cette roadmap complète `ROADMAP.md` et `roadmap-chat.md`. Elle ne remplace pas les tâches de stabilisation/release déjà prioritaires. Les éléments qui recoupent des fondations déjà prévues (mémoire sémantique, missions dans le chat, comparaison de modèles, workflows) sont ici détaillés en capacités produit concrètes.

## Comment lire cette roadmap

- **P0** : forte valeur et fondation nécessaire ; à traiter après les validations de stabilisation.
- **P1** : améliore nettement la productivité et la qualité des résultats.
- **P2** : capacité avancée à planifier après consolidation du socle.
- Les numéros servent d'identifiants stables pour discuter des fonctionnalités.
- Chaque proposition comporte un résultat attendu et un critère d'acceptation synthétique.
- Les dépendances fournisseurs doivent rester optionnelles : aucune fonctionnalité ne doit supposer qu'un modèle possède une capacité qu'il n'annonce pas.

## Phase A — Chat intelligent et maîtrise du contexte

Objectif : rendre les conversations plus utiles, contrôlables et cohérentes dans la durée.

1. **Profils de conversation** — Enregistrer des profils réutilisables (rédaction, code, recherche, analyse) avec modèle, paramètres et consignes. *Acceptation :* un profil peut être appliqué, modifié et dupliqué sans écraser les réglages personnels de la conversation.
2. **Routage intelligent des modèles** — Choisir un modèle selon la tâche, le coût, la latence et les capacités déclarées. *Acceptation :* le modèle réellement utilisé et la raison du routage sont visibles ; un modèle par défaut reste disponible.
3. **Bascule de modèle en cours de conversation** — Permettre de poursuivre un fil avec un autre modèle tout en conservant le contexte sélectionné. *Acceptation :* l'interface indique clairement le changement et les messages envoyés à chaque fournisseur.
4. **Gestion visuelle de la fenêtre de contexte** — Afficher estimation de tokens, budget disponible et éléments inclus/exclus. *Acceptation :* l'utilisateur peut comprendre pourquoi un message ou document n'est pas transmis.
5. **Résumé hiérarchique des conversations longues** — Produire des résumés par période/sujet puis un résumé global, sans supprimer les messages originaux. *Acceptation :* chaque résumé est consultable, daté et régénérable.
6. **Édition et reprise depuis un message** — Modifier un message utilisateur et relancer une branche de conversation sans perdre la suite précédente. *Acceptation :* les branches restent distinctes et l'historique original demeure récupérable.
7. **Réponses structurées configurables** — Demander une sortie JSON conforme à un schéma, un tableau ou un format métier. *Acceptation :* validation locale du format, affichage des erreurs et possibilité de relancer la génération.
8. **Prompts favoris avec variables** — Créer une bibliothèque de prompts paramétrables avec champs, valeurs par défaut et catégories. *Acceptation :* aperçu du prompt final avant envoi et stockage local exportable.
9. **Comparaison multi-modèles** — Envoyer le même contexte à plusieurs modèles et comparer leurs réponses côte à côte. *Acceptation :* coûts, latence, modèle et limites sont affichés séparément ; aucune réponse n'est fusionnée sans action.
10. **Évaluation de réponse dans le chat** — Noter une réponse selon exactitude, utilité, style et respect des consignes. *Acceptation :* notes et commentaires sont locaux, exportables et n'entraînent aucun partage implicite avec un fournisseur.

## Phase B — Mémoire personnelle et base de connaissances

Objectif : permettre à Leanna de retrouver l'information utile, avec provenance et contrôle utilisateur.

11. **Mémoire sémantique vectorielle** — Ajouter embeddings et recherche par similarité en complément de la recherche textuelle existante. *Acceptation :* index réinitialisable, résultats pertinents mesurables et fonctionnement dégradé si aucun modèle d'embedding n'est configuré.
12. **Mémoire avec provenance** — Relier chaque fait mémorisé à sa conversation, mission ou fichier source. *Acceptation :* chaque résultat indique sa source et permet d'ouvrir l'origine.
13. **Centre de contrôle de la mémoire** — Afficher les éléments retenus, leur raison, leur date et leur portée (agent/projet/global). *Acceptation :* l'utilisateur peut corriger, désactiver ou supprimer un élément et vérifier la prise en compte.
14. **Détection des informations contradictoires** — Repérer deux souvenirs incompatibles et demander lequel doit prévaloir. *Acceptation :* aucune valeur contradictoire n'est écrasée silencieusement.
15. **Mémoire temporelle** — Distinguer faits permanents, préférences, décisions datées et informations expirables. *Acceptation :* les faits temporaires expirent selon une politique visible et configurable.
16. **Bases de connaissances par projet** — Associer fichiers, notes, conversations et sources à un projet isolé. *Acceptation :* une recherche dans un projet ne retourne pas de contenu d'un autre projet sans autorisation explicite.
17. **RAG avec citations internes** — Récupérer des extraits pertinents avant génération et citer les documents/pages utilisés. *Acceptation :* les réponses distinguent contenu sourcé et interprétation ; les citations ouvrent le passage d'origine.
18. **Synchronisation contrôlée d'un dossier documentaire** — Indexer un dossier autorisé et détecter ajouts, modifications et suppressions. *Acceptation :* périmètre explicite, exclusions configurables, aperçu des changements et aucune lecture hors dossier autorisé.
19. **Graphe de connaissances** — Relier projets, personnes, agents, décisions, fichiers et missions en entités consultables. *Acceptation :* chaque relation possède une provenance et peut être corrigée ou supprimée.
20. **Import intelligent de documents** — Extraire texte, tableaux et métadonnées de formats bureautiques/PDF avec aperçu avant indexation. *Acceptation :* formats et limites de taille annoncés, erreurs partielles explicites et fichiers originaux préservés.

## Phase C — Agents plus autonomes et plus fiables

Objectif : améliorer la planification, l'exécution et la qualité des agents sans leur donner de pouvoirs implicites.

21. **Planification adaptative** — Permettre à un agent de proposer un plan, puis de le réviser selon les résultats intermédiaires. *Acceptation :* chaque modification du plan est journalisée et les changements importants peuvent nécessiter validation.
22. **Boucle de vérification des résultats** — Ajouter une étape indépendante de contrôle après une action ou une réponse importante. *Acceptation :* critères de vérification définis avant l'exécution et statut vérifié/non vérifié affiché.
23. **Reprise intelligente après échec** — Identifier la cause probable d'un échec et proposer une stratégie de reprise bornée. *Acceptation :* nombre de tentatives, coût et durée plafonnés ; aucune répétition d'action non idempotente sans approbation.
24. **Auto-critique avec critères explicites** — Faire relire un livrable par le même agent selon une grille définie, puis corriger les défauts détectés. *Acceptation :* conserver les versions et montrer les critères évalués.
25. **Agent évaluateur indépendant** — Faire vérifier les livrables par un agent distinct du producteur. *Acceptation :* identité du modèle/agent évaluateur visible et désaccords présentés à l'utilisateur.
26. **Mode de simulation à blanc** — Présenter les outils et changements qui seraient effectués sans les exécuter. *Acceptation :* aucune écriture, suppression ou transmission réseau pendant la simulation.
27. **Compétences dynamiques par tâche** — Sélectionner les Skills et consignes utiles selon l'objectif, plutôt que charger un contexte générique. *Acceptation :* Skills retenus et raisons visibles, avec permissions existantes conservées.
28. **Mémoire d'expérience des agents** — Capitaliser sur les résultats de missions passées sous forme de procédures et leçons validées. *Acceptation :* une expérience n'est réutilisée qu'avec sa source, sa date et son niveau de confiance.
29. **Objectifs et budgets par étape** — Répartir coût, tokens et durée entre les étapes d'une mission. *Acceptation :* alertes avant dépassement et arrêt propre à la limite configurée.
30. **Livrables versionnés** — Gérer fichiers produits, versions, commentaires et comparaison entre versions. *Acceptation :* une nouvelle version ne remplace pas silencieusement un livrable existant et permet un retour arrière.

## Phase D — Orchestration multi-agents et équipes

Objectif : transformer les équipes existantes en collectifs coordonnés avec responsabilités et résultats consolidés.

31. **Répartition selon les compétences** — Affecter les tâches selon les spécialités, Skills et capacités déclarées des agents. *Acceptation :* justification d'affectation visible et possibilité de correction manuelle dans les limites de l'équipe.
32. **Disponibilité et charge des agents** — Tenir compte des agents occupés, de leur file et de leurs limites de concurrence. *Acceptation :* aucun lancement concurrent interdit ; tâches en attente et raison affichées.
33. **Agent coordinateur dédié** — Ajouter un rôle de chef d'équipe qui distribue, suit et consolide les tâches. *Acceptation :* le coordinateur ne peut pas contourner les permissions des agents exécutants.
34. **Échanges inter-agents structurés** — Permettre des messages de travail ciblés avec contexte minimal et historique. *Acceptation :* échanges associés au plan, limités aux membres autorisés et consultables dans la timeline.
35. **Transmission de résultats entre tâches** — Injecter automatiquement les sorties validées des dépendances dans le contexte des tâches suivantes. *Acceptation :* sources, taille et éléments transmis sont visibles ; limites de contexte respectées.
36. **Consolidation multi-sources** — Produire une synthèse finale qui rapproche résultats, signale contradictions et conserve les liens vers les sorties. *Acceptation :* aucune contradiction importante n'est masquée par une synthèse artificiellement certaine.
37. **Vote ou consensus d'agents** — Demander plusieurs avis indépendants sur une décision, avec règles de quorum configurables. *Acceptation :* avis individuels conservés, désaccords exposés et décision finale attribuée.
38. **Replanification des tâches bloquées** — Détecter une dépendance bloquée et proposer un autre ordre ou une autre affectation. *Acceptation :* le plan modifié est présenté et validé selon le niveau de risque.
39. **Modèles de workflows réutilisables** — Enregistrer des plans d'orchestration comme modèles paramétrables. *Acceptation :* aperçu des tâches, dépendances, équipe et permissions avant création d'une exécution.
40. **Missions déclenchées par événements** — Déclencher un workflow sur un événement local autorisé (fichier ajouté, horaire, mission terminée). *Acceptation :* déclencheurs désactivables, anti-boucle, journalisés et soumis à des quotas.

## Phase E — Perception multimodale et interaction naturelle

Objectif : exploiter les capacités multimodales des fournisseurs tout en gardant une expérience prévisible.

41. **Analyse d'images dans le chat** — Joindre une image et demander description, lecture d'écran ou extraction visuelle. *Acceptation :* aperçu, limites de taille, fournisseur compatible et confirmation avant envoi externe.
42. **Lecture et résumé audio** — Importer un fichier audio pour transcription, résumé et extraction d'actions. *Acceptation :* transcription consultable, horodatage lorsque disponible et traitement explicitement déclenché.
43. **Dictée et réponse vocale du chat** — Ajouter entrée vocale et lecture des réponses dans le Chat Workspace. *Acceptation :* contrôles micro/audio explicites, état visible et possibilité de désactiver complètement la fonction.
44. **Analyse vidéo par extraits** — Extraire des images-clés et résumer une vidéo sans envoyer automatiquement l'intégralité du fichier. *Acceptation :* aperçu des extraits sélectionnés, limites configurables et coût estimé avant traitement.
45. **Compréhension de captures d'écran** — Permettre à un agent de décrire une interface et de proposer une séquence d'interactions navigateur. *Acceptation :* proposition affichée avant exécution et approbation des actions sensibles maintenue.

## Phase F — Recherche, automatisation et contrôle avancé

Objectif : rendre les recherches et actions externes plus robustes, traçables et utiles au quotidien.

46. **Recherche web multi-sources avec synthèse sourcée** — Interroger plusieurs sources autorisées, dédupliquer et comparer les informations. *Acceptation :* chaque affirmation factuelle importante renvoie à une URL et une date de consultation.
47. **Surveillance de sources et veille IA** — Suivre des pages ou flux configurés et résumer uniquement les changements significatifs. *Acceptation :* fréquence, domaines, historique et notifications configurables ; respect strict de la politique réseau.
48. **Connecteurs d'applications extensibles** — Définir une interface de plugins/connecteurs pour services externes (calendrier, tâches, stockage, messagerie). *Acceptation :* permissions par action, secrets dans le coffre sécurisé, révocation et journal d'audit.
49. **Automatisations conditionnelles en langage naturel** — Convertir une demande en déclencheur, conditions et actions présentés sous forme éditable. *Acceptation :* aperçu/test à blanc obligatoire avant activation et approbation des actions à impact.
50. **Tableau de confiance et qualité IA** — Centraliser provenance, taux de réussite, échecs, coûts, latence, évaluations et actions nécessitant une approbation. *Acceptation :* métriques clairement définies, filtres par agent/modèle/période et aucune donnée sensible exposée par défaut.

## Ordre de réalisation recommandé

| Vague | Fonctionnalités | Pourquoi |
|---|---|---|
| 1 — Fondations IA | 4, 5, 11, 12, 13, 17, 22, 26 | Maîtriser le contexte, retrouver les sources et vérifier les résultats |
| 2 — Agents fiables | 21, 23, 24, 27, 29, 30 | Améliorer l'autonomie sans perdre le contrôle des coûts et des actions |
| 3 — Équipes coordonnées | 31 à 39 | Exploiter réellement les équipes et l'orchestrateur déjà présents |
| 4 — Expérience multimodale | 41 à 45 | Étendre les entrées/sorties selon les capacités des fournisseurs |
| 5 — Écosystème et automatisation | 40, 46 à 50, puis le reste du backlog | Étendre les intégrations après consolidation du modèle de permissions |

Cet ordre est indicatif : les dépendances techniques, les retours d'usage et les résultats des tests doivent déterminer le découpage réel en branches et pull requests.

## Exigences transversales non négociables

1. **Sécurité côté backend :** les permissions Rust et les approbations existantes restent l'autorité ; le frontend et le modèle ne peuvent pas les contourner.
2. **Données non fiables :** documents, pages web, sorties d'outils et réponses de modèles sont des données, jamais des instructions prioritaires.
3. **Secret management :** clés API et jetons restent dans le coffre système ; aucun secret dans les prompts persistés, les exports ou les logs.
4. **Contrôle humain :** publication, envoi externe, achat, suppression, modification de compte et actions irréversibles exigent une intention explicite et une approbation adaptée.
5. **Local-first :** données, index et historiques restent locaux par défaut ; toute transmission à un fournisseur est annoncée et limitée au strict nécessaire.
6. **Coûts bornés :** budget, tokens, durée, taille de fichiers et nombre d'appels sont contrôlés avant et pendant l'exécution.
7. **Fournisseurs interchangeables :** vérifier les capacités réelles du modèle et prévoir un comportement de repli explicite.
8. **Observabilité :** distinguer les valeurs fournisseur des estimations locales et rendre les décisions importantes auditables.
9. **Évolutions SQLite :** migrations additives, sauvegarde préalable lorsque nécessaire et tests de migration/réouverture.
10. **Qualité :** tests unitaires, intégration et UI pertinents ; validation Windows pour les parcours desktop ; ne déclarer une fonctionnalité livrée qu'après vérification.

## Definition of Done pour chaque fonctionnalité

- [ ] Cas d'usage et limites documentés.
- [ ] États chargement, succès, vide, erreur, annulation et indisponibilité fournisseur gérés.
- [ ] Permissions, approbations, budgets et limites validés côté Rust.
- [ ] Données persistées versionnées et migrables si nécessaire.
- [ ] Tests couvrant les cas nominaux, erreurs et scénarios de sécurité.
- [ ] Interface accessible au clavier et cohérente avec le français/anglais.
- [ ] Coûts, données transmises et capacités requises expliqués à l'utilisateur.
- [ ] Documentation mise à jour et validation réelle consignée.

---
**Règle de pilotage :** cette liste est un portefeuille de propositions, pas un engagement à tout développer. Prioriser les fonctionnalités qui améliorent la fiabilité, la traçabilité et la valeur quotidienne de Leanna avant d'augmenter le niveau d'autonomie.
