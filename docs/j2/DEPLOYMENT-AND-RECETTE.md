# ISP-Learn — Guide de Déploiement Production & Grille de Recette Terrain (J2 Phase 6)

- **Version** : `J2 Phase 6 (Final)`
- **Architecture cible** : Supabase (PostgreSQL + RLS + Auth + Storage + `pgvector`) + Cloudflare Pages (PWA statique)
- **Références** :
  - [ADR-001 — Backend, Hébergement PWA & Socle Connecté](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-001-backend-hosting.md)
  - [ADR-002 — Contrat Outbox Sync](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-002-outbox-sync.md)
  - [ADR-003 — Contrats Veille scientifique & Assistant IA](file:///c:/Projets/isp-learn-v2/docs/j2/ADR-003-connected-features.md)
  - [Kit SQL de vérification RLS & Gouvernance](file:///c:/Projets/isp-learn-v2/supabase/verification/verify_rls_and_governance.sql)

---

## 1. Prérequis & Audit Sécurité Pré-Déploiement

Avant toute mise en ligne, vérifier les invariants suivants :
1. **Zéro secret côté client** :
   - Seules deux variables publiques sont autorisées dans le build Vite/Cloudflare Pages : `VITE_SUPABASE_URL` (HTTPS) et `VITE_SUPABASE_ANON_KEY` (clé publique `anon`).
   - Les secrets serveur (`SUPABASE_SERVICE_ROLE_KEY`, `LLM_API_KEY`, `N8N_WEBHOOK_SECRET`) ne doivent **jamais** apparaître dans `.env`, `VITE_*`, `src/` ou le dépôt Git.
2. **Isolation 4 couches** :
   - Aucun import `@supabase/supabase-js` en dehors de `src/core/infrastructure/remote/`.
   - La PWA reste **100 % utilisable hors ligne et sans compte** si les variables `VITE_*` sont absentes (`Mode local uniquement`, `D-23`).
3. **Configuration sécurité Cloudflare Pages** :
   - `public/_headers` : CSP stricte (sans `unsafe-eval`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictive, `Cache-Control: no-cache` sur `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest` et `immutable` sur `/assets/*`.
   - `public/_redirects` : `/* /index.html 200` (routage SPA sans masquer les fichiers statiques).

---

## 2. Déploiement Supabase (PostgreSQL, RBAC 6 Rôles, Storage & Audit `BR-16`)

### Étape 2.1 — Créer l'instance Supabase
1. Créer un projet Supabase dédié (région la plus proche de l'exploitation et compatible avec les exigences institutionnelles ; en cas d'exigence stricte de résidence nationale selon la loi algérienne n° 18-07, utiliser **Supabase Self-Hosted** sur serveur dédié).
2. Dans **Authentication → Providers**, activer l'authentification Email/Password (désactiver l'auto-inscription publique si l'accès connecté est réservé aux personnels habilités).
3. Dans **Authentication → URL Configuration**, renseigner `Site URL` avec l'URL HTTPS finale Cloudflare Pages.

### Étape 2.2 — Appliquer les 6 migrations SQL dans l'ordre exact
Exécuter séquentiellement via Supabase CLI (`supabase db push`) ou `psql` (`ON_ERROR_STOP=1`) :
1. `supabase/migrations/202612100001_roles_and_profiles.sql` — 6 rôles `isp_role`, `user_profiles`, `user_role_assignments`, trigger provisionnement `APPRENANT` par défaut, RLS `DENY ALL`.
2. `supabase/migrations/202612100002_audit_logs_br16.sql` — table `audit_logs` append-only (`BR-16`), triggers + révocation `UPDATE`/`DELETE`.
3. `supabase/migrations/202612100003_editorial_rbac_foundation.sql` — `editorial_resources` (8 statuts), `validation_reviews` (`SCIENTIFIC` / `PEDAGOGICAL`).
4. `supabase/migrations/202612100004_scientific_watch_n8n_br11.sql` — `scientific_watch_items`, cantonnement `N8N_AUTOMATION` à `DRAFT`/`IN_REVIEW` (`BR-11`).
5. `supabase/migrations/202612100005_rag_document_chunks.sql` — extension `pgvector`, `rag_document_chunks` borné à `PUBLISHED`, purge automatique sur `SUSPENDED`.
6. `supabase/migrations/202612100006_editorial_media_p1_and_governance.sql` — `editorial_media_assets`, bucket Storage privé `editorial-media-p1`, renforcement anti-auto-validation (`BR-06/07`), `isp_list_audit_logs`.

### Étape 2.3 — Vérifier RLS & Gouvernance sur l'instance réelle
Exécuter immédiatement le kit de vérification non destructif (`BEGIN; ... ROLLBACK;`) :
```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/verification/verify_rls_and_governance.sql
```
Critère de passage : le script doit se terminer sans erreur avec le message :
`NOTICE: OK — Toutes les vérifications RLS, RBAC (6 rôles), BR-06/07, BR-09, BR-11, BR-16 et RAG M07 ont réussi.`

### Étape 2.4 — Vérifier Storage & Provisionner le premier `ADMINISTRATEUR`
1. Dans **Storage**, confirmer que le bucket `editorial-media-p1` existe et est **privé** (`public = false`, limite `10 Mo`, MIME `application/pdf`, `image/png`, `image/jpeg`, `image/webp`).
2. Créer le premier compte administrateur dans Supabase Auth, puis lui attribuer le rôle `ADMINISTRATEUR` depuis le SQL Editor (traçabilité `BR-16` automatique via `trg_user_role_assignments_audit`) :
```sql
INSERT INTO public.user_role_assignments (user_id, role, assigned_reason)
VALUES ('<UUID_DU_COMPTE_ADMIN>', 'ADMINISTRATEUR', 'Bootstrap initial administrateur plateforme');
```
3. **Note sur les Edge Functions / services distants** : si la synchronisation multi-appareils (`sync-batch`), l'ingestion `n8n` (`watch-ingest`) ou le proxy RAG (`ai-assistant`) sont activés sur l'environnement cible, déployer ces Edge Functions avec leurs secrets serveur (`LLM_API_KEY`, `N8N_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) et vérifier que le proxy `ai-assistant` retourne HTTP `422` sur les données patient (`D-18 / BR-15`) sans journaliser le prompt brut.

---

## 3. Déploiement Cloudflare Pages (PWA Statique)

### Étape 3.1 — Configurer le projet Cloudflare Pages
1. Connecter le dépôt Git à Cloudflare Pages (ou déployer le dossier `dist/` via `wrangler pages deploy dist`).
2. Paramètres de build :
   - **Build command** : `npm run build`
   - **Build output directory** : `dist`
   - **Node.js version** : `20` (ou supérieure)
3. Variables d'environnement Cloudflare Pages (Production & Preview) :
   - `VITE_SUPABASE_URL` = `https://<votre-projet>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `<votre-cle-anon-publique>`

### Étape 3.2 — Contrôle du bundle `dist/` et des en-têtes HTTP en production
Après build, vérifier la présence des artefacts critiques dans `dist/` :
- `dist/_headers`
- `dist/_redirects`
- `dist/sw.js`
- `dist/manifest.webmanifest`
- `dist/index.html`

Après mise en ligne, vérifier les en-têtes réels servis par Cloudflare Pages :
```bash
curl -sI https://<votre-domaine-pages>/
curl -sI https://<votre-domaine-pages>/sw.js
curl -sI https://<votre-domaine-pages>/manifest.webmanifest
```
Résultats attendus :
- `/` et `/sw.js` : `Cache-Control: no-cache, no-store, must-revalidate`, présence de `Content-Security-Policy` (sans `unsafe-eval`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- `/manifest.webmanifest` : `Cache-Control: no-cache, must-revalidate` et `Content-Type: application/manifest+json`.
- `/assets/<fichier-hashé>.js` : `Cache-Control: public, max-age=31536000, immutable`.

---

## 4. Grille de Recette Terrain (Appareils Réels & Conformité)

*Chaque ligne doit être exécutée sur appareil/environnement réel et signée avant ouverture aux apprenants.*

### 4.1 Installation PWA & Mise à jour (`registerType: 'prompt'`)
| # | Scénario à tester sur appareil réel | Résultat attendu | Statut (`OK`/`KO`) | Observations |
| :--- | :--- | :--- | :---: | :--- |
| **PWA-01** | Android Chrome : ouvrir l'URL HTTPS et installer la PWA via le menu ou l'invite navigateur | Ouverture en mode `standalone`, icône `icon-192.png` / `icon-maskable-512.png` correcte, thème `#0f766e` | [ ] | |
| **PWA-02** | iOS Safari : « Partager → Sur l'écran d'accueil » puis lancement depuis l'écran d'accueil | Icône `apple-touch-icon-180.png`, lancement plein écran, persistance IndexedDB conservée après fermeture complète | [ ] | |
| **PWA-03** | Mise à jour SW (`registerType: 'prompt'`) : publier un nouveau build puis rouvrir la PWA installée | Bannière discrète « Nouvelle version disponible » sans rechargement brutal ; bouton « Plus tard » respecté ; « Mettre à jour » active le nouveau SW | [ ] | |

### 4.2 Mode Avion Physique & Parcours Offline-First
| # | Scénario à tester en mode avion physique | Résultat attendu | Statut (`OK`/`KO`) | Observations |
| :--- | :--- | :--- | :---: | :--- |
| **OFF-01** | Activer le mode avion physique (Wi-Fi + Données mobiles coupés), lancer l'application installée | L'application s'ouvre instantanément sans écran blanc ; badge discret `Hors ligne` visible | [ ] | |
| **OFF-02** | Importer un pack JSON dans `Bibliothèque`, ouvrir un parcours, lire une ressource dans le lecteur, ajouter un favori, écrire une note anonymisée | 100 % fonctionnel ; progression et repère de lecture séparés (`BR-04`) ; données conservées après redémarrage | [ ] | |
| **OFF-03** | Lancer une recherche globale locale (`M15`) en français et en arabe | Résultats instantanés depuis IndexedDB ; aucun historique persisté (`BR-15`) | [ ] | |
| **OFF-04** | Ouvrir `Veille scientifique`, `Assistant IA`, `Espace éditorial`, `Console d'administration` en mode avion | Affichage honnête (`HonestStateCard`, `D-23`) ; `Veille` lit `watch_items_cache` s'il est rempli ; `Assistant IA` propose `M15` et `M05` | [ ] | |
| **OFF-05** | Désactiver le mode avion (reprise réseau) | Disparition du badge `Hors ligne` ; reprise propre de l'Outbox Sync si authentifié (`ADR-002`) | [ ] | |

### 4.3 Bilinguisme FR (`LTR`) ↔ AR (`RTL`) & Accessibilité WCAG 2.2 AA
| # | Critère d'accessibilité & bilinguisme | Outil / Appareil de vérification | Résultat attendu | Statut (`OK`/`KO`) |
| :--- | :--- | :--- | :--- | :---: |
| **A11Y-01** | Bascule FR (`dir="ltr"`) ↔ AR (`dir="rtl"`) sur mobile (360–390 px) et desktop | Android / iOS / Desktop | Inversion logique complète (`ms-*`/`me-*`, icônes `rtl:rotate-180`), aucun débordement horizontal | [ ] |
| **A11Y-02** | Navigation clavier complète sur desktop (`Tab`, `Shift+Tab`, `Entrée`, `Espace`) | Navigateur desktop sans souris | Lien d'évitement fonctionnel, focus visible constant, ordre logique respecté dans lecteur, quiz et formulaires | [ ] |
| **A11Y-03** | Lecteur d'écran Desktop (NVDA sur Firefox/Chrome) | NVDA (Windows) | Un seul `<h1>` annoncé par page, repères (`nav`, `main`, `aside`), états `aria-live="polite"` et `role="alert"` lus correctement | [ ] |
| **A11Y-04** | Lecteur d'écran Mobile (TalkBack Android & VoiceOver iOS) | Android TalkBack + iOS VoiceOver | 5 onglets mobiles annoncés clairement, flashcards utilisables via boutons sans dépendre du balayage tactile | [ ] |
| **A11Y-05** | Contraste & zones tactiles en modes `Clair` et `Sombre` | Audit contraste + mesure tactile | Contraste >= 4.5:1 (texte) / 3:1 (UI), boutons/liens >= 44×44 px, respect de `prefers-reduced-motion` | [ ] |

### 4.4 Sécurité, Gouvernance & Garde-fous Produit
| # | Contrôle en conditions réelles | Résultat attendu | Statut (`OK`/`KO`) | Observations |
| :--- | :--- | :--- | :---: | :--- |
| **SEC-01** | Présence permanente de `<NonClinicalNotice />` (`D-02`) | Visible sur Accueil, Formations, Bibliothèque, Veille, Plus, Lecteur, Recherche, Assistant IA, Éditorial, Admin | [ ] | |
| **SEC-02** | Blocage saisie données patient (`D-18 / BR-15`) dans Notes, Plan hebdomadaire et Assistant IA | Rejet immédiat côté navigateur (NIN 18 chiffres, CNAS/NSS, téléphone `+213`/`05/06/07`, marqueurs patient FR/AR) + `422` côté proxy IA | [ ] | |
| **SEC-03** | Vérification RBAC 6 rôles sur comptes réels | `APPRENANT` bloqué sur Éditorial/Admin ; `AUTEUR` ne peut publier ; double revue `SCIENTIFIC` + `PEDAGOGICAL` distincte requise (`BR-06/07`) ; `audit_logs` immuable (`BR-16`) | [ ] | |
| **SEC-04** | Audit DevTools Network & Console en production | Zéro erreur CSP bloquante, zéro secret dans les bundles JS, aucune fuite de requête hors origine + `*.supabase.co` | [ ] | |

---

## 5. Décision Go / No-Go Mise en Production

- [ ] Migrations SQL `0001` → `0006` appliquées et `verify_rls_and_governance.sql` validé à 100 % sur l'instance cible.
- [ ] En-têtes HTTP (`_headers`) et routage SPA (`_redirects`) vérifiés par `curl -I` sur l'URL Cloudflare Pages de production.
- [ ] Recette PWA Android Chrome, iOS Safari, mode avion physique et lecteurs d'écran (NVDA / TalkBack / VoiceOver) validée sans anomalie bloquante.
- **Décision** : `GO` / `NO-GO` — Date : `____-__-__` — Validé par : `______________________`
