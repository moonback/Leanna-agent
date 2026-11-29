# Gestion avancée des Skills

## Métadonnées du manifeste

Le système conserve le format `SKILL.md` et accepte les champs optionnels suivants dans son frontmatter YAML :

```yaml
---
name: react-expert
description: Expert React et TypeScript
version: 1.2.0
category: development
dependencies:
  - typescript-helper
---
```

- `name` et `description` restent les métadonnées de base.
- `version` est exposée dans la bibliothèque (valeur par défaut : `1.0.0`).
- `category` sert au filtrage (valeur par défaut : `general`).
- `dependencies` accepte une liste YAML simple ou une liste inline. Elle est actuellement informative : aucune installation automatique des dépendances n'est effectuée.

## Activation

L'état activé/désactivé est conservé dans `skills-state.json` dans le dossier de configuration de Leanna. Les Skills désactivés restent visibles dans la bibliothèque, mais sont exclus du contexte automatiquement injecté dans les missions.

## Sécurité et limites

L'import de dossier conserve les protections existantes : validation du `SKILL.md`, refus des liens symboliques, contrôle de profondeur et limite de taille. L'import ZIP/GitHub, les mises à jour distantes, les permissions granulaires, l'historique, les évaluations et la Marketplace nécessitent des composants dédiés et ne sont pas activés par cette première tranche.
