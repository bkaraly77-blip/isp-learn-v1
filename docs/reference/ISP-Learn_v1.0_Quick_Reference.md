# ISP-Learn v1.0 — Référence Technique Rapide (Pour Antigravity)

> Source unique de vérité : Document de Référence Maître ISP-Learn v1.0 OFFICIELLE APPROUVÉE (9 décembre 2026).

## 1. Jalons
- **Jalon 1 (Priorité actuelle)** : PWA locale autonome (`IndexedDB` + `Service Worker`), Offline-First (textes/leçons/quiz légers en local), FR (LTR) / AR (RTL), WCAG 2.2 AA. **Zéro Backend.**
- **Porte J1 → J2** : Revue complète Jalon 1 + Étude comparative Backend/Hébergement (NR-03) + Accord explicite.
- **Jalon 2 (Hors périmètre actuel)** : Backend, Auth, RBAC serveur (6 rôles), Outbox Sync, Médias lourds P1, Assistant IA (RAG), Veille n8n, Espace éditorial.

## 2. Arborescence Cible (`src/`)
```text
src/
  app/                  # bootstrap, router, providers (i18n, theme)
  core/
    domain/             # entités, règles BR-01..16, 8 statuts
    application/        # interfaces repositories, cas d'usage partagés
    i18n/               # config i18next, dictionnaires fr/ar
    infrastructure/     # Dexie/IndexedDB, PWA SW, export/import JSON
  modules/
    home/               # M01 Accueil
    catalog/            # M02-M03 Formations, Domaines & Compétences
    content-reader/     # M04 Lecteur pédagogique dédié
    library/            # M05 Bibliothèque & Favoris
    assessments/        # M08 Évaluations (4 formats EVA-01)
    progress/           # M09 Progression (LearningEvent + ProgressProjection)
    weekly-plan/        # M10 Programme hebdomadaire souple
    recommendations/    # Recommandations explicables
    search/             # M15 Recherche globale locale FR/AR
    profile-settings/   # Profil local, thème, lecture, langue, données
    help-onboarding/    # Onboarding 3 étapes & Centre d'aide local
    scientific-watch/   # M06 (État honnête J1 / Actif J2)
    ai-assistant/       # M07 (État honnête J1 / Actif J2)
    editorial/          # M11-M13 (Préparé pour J2)
    sync/               # Désactivé en J1
    admin/              # J2 uniquement
  shared/
    ui/                 # Design System ISP-Learn (inspiré Nursio, WCAG AA)
    hooks/
    utils/
```

## 3. Règles Métier Clés (BR-01 à BR-16)
- **BR-01** : Ressource canonique unique (pas de duplication entre domaines et compétences).
- **BR-02 / BR-03** : Objectifs et critères d'achèvement définis à l'avance ; ressources facultatives non bloquantes.
- **BR-04** : Position de lecture (`reading_positions`) strictement séparée de la progression pédagogique (`learning_events` / `progress_projections`).
- **BR-05** : Programme hebdomadaire facultatif, modifiable, ignorable sans pénalité ni retard.
- **BR-06 / BR-07** : Double validation scientifique et pédagogique séparée (2 `ValidationReview`) obligatoire avant publication.
- **BR-08 / BR-09 / BR-10** : Revalidation sur modification substantielle ; versions publiées immuables.
- **BR-11** : L'IA et n8n ne publient ni ne valident jamais seules.
- **BR-12** : Recommandations explicables et réversibles.
- **BR-13 / BR-14** : Un quiz ne certifie pas la maîtrise clinique ; attestation facultative explicitement non certifiante.
- **BR-15 / BR-16** : Zéro donnée patient ; journalisation des actions sensibles (J2).

## 4. Cycle Éditorial Officiel (8 Statuts — Tome 2 §5.2)
`DRAFT`, `IN_REVIEW`, `REVISION_REQUIRED`, `READY_FOR_PUBLICATION`, `PUBLISHED`, `UPDATE_NEEDED`, `SUSPENDED`, `ARCHIVED`.
- `REJECTED` est un résultat de revue (`ValidationReview`), pas un 9e statut (redirige vers `REVISION_REQUIRED` ou `ARCHIVED` avec motif).
- `SUSPENDED` : retrait immédiat côté apprenant ; retour direct à `PUBLISHED` uniquement si absence d'erreur vérifiée, sinon nouvelle version `DRAFT` + revalidation.

## 5. Object Stores IndexedDB (Conception Propre — Tome 4 §9.2)
`app_metadata`, `user_preferences`, `taxonomy_catalog`, `learning_paths`, `resources_catalog`, `resource_contents`, `assessments_catalog`, `reading_positions`, `learning_events`, `progress_projections`, `assessment_attempts`, `favorites_and_plans`, `watch_items_cache`, `sync_outbox_meta` (préparé J1 / actif J2).
