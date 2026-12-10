# ISP-Learn — Feuille de Route Jalon 2 (`J2-Roadmap`)

- **Statut** : `ACCEPTÉ — Exécution J2 Phase 1 en cours`
- **Date** : `2026-12-10`
- **Référence socle gelée** : Tag `v1.0-j1` (PWA locale autonome, zéro backend, 4 couches, FR/AR, WCAG 2.2 AA)
- **Documents d'architecture associés** :
  - [ADR-001 — Backend, Hébergement PWA & Socle Connecté](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-001-backend-hosting.md)
  - [ADR-002 — Contrat Outbox Sync](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-002-outbox-sync.md)
  - [ADR-003 — Contrats Veille scientifique & Assistant IA](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-003-connected-features.md)

---

## 1. Principes de Pilotage du Jalon 2

1. **Lots courts, séquentiels et vérifiables** : chaque phase constitue un lot borné exécuté avec `/implement-lot` et clôturé par `/verify-lot` (`typecheck`, `lint`, `test`, `build`).
2. **Non-régression J1 permanente** : à l'issue de chaque phase, l'application doit rester **100 % utilisable hors-ligne et sans compte obligatoire** (mode local J1 préservé).
3. **Respect strict des 4 couches** : `Presentation` ne dépend jamais directement de `@supabase/supabase-js` ni de `Dexie` ; `Domain` reste 100 % pur et indépendant du navigateur et du réseau.
4. **Sécurité & Vie privée par défaut** : zéro donnée patient réelle (`D-18 / BR-15`), mention non-clinique permanente (`D-02`), aucune clé privée exposée dans le front-end.

---

## 2. Découpage en Phases (`J2 — Phase 0` à `J2 — Phase 6`)

### `J2 — Phase 0` : Cadrage Architectural, ADR & Découpage *(Clôturée)*
- **Objectif** : Figer les choix techniques Backend/Hébergement (`ADR-001`), le contrat Outbox Sync (`ADR-002`), les garde-fous `M06`/`M07` (`ADR-003`) et la feuille de route J2 avant toute écriture de code connecté.
- **Prérequis** : Validation du Jalon 1 (`v1.0-j1`).
- **Périmètre** : Uniquement `docs/j2/*.md`. Aucune modification de `src/`, aucune dépendance npm ajoutée.
- **Critères d'acceptation** :
  - Les 4 documents (`ADR-001`, `ADR-002`, `ADR-003`, `J2-Roadmap`) sont complets et validés par le porteur de projet.
  - `/verify-lot` confirme que le socle `v1.0-j1` passe à 100 % sans régression.

---

