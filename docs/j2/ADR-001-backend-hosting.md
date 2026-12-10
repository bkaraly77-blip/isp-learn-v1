# ADR-001 — Choix du Backend, de l'Hébergement PWA et du Socle Connecté (NR-03)

- **Identifiant** : `ADR-001`
- **Statut** : `ACCEPTÉ — Validé pour Jalon 2 (Option A : Supabase + Cloudflare Pages)`
- **Date** : `2026-12-10`
- **Périmètre** : Jalon 2 (Backend, Auth, RBAC serveur 6 rôles, Outbox Sync, Médias lourds P1, Veille n8n, Assistant IA RAG, Espace éditorial, Audit BR-16, Hébergement PWA)
- **Références** :
  - [Règles permanentes de gouvernance](file:///c:/Projets/isp-learn-v2/.agent/rules/01-isp-learn-core-rules.md)
  - [Référence technique rapide ISP-Learn v1.0](file:///c:/Projets/isp-learn-v2/docs/reference/ISP-Learn_v1.0_Quick_Reference.md)
  - [Configuration PWA Vite J1](file:///c:/Projets/isp-learn-v2/vite.config.ts)

---

## 1. Contexte et Contraintes ISP-Learn

Le Jalon 1 (`v1.0-j1`) est une PWA locale autonome construite sans backend (`C-03 / NR-03`) sur le socle suivant :
- **Front-end** : React 19, TypeScript strict, Tailwind CSS 4 (propriétés logiques RTL natives), Vite 8, `vite-plugin-pwa` (`registerType: 'prompt'`), `i18next` / `react-i18next` (FR `LTR` / AR `RTL`), `Zod`, `lucide-react`.
- **Persistance locale** : IndexedDB via `Dexie.js` (`IspLearnDatabase`, `ISP_LEARN_DB_NAME = 'isp-learn-local-db'`, version `1`, 14 object stores dont `sync_outbox_meta` et `watch_items_cache` déjà préparés).
- **Architecture** : Modular Monolith à 4 couches strictement séparées (`Presentation` → `Application` → `Domain` ← `Infrastructure`). `Domain` est 100 % indépendant de React, Dexie et du navigateur.

Le passage au **Jalon 2** impose l'ajout d'un socle connecté sans remettre en cause l'Offline-First ni les invariants non négociables du projet :
1. **Authentification et RBAC serveur à 6 rôles** : `Apprenant`, `Auteur`, `Relecteur scientifique`, `Relecteur pédagogique`, `Responsable éditorial`, `Administrateur`.
2. **Synchronisation Outbox Sync** (`ADR-002`) préservant l'usage 100 % hors-ligne et le mode sans compte.
3. **Espace éditorial complet** : cycle à 8 statuts (`DRAFT`, `IN_REVIEW`, `REVISION_REQUIRED`, `READY_FOR_PUBLICATION`, `PUBLISHED`, `UPDATE_NEEDED`, `SUSPENDED`, `ARCHIVED`), double validation humaine séparée (`BR-06`, `BR-07`), versions publiées immuables (`BR-09`), verrou anti-auto-publication IA/n8n (`BR-11`).
4. **Veille scientifique (`M06`) et Assistant IA documentaire (`M07`)** (`ADR-003`) : ingestion `n8n` bornée aux brouillons, RAG adossé uniquement aux contenus `PUBLISHED`, mention non-clinique obligatoire (`D-02`).
5. **Médias lourds P1** : stockage objet sécurisé et URL signées pour schémas, PDF ou séquences pédagogiques lourdes.
6. **Journalisation d'audit serveur (`BR-16`)** : trace immuable des actions sensibles (transitions éditoriales, suspensions, changements de rôles, accès admin).
7. **Zéro donnée patient réelle (`D-18 / BR-15`)** : aucune table patient, aucun dossier médical, minimisation stricte et préparation à la conformité avec la **loi algérienne n° 18-07** relative à la protection des personnes physiques dans le traitement des données à caractère personnel.

### Critères d'évaluation retenus (NR-03)

| Critère | Exigence ISP-Learn |
| :--- | :--- |
| **1. Coût maîtrisé** | Prévisible et bas pour une plateforme de formation continue infirmière en Algérie ; pas d'explosion liée aux syncs ou aux lectures locales. |
| **2. Simplicité de maintenance** | Équipe réduite : minimiser l'administration système (OS, TLS, sauvegardes, auth, migrations). |
| **3. Compatibilité Offline-First & Outbox Sync** | Dexie reste la source d'exécution locale immédiate ; aucun SDK propriétaire imposant son propre cache opaque concurrent. |
| **4. Vie privée (D-18 / BR-15) & Souveraineté** | Zéro donnée patient, minimisation des données personnelles, portabilité vers un hébergement institutionnel algérien (loi n° 18-07) si requis. |
| **5. Sécurité RBAC (6 rôles) & Audit (`BR-16`)** | Contrôle d'accès appliqué côté base/serveur (jamais uniquement en UI), journaux append-only non falsifiables. |
| **6. Support RAG (`pgvector`) & Médias lourds P1** | Indexation vectorielle native des ressources `PUBLISHED` et stockage objet avec contrôle d'accès. |
| **7. Déploiement PWA statique** | HTTPS, maîtrise des en-têtes `Cache-Control` sur `sw.js` et `index.html`, CSP stricte, compatible `registerType: 'prompt'`. |

---

## 2. Options Évaluées

### Option A — Supabase (PostgreSQL managé + Auth + RLS + Storage + Edge Functions + `pgvector`) + Hébergement PWA statique (Cloudflare Pages ou Vercel)

- **Architecture** :
  - Base relationnelle **PostgreSQL** standard avec **Row Level Security (RLS)** pour appliquer les 6 rôles et le cycle éditorial au niveau SQL.
  - **Supabase Auth** (JWT courts + refresh tokens) avec profil minimal et table dédiée de rôles/attributions.
  - **Edge Functions** (Deno/TypeScript) utilisées comme passerelle sécurisée pour le batch Outbox Sync idempotent, le proxy Assistant IA (filtrage D-18/BR-15, RAG `pgvector`, clés LLM privées) et le webhook d'ingestion `n8n` (restreint à `DRAFT`/`IN_REVIEW`).
  - **Supabase Storage** pour les médias lourds P1 (buckets privés/publics selon statut éditorial, URL signées).
  - **PWA statique** déployée séparément sur **Cloudflare Pages** (ou Vercel en alternative directe) afin de garder la maîtrise totale des en-têtes HTTP de la PWA.
- **Forces** :
  - Modèle relationnel PostgreSQL idéal pour les contraintes éditoriales (`ValidationReview` scientifique + pédagogique, statuts, audit `BR-16`, intégrité référentielle).
  - Extension `pgvector` intégrée dans la même base PostgreSQL : filtrage RAG strict `WHERE status = 'PUBLISHED'` dans la même transaction/requête SQL, sans base vectorielle tierce à synchroniser.
  - Coût initial très bas et lisible (palier gratuit pour cadrage/pilote, palier Pro ~25 USD/mois prévisible en production modérée ; Cloudflare Pages gratuit pour le trafic statique standard avec bande passante illimitée sur plan gratuit/standard).
  - **Réversibilité réelle** : PostgreSQL pur + migrations SQL standard ; possibilité de basculer vers **Supabase Self-Hosted** (Docker) sur serveur dédié/institutionnel en Algérie en cas d'exigence stricte de résidence des données (loi n° 18-07).
- **Limites et points de vigilance** :
  - Risque de couplage au SDK `@supabase/supabase-js` si appelé directement depuis les composants React (interdit par l'architecture 4 couches).
  - Les politiques RLS complexes peuvent devenir difficiles à déboguer sans suite de tests automatisés dédiée.
  - Les Edge Functions ont des durées d'exécution bornées (suffisant pour RAG/sync par lots, mais pas pour des traitements média lourds synchrones).

---

### Option B — API REST dédiée sur mesure (Node.js / TypeScript : Fastify ou NestJS + PostgreSQL + S3/MinIO) sur VPS/PaaS (Docker/Coolify) + PWA statique

- **Architecture** :
  - Backend TypeScript dédié exposant une API REST JSON (Fastify/NestJS) avec validation **Zod** partagée directement avec le front.
  - Base **PostgreSQL + `pgvector`** dédiée, stockage objet compatible S3 (**MinIO** ou **Cloudflare R2**), authentification JWT/sessions gérée par l'API (ou Keycloak/Lucia/BetterAuth).
  - Déploiement par conteneurs Docker sur VPS/PaaS (ex. Hetzner, Scaleway, ou infrastructure algérienne) + PWA sur Cloudflare Pages / Nginx.
- **Forces** :
  - **Souveraineté et contrôle total** dès le jour 1 : zéro dépendance à un BaaS managé, hébergement directement plaçable sur un datacenter local en Algérie.
  - Partage direct des schémas **Zod** et des règles `Domain` TypeScript entre le client PWA et le serveur API.
  - Contrôle fin de la file d'audit `BR-16`, du rate-limiting et du traitement Outbox Sync.
- **Limites et points de vigilance** :
  - **Coût d'ingénierie et de maintenance élevé** : il faut concevoir, sécuriser et maintenir Auth (inscription, réinitialisation mot de passe, rotation tokens, protection brute-force), RLS/guards applicatifs, migrations, gestion des sauvegardes PostgreSQL, supervision, certificats TLS et correctifs système VPS.
  - Allonge sensiblement la durée de livraison du Jalon 2 avant d'apporter la moindre valeur pédagogique aux infirmiers.
  - En cas de compromission ou mauvaise configuration du VPS, la charge opérationnelle repose entièrement sur l'équipe projet.

---

### Option C — Firebase (Firebase Auth + Cloud Firestore + Cloud Functions + Firebase Hosting)

- **Architecture** :
  - Base documentaire NoSQL **Cloud Firestore**, authentification Firebase Auth, logique serveur via Cloud Functions, hébergement sur Firebase Hosting.
- **Forces** :
  - Démarrage rapide sur l'authentification et l'hébergement statique CDN.
  - Disponibilité de règles de sécurité déclaratives côté document.
- **Limites et points rédhibitoires pour ISP-Learn** :
  - **Modèle NoSQL inadapté** : les contraintes relationnelles strictes d'ISP-Learn (double validation éditoriale `BR-06`/`BR-07`, immuabilité des versions publiées `BR-09`, audit `BR-16`, requêtes croisées domaines/compétences) deviennent fragiles et coûteuses en lectures/duplications dans Firestore.
  - **Conflit avec notre architecture Offline-First** : la persistance hors-ligne Firestore est un cache SDK propriétaire opaque qui entre en concurrence avec les 14 object stores Dexie déjà conçus et testés en J1, et rend le contrat Outbox Sync plus difficile à maîtriser.
  - **Modèle de tarification à l'opération (lectures/écritures)** : sensible aux boucles de synchronisation ou aux recherches catalogue fréquentes.
  - **RAG et portabilité** : pas de `pgvector` SQL transactionnel natif ; verrouillage fournisseur (lock-in) très élevé sur Firestore, Security Rules et SDK Firebase, rendant une migration vers un hébergement local algérien très coûteuse.

---

## 3. Tableau Comparatif Synthétique

*Notation indicative sur 5 (`1` = très défavorable, `5` = très favorable).*

| Critère NR-03 | Option A : Supabase + Cloudflare Pages | Option B : API REST Node/TS + PostgreSQL (VPS/PaaS) | Option C : Firebase + Firestore |
| :--- | :---: | :---: | :---: |
| **Coût maîtrisé** | **5/5** (prévisible, palier gratuit/Pro bas) | **4/5** (VPS bas coût, mais coût temps humain élevé) | **2/5** (facturation par opération risquée) |
| **Simplicité de maintenance** | **5/5** (Auth, DB, Storage, backups managés) | **2/5** (Ops, sécurité OS/Auth, sauvegardes à gérer) | **4/5** (managé, mais règles NoSQL complexes) |
| **Compatibilité Offline-First / Outbox** | **5/5** (API/RPC + Edge Functions pilotées par Dexie) | **5/5** (API batch sur mesure) | **2/5** (cache SDK concurrent de Dexie) |
| **Vie privée (D-18) & Portabilité / Loi 18-07** | **4/5** (SQL standard + Self-Hosted possible) | **5/5** (contrôle total du lieu d'hébergement) | **1/5** (lock-in fort, hébergement GCP imposé) |
| **RBAC 6 rôles & Audit `BR-16`** | **5/5** (PostgreSQL RLS + triggers/tables append-only) | **5/5** (SQL + middleware RBAC) | **2/5** (règles documentaires rigides) |
| **RAG (`pgvector`) & Médias P1** | **5/5** (`pgvector` + Storage intégrés) | **4/5** (`pgvector` + MinIO/R2 à assembler) | **2/5** (extension vectorielle séparée, moins intégrée) |
| **Déploiement PWA statique** | **5/5** (Cloudflare Pages : headers/CSP/CDN) | **5/5** (Cloudflare Pages ou Nginx) | **4/5** (Firebase Hosting correct, couplé GCP) |
| **Total indicatif** | **34 / 35** | **30 / 35** | **17 / 35** |

---

## 4. Décision Recommandée et Conditions Architecturales

### Décision retenue

Retenir **l'Option A** :
- **Backend & Données** : **Supabase** (`PostgreSQL` + `Supabase Auth` + `RLS` + `Storage` + `Edge Functions` + `pgvector`).
- **Hébergement PWA** : **Cloudflare Pages** (avec **Vercel** comme alternative équivalente pour les fichiers statiques, sans fonction serveur liée à l'un ou l'autre).

### Motivation

1. **Adéquation technique maximale au domaine ISP-Learn** : PostgreSQL garantit l'intégrité du cycle éditorial à 8 statuts (`BR-06` à `BR-11`), la traçabilité d'audit (`BR-16`), la séparation nette entre catalogue publié et brouillons, ainsi que le RAG `pgvector` filtré strictement sur `status = 'PUBLISHED'`.
2. **Préservation totale de l'Offline-First J1** : le client n'utilise pas de synchronisation magique opaque. Dexie reste l'unique source de vérité locale immédiate ; le backend reçoit des mutations idempotentes via Edge Functions / RPC contrôlées (`ADR-002`).
3. **Efficacité de livraison et coût maîtrisé** : évite de réinventer l'authentification, le stockage objet signé et l'administration PostgreSQL tout en gardant un coût très faible et prévisible.
4. **Trajectoire claire de souveraineté (loi n° 18-07)** : contrairement à Firebase, tout le schéma reste du SQL PostgreSQL standard. Si une institution algérienne exige un hébergement physique sur le territoire national, la migration vers **Supabase Self-Hosted** (Docker) ou vers l'**Option B** (API Node.js + PostgreSQL sur datacenter local) s'effectue sans refaire le modèle de données ni l'application front.

### Garde-fous obligatoires (Anti-Lock-In & Conformité)

Pour accepter l'Option A sans subir de dépendance propriétaire excessive, **5 conditions architecturales sont non négociables** dès `J2 — Phase 1` :

1. **Isolation stricte dans la couche `Infrastructure`** :
   - Aucun import `@supabase/supabase-js` dans `src/modules/**`, `src/app/**` ou `src/core/domain/**`.
   - La couche `src/core/application/` définit exclusivement des **ports TypeScript** (`AuthPort`, `SyncTransportPort`, `WatchRemotePort`, `AiAssistantPort`, `EditorialRemotePort`, `MediaStoragePort`).
   - Les adapters concrets vivent uniquement dans `src/core/infrastructure/remote/`.
2. **SQL standard & migrations versionnées** :
   - Toutes les tables, index, contraintes, politiques RLS et fonctions d'audit vivent dans des migrations SQL versionnées dans le dépôt (`supabase/migrations/`).
   - La logique métier (`editorial.ts`, `business-rules.ts`, `progress.ts`) reste testée en TypeScript dans `src/core/domain/` et répliquée par contraintes SQL/Edge Functions sans logique métier opaque cachée.
3. **Zéro donnée patient réelle (`D-18 / BR-15`) et minimisation** :
   - Aucune table ou colonne destinée à des patients réels n'existe dans PostgreSQL.
   - Le compte utilisateur stocke uniquement le strict nécessaire à la formation continue et au RBAC (identifiant technique, rôle, préférences de formation), sans numéro d'identification national (NIN) ni donnée sensible inutile.
   - Toutes les clés secrètes (`LLM_API_KEY`, `N8N_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) résident exclusivement côté serveur / Edge Functions, jamais dans `VITE_*` ni dans le bundle client.
4. **Mode local J1 toujours fonctionnel sans compte** :
   - L'installation PWA et l'apprentissage hors-ligne doivent rester 100 % utilisables **sans authentification obligatoire** ; la connexion au compte reste optionnelle pour synchroniser multi-appareils, consulter l'IA/la veille en direct ou accéder aux rôles éditoriaux.
5. **Configuration PWA stricte sur l'hébergement statique** :
   - `sw.js` et `index.html` servis avec `Cache-Control: no-cache, no-store, must-revalidate` (préservation du flux `registerType: 'prompt'` configuré dans `vite.config.ts`).
   - Assets hashés (`/assets/*`) servis avec `Cache-Control: public, max-age=31536000, immutable`.
   - En-têtes de sécurité obligatoires : `Content-Security-Policy` (CSP restreignant `connect-src` à l'origine PWA et au point d'accès Supabase autorisé), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.

---

## 5. Conséquences, Risques et Mitigations

| Risque identifié | Impact | Mitigation prévue |
| :--- | :--- | :--- |
| **Erreur dans une politique RLS PostgreSQL** | Fuite de brouillons éditoriaux ou élévation de privilèges entre les 6 rôles | Suite de tests automatisés RLS exécutée à chaque migration pour chacun des 6 rôles ; principe du moindre privilège par défaut (`DENY ALL`). |
| **Exigence réglementaire d'hébergement local en Algérie (loi 18-07)** | Impossibilité d'utiliser le cloud managé hors territoire | Minimisation stricte des données personnelles + Zéro donnée patient + migration documentée vers Supabase Self-Hosted / PostgreSQL local. |
| **Dérive des coûts Edge Functions / LLM** | Dépassement budgétaire sur `M07` ou sync | Coalescing Outbox (`ADR-002`), quotas par utilisateur et rate-limiting côté Edge Function IA (`ADR-003`). |
| **Régression du mode hors-ligne J1** | Blocage de l'apprenant en zone à faible connectivité | Le mode sans compte et le cache Dexie restent prioritaires ; aucun écran apprenant ne bloque sur un appel réseau au démarrage. |

---

## 6. Critères de Réversibilité

Le choix de l'Option A sera réévalué et basculé vers **Supabase Self-Hosted** ou l'**Option B** si :
1. Une directive institutionnelle impose un hébergement physique exclusivement en Algérie sans compatibilité avec le cloud managé.
2. Les limites techniques des Edge Functions (temps d'exécution, concurrence) deviennent un frein avéré pour les traitements serveur.
3. L'évolution tarifaire du service managé dépasse le budget cible du projet.
