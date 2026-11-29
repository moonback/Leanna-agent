# Gestion avancée des Skills

## Métadonnées du manifeste

Le format natif reste `SKILL.md`. Les champs suivants sont acceptés dans le frontmatter :

```yaml
---
name: react-expert
description: Expert React et TypeScript
version: 1.2.0
category: development
dependencies:
  - typescript-helper
permissions:
  - filesystem.read
  - network
---
```

- `name` et `description` identifient le Skill.
- `version` est exposée dans la bibliothèque (défaut : `1.0.0`).
- `category` sert au filtrage (défaut : `general`).
- `dependencies` liste les autres Skills requis. Une dépendance absente ou désactivée empêche l'injection du Skill dans le contexte des missions.
- `permissions` accepte uniquement `filesystem.read`, `filesystem.write`, `network`, `shell` et `tools`.

## Installation et activation

La page `/skills` permet de créer un Skill personnalisé avec son nom, sa description, sa version, sa catégorie et ses instructions Markdown. Elle prend aussi en charge l'import depuis un dossier local et l'installation depuis un dépôt GitHub public. Pour GitHub, utiliser une URL de dépôt avec le fichier `SKILL.md` à sa racine, ou une URL de dossier au format `https://github.com/owner/repository/tree/branch/path/to/skill`.

L'import GitHub utilise l'API GitHub et les fichiers bruts HTTPS. Il refuse les liens symboliques et fichiers spéciaux, limite l'arborescence à 10 000 entrées, l'installation à 100 fichiers et 5 Mo, et valide les chemins avant écriture. Les branches dont le nom contient un slash ne sont pas encore prises en charge dans les URL de dossier.

L'état activé/désactivé est conservé dans `skills-state.json`. Les approbations sont conservées dans `skills-permissions.json`. L'historique des 500 dernières injections réussies est conservé dans `skills-history.json` ; l'interface affiche les 100 événements les plus récents. Les Skills désactivés, dont les dépendances sont indisponibles ou dont toutes les permissions déclarées ne sont pas approuvées, ne sont pas injectés dans les missions.


## Import ZIP

La page `/skills` accepte également les archives ZIP contenant un seul Skill. Le fichier `SKILL.md` peut être placé à la racine de l'archive ou dans un dossier dédié ; le frontmatter doit déclarer un champ `name` valide.

L'import vérifie les chemins avant extraction, refuse les traversées de répertoires, les liens symboliques et les fichiers spéciaux, et rejette les archives contenant plusieurs fichiers `SKILL.md`. Les limites sont de 10 Mo compressés, 100 entrées, 5 niveaux de profondeur et 5 Mo décompressés. `SKILL.md` reste limité à 256 Ko. L'extraction est réalisée dans un dossier temporaire de la bibliothèque, puis déplacée atomiquement après validation. Les fichiers existants ne sont jamais écrasés.

## Permissions : portée actuelle

Les permissions sont des déclarations et des approbations explicites qui conditionnent l'activation contextuelle du Skill. Elles ne constituent pas encore un sandbox ni un octroi direct de capacités système. Les outils Leanna conservent leurs propres contrôles de permission et d'approbation ; le contenu d'un Skill ne peut pas les contourner.

## Limites restantes

L'import ZIP, les mises à jour distantes automatiques, la résolution/installation automatique des dépendances, les évaluations, les adaptateurs GPT/Claude et la Marketplace restent à implémenter. Aucun script provenant d'un Skill n'est exécuté automatiquement.