### `J2 — Phase 1` : Socle Backend Supabase, RBAC 6 Rôles, Auth Optionnelle & Audit `BR-16` *(Phase en cours)*
- **Objectif** : Mettre en place l'infrastructure PostgreSQL/Supabase isolée derrière des ports `Application`, l'authentification **optionnelle** côté PWA et le journal d'audit serveur `BR-16`.
- **Prérequis** : Validation explicite d'`ADR-001` et accord pour installer `@supabase/supabase-js` dans ce lot.
- **Périmètre** :
  - `supabase/migrations/` : tables socle (profils minimaux, attributions des **6 rôles** : `Apprenant`, `Auteur`, `Relecteur scientifique`, `Relecteur pédagogique`, `Responsable éditorial`, `Administrateur`), tables catalogue & éditorial (`8` statuts, `validation_reviews`), table `audit_logs` append-only (`BR-16`), politiques RLS par défaut `DENY ALL`.
  - `src/core/application/` : interfaces `AuthPort` et `RemoteConfigPort`.
  - `src/core/infrastructure/remote/` : adapter Supabase Auth isolé (variables d'environnement publiques `VITE_*` uniquement, zéro secret).
  - `src/modules/profile-settings/` (`MorePage.tsx`) : UI de connexion / déconnexion optionnelle FR/AR WCAG AA, conservant explicitement le mode local sans compte.
- **Hors-périmètre** : Outbox Sync actif, `M06` live, `M07` IA, UI éditoriale complète.
- **Critères d'acceptation** :
  - Tests automatisés RLS validant les permissions et interdictions de chacun des 6 rôles.
  - Le parcours complet J1 reste fonctionnel **sans connexion** et **hors-ligne**.
  - `audit_logs` enregistre de manière immuable (sans `UPDATE`/`DELETE` autorisé en RLS) les changements de rôle et événements d'authentification sensibles.
  - `/verify-lot` vert.

---

### `J2 — Phase 2` : Moteur Outbox Sync (`Dexie v1 → v2`), Idempotence & Gestion des Conflits
- **Objectif** : Implémenter le contrat complet défini dans `ADR-002` pour synchroniser progression, préférences, positions de lecture, favoris/notes/programme hebdomadaire et pull du catalogue publié.
- **Prérequis** : `J2 — Phase 1` validée et `ADR-002` approuvé.
- **Périmètre** :
  - Base SQL : tables utilisateur (`learning_events`, `assessment_attempts`, `reading_positions`, `user_preferences`, `favorites_and_plans` avec `deleted_at`) + table `sync_applied_mutations(user_id, idempotency_key)` + Edge Function `sync-batch` idempotente.
  - `src/core/infrastructure/database.ts` : migration additive `version(1)` → `version(2)` sans aucune perte de données J1.
  - `src/modules/sync/` & `src/core/application/` : moteur Outbox (verrou multi-onglets `navigator.locks` + fallback bail, coalescing, backoff exponentiel avec jitter, récupération `IN_FLIGHT`, recalcul déterministe local de `progress_projections`).
  - Garde-fou D-18 : exécution systématique d'`assertNoPatientData` avant toute mise en file Outbox.
  - UI : indicateur d'état honnête de synchronisation (FR/AR, WCAG AA) + assistant explicite de **rattachement consenti des données locales J1** lors de la première connexion.
- **Hors-périmètre** : Veille `M06` en direct, Assistant IA `M07`, médias lourds P1.
- **Critères d'acceptation** :
  - Tests unitaires et d'intégration (avec simulation réseau/erreurs) prouvant : migration v1→v2 sans perte, idempotence sur double envoi (`idempotencyKey`), backoff `429/5xx`, pause propre sur `401`, préservation sans écrasement des conflits de `NOTE`, retrait immédiat d'une ressource passée `SUSPENDED`.
  - L'export/import JSON local J1 reste fonctionnel.
  - `/verify-lot` vert.

---

### `J2 — Phase 3` : Veille Scientifique Connectée (`M06`), Ingestion `n8n` Bornée (`BR-11`) & Cache Hors-Ligne
- **Objectif** : Activer la consultation connectée et hors-ligne de la veille scientifique validée dans `ScientificWatchPage.tsx`.
- **Prérequis** : `J2 — Phase 2` validée et volet A d'`ADR-003` approuvé.
- **Périmètre** :
  - Base SQL + Edge Function `watch-ingest` : table `watch_items`, secret `n8n` strictement cantonné à `actorType: 'N8N_AUTOMATION'` et aux statuts `DRAFT` / `IN_REVIEW` (impossibilité SQL + Domain de publier seul, `BR-11`).
  - Pull incrémental dans `watch_items_cache` (statuts `PUBLISHED` / `UPDATE_NEEDED` uniquement, purge immédiate des `SUSPENDED`).
  - `src/modules/scientific-watch/` : liste filtrable par domaines, recherche dans le cache, citation obligatoire de la source, `NonClinicalNotice` permanent, dégradation gracieuse hors-ligne (cache lisible vs `HonestStateCard` si cache vide).
- **Hors-périmètre** : Assistant IA `M07`, console d'administration avancée.
- **Critères d'acceptation** :
  - Test de sécurité vérifiant qu'un appel avec le jeton `n8n` échoue (`403`) s'il tente de créer ou passer un item en `PUBLISHED`.
  - Test composant RTL confirmant le fonctionnement hors-ligne sur `watch_items_cache` et l'affichage honnête quand le cache est vide.
  - `/verify-lot` vert.

---

### `J2 — Phase 4` : Assistant IA Documentaire RAG (`M07`), Double Barrière `D-18 / BR-15` & Garde-fous `D-02`
- **Objectif** : Activer `AiAssistantPage.tsx` comme assistant documentaire RAG strictement non clinique adossé au corpus `PUBLISHED`.
- **Prérequis** : `J2 — Phase 1` (et idéalement `Phase 3` pour inclure la veille publiée dans le corpus) validée + volet B d'`ADR-003` approuvé.
- **Périmètre** :
  - Base SQL : extension `pgvector`, table `knowledge_chunks` indexant **uniquement** les contenus `PUBLISHED` (avec suppression automatique d'index si passage en `SUSPENDED` / `ARCHIVED`).
  - Edge Function `ai-assistant` : authentification JWT, rate-limiting utilisateur, barrière serveur `detectPotentialPatientData` (`422` sans journaliser le prompt brut), filtre anti-clinique `D-02`, génération RAG avec citations vérifiées et zéro rétention fournisseur LLM.
  - `src/core/domain/business-rules.ts` : extension ciblée des patterns `D-18 / BR-15` si nécessaire.
  - `src/modules/ai-assistant/` : interface accessible (FR/AR, RTL, `aria-live="polite"`), barrière client avant requête, citations cliquables vers `ContentReaderPage` (`M04`), historique volatile non persisté par défaut, repli honnête hors-ligne vers `M15` et `M05`.
- **Hors-périmètre** : Génération ou validation automatique de cours par l'IA (`BR-11`).
- **Critères d'acceptation** :
  - Tests prouvant le blocage client **et** serveur (`422`) sur NIN, CNAS/NSS, téléphone algérien, marqueurs patient FR/AR.
  - Tests prouvant le refus `REFUSED_CLINICAL` sur demande de diagnostic/prescription et le retour `NO_VERIFIED_SOURCE` hors corpus.
  - Vérification qu'aucun `DRAFT` ou `SUSPENDED` n'est jamais cité par le RAG.
  - Vérification de l'emplacement navigation (`Plus` + accès contextuel lecteur, jamais un 6e onglet).
  - `/verify-lot` vert.

---

### `J2 — Phase 5` : Espace Éditorial (`M11–M13`), Médias Lourds `P1` & Console Admin (`BR-16`)
- **Objectif** : Ouvrir le workflow éditorial multi-rôles côté UI/serveur (8 statuts, double validation `BR-06`/`BR-07`), la gestion des médias lourds P1 et l'administration minimale des rôles et journaux d'audit.
- **Prérequis** : `J2 — Phases 1 à 3` validées.
- **Périmètre** :
  - `src/modules/editorial/` (`M11–M13`) : création/édition de brouillons `DRAFT`, soumission `IN_REVIEW`, formulaire séparé de `ValidationReview` (`SCIENTIFIC` vs `PEDAGOGICAL`), création de nouvelle version depuis `PUBLISHED` (`BR-09`), suspension immédiate (`SUSPENDED`) avec motif obligatoire et trace `BR-16`.
  - Supabase Storage + `MediaStoragePort` : upload/lecture signée des médias lourds P1 réservée aux rôles éditoriaux, avec téléchargement hors-ligne optionnel à la demande côté apprenant.
  - `src/modules/admin/` : gestion des attributions de rôles (par `Administrateur` uniquement) et consultation en lecture seule du journal d'audit `BR-16`.
- **Hors-périmètre** : Nouveaux formats d'évaluation hors référentiel `EVA-01`.
- **Critères d'acceptation** :
  - Tests vérifiant qu'une publication échoue sans **deux** revues humaines distinctes (`SCIENTIFIC` + `PEDAGOGICAL`) et qu'une version `PUBLISHED` reste immuable (`BR-09`).
  - Tests RBAC confirmant qu'un `Apprenant` ou `Auteur` ne peut accéder ni à la validation ni à `admin/`.
  - `/verify-lot` vert.

---

### `J2 — Phase 6` : Durcissement Sécurité, Déploiement PWA Production, E2E & Recette Terrain
- **Objectif** : Valider le système complet en conditions proches de la production et déployer la PWA connectée de manière sécurisée.
- **Prérequis** : `J2 — Phases 1 à 5` validées.
- **Périmètre** :
  - Sécurité : en-têtes HTTP (`Cache-Control` sur `sw.js`, CSP stricte, `Referrer-Policy`), audit des clés/variables `VITE_*`, revue RLS complète.
  - Tests E2E **Playwright** : parcours hors-ligne complet, reprise réseau & Outbox Sync, mise à jour PWA `registerType: 'prompt'`, bascule FR (`LTR`) ↔ AR (`RTL`), navigation clavier & contrôles accessibilité.
  - Déploiement PWA sur Cloudflare Pages + environnement Supabase de production.
  - Plan de recette manuelle sur appareils réels (Android Chrome, iOS Safari, lecteur d'écran NVDA/TalkBack, mode avion physique).
- **Critères d'acceptation** :
  - 100 % des suites unitaires, composants, RLS et E2E Playwright au vert.
  - Vérification manuelle sur appareil réel documentée honnêtement avant ouverture aux utilisateurs.

---

## 3. Synthèse Séquentielle et Portes de Décision

| Phase | Livrable principal | Dépendance | Risque majeur | Porte Go / No-Go |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | `ADR-001/002/003` + `J2-Roadmap` | `v1.0-j1` | Choix structurants non validés | Validation explicite utilisateur + `/verify-lot` J1 vert |
| **Phase 1** | SQL/RLS 6 rôles + Auth optionnelle + Audit `BR-16` | Phase 0 | Fuite RLS entre rôles | Tests RLS 6 rôles verts + mode sans compte intact |
| **Phase 2** | Outbox Sync + Dexie v2 + Conflits | Phase 1 | Perte de données J1 ou doublons | Migration v1→v2 testée + idempotence + zéro régression offline |
| **Phase 3** | Veille `M06` + `n8n` limité `DRAFT`/`IN_REVIEW` | Phase 2 | Auto-publication `n8n` (`BR-11`) | Rejet `403` prouvé sur tentative publication `n8n` |
| **Phase 4** | Assistant IA `M07` RAG + filtres `D-02` / `D-18` | Phase 1 (+3) | Envoi donnée patient ou réponse clinique | Double barrière testée + `REFUSED_CLINICAL` + zéro `DRAFT` cité |
| **Phase 5** | Éditorial `M11–M13` + Médias P1 + `admin/` | Phases 1–3 | Contournement double validation `BR-06/07` | Verrou serveur + immuabilité `BR-09` vérifiés |
| **Phase 6** | CSP, E2E Playwright, Déploiement & Recette réelle | Phases 1–5 | Régression SW / RTL / WCAG mobile | E2E verts + recette physique mode avion & lecteur d'écran |

---

## 4. Garde-fous Permanents pour Tous les Lots J2

- **Aucun secret dans le code ou le front-end** : aucune clé LLM, clé `service_role` ou secret `n8n` dans le dépôt ni dans `VITE_*`.
- **Aucune dépendance npm non approuvée** : chaque nouveau package (ex. `@supabase/supabase-js` en Phase 1, `@playwright/test` en Phase 6) requiert une autorisation explicite dans le prompt du lot concerné.
- **Zéro commit automatique** : les validations git restent sous contrôle explicite de l'utilisateur.
- **Honnêteté de vérification** : distinguer systématiquement ce qui a été prouvé par tests automatisés (jsdom / fake-indexeddb / mocks) de ce qui reste à valider sur navigateur, réseau instable et appareil physique réels.
