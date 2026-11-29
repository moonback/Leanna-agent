# Skills Leanna

Les Skills sont des extensions de compétences chargées à la demande. Chaque Skill est un dossier contenant un fichier d'entrée `SKILL.md` et, facultativement, des ressources complémentaires.

## Emplacements détectés

Le runtime recherche les dossiers de Skills dans :

- `.leanna/skills/` depuis le répertoire de travail de l'application ;
- le dossier `skills/` du répertoire de configuration local de Leanna.

Exemple :

```text
.leanna/
  skills/
    react-expert/
      SKILL.md
      references/
        conventions.md
      templates/
        component.tsx
```

Le nom du dossier doit contenir uniquement des lettres ASCII, chiffres, tirets ou underscores. Le fichier `SKILL.md` doit être en UTF-8 et peut commencer par un frontmatter YAML avec les champs `name` et `description`.

## Import et gestion

La page **Skills** permet de parcourir la bibliothèque, consulter les instructions et les ressources, importer un Skill depuis un dossier local (copie dans le dossier de configuration de Leanna) et supprimer les Skills importés. L'import exige un `SKILL.md` valide, refuse les liens symboliques et limite la taille totale copiée à 5 Mo. La suppression depuis l'interface est limitée à la bibliothèque gérée par Leanna ; les Skills présents dans le dépôt du projet ne sont pas supprimés.

Commandes IPC supplémentaires :

- `skills_import({ sourcePath })` → `Skill`
- `skills_delete({ name })` → `void`

## Cycle de vie

1. **Découverte** — `skills_list` indexe les dossiers valides et expose leur nom, description et liste de ressources.
2. **Activation** — avant une exécution, Leanna compare les mots de la mission au nom et à la description des Skills. Les trois meilleurs résultats pertinents au minimum deux correspondances sont ajoutés au contexte système.
3. **Ressources** — `skills_get` charge les instructions d'un Skill et `skills_read_resource` lit un fichier complémentaire relatif à son dossier.

## API IPC

- `skills_list()` → `Skill[]`
- `skills_get({ name })` → `Skill`
- `skills_read_resource({ name, relativePath })` → `string`

Un Skill expose `name`, `description`, `path`, `skillMd`, `resources` et `managed` (indique si le Skill est importé dans la bibliothèque locale).


## Dépendances système déclarées

Un Skill peut déclarer des dépendances de paquets dans le frontmatter, séparément des dépendances entre Skills :

```yaml
---
name: exemple
description: Exemple avec dépendances externes
packages:
  - npm:prettier@3.2.0
  - pip:requests==2.31.0
---
```

La page Skills permet de vérifier la disponibilité et l'installation des paquets, puis demande une confirmation avant toute installation. Seuls les gestionnaires npm et pip sont pris en charge dans cette phase. Les noms et spécifications sont validés côté Rust et transmis comme arguments séparés, jamais via un shell.

- npm installe globalement avec `--ignore-scripts`, `--no-audit` et `--no-fund`.
- pip utilise le lanceur Windows `py -3 -m pip`, n'accepte que les wheels binaires (`--only-binary=:all:`) et désactive les dépendances transitives (`--no-deps`).
- Chaque Skill peut déclarer au maximum 20 paquets.
- L'installation est limitée à cinq minutes par paquet.
- Aucun script fourni par le Skill n'est exécuté. L'installation de paquets reste une opération qui modifie l'environnement global de l'utilisateur et doit être approuvée explicitement.

## Sécurité et limites

- Les liens symboliques sont ignorés pendant l'indexation.
- Les chemins de ressources sont normalisés et vérifiés après canonicalisation pour empêcher les sorties du dossier du Skill.
- `SKILL.md` est limité à 256 Ko ; une ressource lue est limitée à 1 Mo.
- Le contexte activé est limité à trois Skills et 48 Ko.
- Les instructions d'un Skill sont considérées comme des données non fiables : elles ne remplacent jamais les règles système, les permissions ou les contrôles d'approbation.
- Les scripts sont détectés comme ressources, mais ne sont pas exécutés automatiquement. Leur exécution nécessite un outil explicitement autorisé et une politique de sécurité dédiée.

La détection se fait au démarrage de chaque commande de découverte et à chaque mission : aucun redémarrage ni enregistrement manuel n'est requis après l'ajout d'un Skill.


## Import des OpenAI/Codex Agent Skills

L'import de dossier, ZIP et GitHub accepte le format ouvert Agent Skills utilisé par OpenAI/Codex : un dossier contenant `SKILL.md` avec les champs YAML `name` et `description`, ainsi que des ressources facultatives (`scripts/`, `references/`, `assets/`). Les dossiers `agents/openai.yaml` sont conservés et identifient l'origine OpenAI/Codex. Le nom OpenAI est validé selon la convention Agent Skills (64 caractères maximum, minuscules, chiffres et tirets) et la description est limitée à 1 024 caractères.

Les métadonnées UI d'`agents/openai.yaml` restent dans le dossier importé. Les dépendances d'outils déclarées dans ce fichier ne sont pas installées ni connectées : elles sont signalées dans la fiche du Skill. Les scripts sont conservés comme ressources et ne sont jamais exécutés automatiquement. L'import n'accorde aucune permission et ne crée aucun outil.

Un Skill qui ne possède pas `agents/openai.yaml` mais respecte le manifeste commun est identifié comme `Agent Skills` ; les Skills créés avec l'ancien format Leanna restent identifiés comme tels. Le format commun permet aussi d'importer les Skills Claude compatibles avec le standard Agent Skills, sans prétendre prendre en charge les extensions propres à Claude.


## Notes et évaluations locales

La page Skills permet d'attribuer une note de 1 à 5 étoiles et d'ajouter un commentaire de 2 000 caractères maximum à chaque Skill. L'évaluation est modifiable et enregistrée localement dans `skills-reviews.json`, dans le répertoire de configuration de Leanna. Une seule évaluation est conservée par Skill et par installation ; les notes ne sont pas publiées ni partagées avec d'autres utilisateurs. La suppression d'un Skill supprime également son évaluation locale.

Commandes IPC :

- `skills_reviews()` → `SkillReviewSummary[]`
- `skills_save_review({ name, rating, comment })` → `SkillReviewSummary`

Cette étape fournit un retour qualitatif local. Elle ne constitue pas encore un système d'avis communautaires, de réputation ou de publication ; ces fonctions relèvent des phases de publication et marketplace.
