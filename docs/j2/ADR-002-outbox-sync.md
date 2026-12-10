# ADR-002 — Contrat d'Architecture Outbox Sync (Offline-First Strict)

- **Identifiant** : `ADR-002`
- **Statut** : `PROPOSÉ — En attente de validation`
- **Date** : `2026-12-10`
- **Périmètre** : Synchronisation bidirectionnelle Offline-First entre IndexedDB (`Dexie.js`) et le backend PostgreSQL (`ADR-001`)
- **Références** :
  - [Base IndexedDB J1](file:///c:/Projets/isp-learn-v2/src/core/infrastructure/database.ts)
  - [Entités de domaine J1](file:///c:/Projets/isp-learn-v2/src/core/domain/entities.ts)
  - [Schémas Zod J1](file:///c:/Projets/isp-learn-v2/src/core/infrastructure/schemas.ts)
  - [Règles métier J1](file:///c:/Projets/isp-learn-v2/src/core/domain/business-rules.ts)

---

## 1. Contexte et Invariants J1 Préservés

Le socle Jalon 1 (`v1.0-j1`) repose sur `IspLearnDatabase` (`ISP_LEARN_DB_NAME = 'isp-learn-local-db'`, `ISP_LEARN_DB_SCHEMA_VERSION = 1`) avec **14 object stores officiels** et le store `sync_outbox_meta` déjà réservé pour le Jalon 2 (`SyncOutboxStatus = 'DISABLED_IN_J1' | 'PENDING' | 'SYNCED' | 'FAILED'`).

Le passage au Jalon 2 doit respecter **5 invariants absolus** :
1. **Offline-First réel** : l'interface lit et écrit **exclusivement** dans IndexedDB/Dexie pour toutes les actions d'apprentissage. Aucune action de l'apprenant (lecture, quiz, favori, note, programme hebdomadaire, recherche locale) n'attend jamais le réseau.
2. **Séparation lecture / progression (`BR-04`)** : `reading_positions` et `learning_events` / `progress_projections` restent strictement découplés pendant la synchronisation.
3. **Souplesse du programme hebdomadaire (`BR-05`)** : la synchronisation des `WEEKLY_PLAN` ne doit jamais introduire de retard punitif ni ressusciter un élément supprimé ou ignoré.
4. **Zéro donnée patient (`D-18 / BR-15`)** : aucune donnée potentiellement identifiante ne doit entrer dans la file Outbox ni quitter le navigateur.
5. **Honnêteté UI (`D-22 / D-23`)** : tout échec d'écriture IndexedDB ou d'envoi Outbox est affiché honnêtement à l'utilisateur ; l'export/import JSON local J1 reste disponible à tout moment en J2 comme sauvegarde souveraine.

---

## 2. Cartographie des 14 Object Stores face à la Synchronisation

| Store IndexedDB (`OFFICIAL_STORE_NAMES`) | Rôle Sync J2 | Sens | Stratégie principale |
| :--- | :--- | :--- | :--- |
| `app_metadata` | Technique local pur | Aucun | Stocke `syncCursor`, `lastPullAt`, `deviceId` (UUID local anonyme), `activeSyncLease`. |
| `taxonomy_catalog` | Catalogue référentiel | **Pull** | Serveur autoritaire, delta incrémental (`updatedSince`). |
| `learning_paths` | Catalogue parcours | **Pull** | Serveur autoritaire ; statuts `PUBLISHED` / `UPDATE_NEEDED` uniquement. |
| `resources_catalog` | Catalogue ressources | **Pull** | Serveur autoritaire ; retrait immédiat côté client si `SUSPENDED` (`BR-09` / Tome 2). |
| `resource_contents` | Contenus pédagogiques | **Pull** | Serveur autoritaire, téléchargement incrémental ou à la demande + mise en cache locale. |
| `assessments_catalog` | Définitions évaluations | **Pull** | Serveur autoritaire, `isCertifying: false` invariable (`BR-13`). |
| `watch_items_cache` | Veille scientifique (`M06`) | **Pull** | Serveur autoritaire, validation humaine préalable obligatoire (`BR-11`), purge `SUSPENDED`. |
| `learning_events` | Journal d'apprentissage | **Push Outbox + Pull** | Append-only immuable (`id` UUID), union ensembliste sans conflit. |
| `assessment_attempts` | Tentatives formatives | **Push Outbox + Pull** | Append-only immuable (`id` UUID), union ensembliste sans conflit. |
| `user_preferences` | Préférences apprenant | **Push Outbox + Pull** | Mutable, LWW par `updatedAt` (coalescing local avant envoi). |
| `reading_positions` | Position de lecture (`BR-04`) | **Push Outbox + Pull** | Mutable, Max-Recency LWW par `lastOpenedAt` (coalescing local). |
| `favorites_and_plans` | Favoris, Notes, Programme | **Push Outbox + Pull** | Mutable avec tombstone (`deletedAt`), règles différenciées `FAVORITE`/`WEEKLY_PLAN` vs `NOTE`. |
| `progress_projections` | Projections calculées | **Dérivé local** | **Jamais poussé** : recalculé localement et de façon déterministe après Pull/Push. |
| `sync_outbox_meta` | File d'attente Outbox | **Technique Outbox** | Persiste localement les mutations en attente de livraison au serveur. |

> **Mode sans compte (100 % local)** : si l'utilisateur n'est pas authentifié en J2, aucune entrée Outbox n'est mise en file (ou reste inerte hors session) et l'application fonctionne exactement comme en J1. Lors d'une première connexion volontaire sur un appareil contenant déjà des données J1, l'UI propose explicitement de **rattacher et fusionner les données locales** vers le compte (sans écrasement silencieux).

---

## 3. Architecture de la File Outbox & Évolution Dexie (`v1` → `v2`)

### 3.1 Migration Dexie additive (`ISP_LEARN_DB_SCHEMA_VERSION = 2`)

La montée de schéma Dexie de la version `1` vers la version `2` doit être **strictement additive** et ne supprimer aucune donnée utilisateur issue du Jalon 1 :
- Conservation intacte des 14 stores existants.
- Enrichissement de `sync_outbox_meta` (nouveaux champs et index) et ajout éventuel de tombstones locaux (`deletedAt`) sur `favorites_and_plans` pour propager les suppressions hors-ligne.
- Reprise des anciens enregistrements `DISABLED_IN_J1` ou `FAILED` (si présents) vers le modèle v2 via une fonction `upgrade` déterministe.

### 3.2 Contrat d'enregistrement `SyncOutboxRecord` (`sync_outbox_meta`)

En J2, chaque entrée de `sync_outbox_meta` suit un schéma Zod strict :

```ts
type SyncOutboxStatusV2 =
  | 'DISABLED_IN_J1'   // Héritage J1 conservé pour compatibilité de lecture
  | 'PENDING'          // Prêt pour envoi immédiat
  | 'IN_FLIGHT'        // Verrouillé par le worker de flush en cours
  | 'SYNCED'           // Confirmé par le serveur (conservé brièvement pour audit/dédup puis purgé)
  | 'FAILED_RETRYABLE' // Échec transitoire (réseau, 429, 5xx) en attente de backoff
  | 'DEAD_LETTER';     // Rejet permanent (400/403/422) nécessitant action ou correction

interface SyncOutboxRecordV2 {
  id: string;                        // UUID v4 local unique de l'entrée outbox
  idempotencyKey: string;            // UUID v4 immuable à travers tous les retries
  entityStore: SyncablePushStore;    // Store métier cible
  entityId: string;                  // Identifiant canonique de l'entité mutée
  operation: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: Record<string, unknown>;  // Snapshot complet ou delta validé par Zod + filtré D-18
  baseRevision: string | null;       // Révision serveur connue avant mutation (optimistic concurrency)
  clientTimestamp: string;           // ISO-8601 UTC avec offset
  status: SyncOutboxStatusV2;
  attemptCount: number;              // Nombre de tentatives HTTP déjà effectuées
  nextRetryAt: string | null;        // ISO-8601 UTC ; null si immédiat ou terminé
  inFlightSince: string | null;      // ISO-8601 UTC ; sert à récupérer les verrous orphelins
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}
```

**Index Dexie cible en version 2 pour `sync_outbox_meta`** :
- `'id, &idempotencyKey, [status+nextRetryAt], [entityStore+entityId], createdAt'`

### 3.3 Atomicité locale & Garde-fou D-18 avant mise en file

Toute mutation métier initiée par la couche `Application` lorsque l'utilisateur est authentifié pour la sync doit s'exécuter dans **une seule transaction Dexie `rw`** regroupant :
1. La validation **Zod** du modèle métier.
2. Le passage du filtre anti-données patient **`assertNoPatientData` (`D-18 / BR-15`)** sur tout champ texte libre (ex. `PersonalNoteEntry.body`, `WeeklyPlanItem.label`). Si une donnée potentiellement identifiante est détectée, la mutation est bloquée localement avant toute écriture Outbox.
3. L'écriture dans le store métier (`reading_positions`, `learning_events`, `favorites_and_plans`, etc.).
4. L'insertion (ou le coalescing) dans `sync_outbox_meta`.

> Si la transaction échoue (`STORAGE_WRITE_ERROR`), **aucune écriture partielle** n'est validée et l'UI affiche l'erreur honnête (`D-22`).

---

## 4. Flux de Synchronisation (Diagramme)

```mermaid
flowchart TD
    A["Action apprenant dans UI"] --> B["Cas d'usage Application"]
    B --> C{"Validation Zod et filtre D-18/BR-15"}
    C -- "Invalide ou donnee patient" --> D["Rejet local explicite sans ecriture Outbox"]
    C -- "Valide" --> E["Transaction Dexie atomique : Store metier + sync_outbox_meta PENDING"]
    E --> F["UI mise a jour immediatement (100 % Offline-First)"]
    F --> G{"Connecte + en ligne + verrou multi-onglets acquis ?"}
    G -- "Non" --> H["Reste en file locale PENDING sans bloquer l'apprenant"]
    G -- "Oui" --> I["Coalescing et marquage IN_FLIGHT par lot de 20 max"]
    I --> J["Push Edge Function Sync Batch avec idempotencyKey"]
    J -- "200 OK / deja applique" --> K["Marquage SYNCED + mise a jour baseRevision"]
    J -- "401 Auth expiree" --> L["Retour PENDING + pause sync + invite reconnexion"]
    J -- "408 / 429 / 5xx / offline" --> M["Statut FAILED_RETRYABLE + backoff exponentiel"]
    J -- "400 / 403 / 422 permanent" --> N["Statut DEAD_LETTER + alerte honnete utilisateur"]
    K --> O["Pull delta serveur (updatedSince = syncCursor)"]
    O --> P["Resolution conflits + purge SUSPENDED + MAJ syncCursor"]
    P --> Q["Recalcul deterministe local de progress_projections"]
```

---

## 5. Idempotence, Coalescing et Reprises Réseau

### 5.1 Idempotence bout-en-bout

1. **Côté client** : chaque entrée Outbox reçoit un `idempotencyKey` (UUID v4) à sa création. Ce `idempotencyKey` **ne change jamais** lors des tentatives suivantes (`FAILED_RETRYABLE` → `PENDING`).
2. **Côté serveur (PostgreSQL)** : table dédiée `sync_applied_mutations` :
   - Clé primaire composite ou unique : `(user_id, idempotency_key)`.
   - Colonnes : `entity_store`, `entity_id`, `operation`, `server_revision`, `applied_at`.
   - Dans la transaction SQL d'application : si `idempotency_key` existe déjà pour cet utilisateur, le serveur **n'applique pas une seconde fois la mutation** et retourne le résultat déjà enregistré (`status: 'ALREADY_APPLIED'`, `serverRevision`).
3. **Double sécurité append-only** : sur `learning_events` et `assessment_attempts`, `INSERT ... ON CONFLICT (id) DO NOTHING` garantit qu'aucun événement ne peut être comptabilisé deux fois dans la progression.

### 5.2 Coalescing local (économie de bande passante mobile)

Avant l'envoi d'un lot, pour les stores **mutables** à haute fréquence (`reading_positions`, `user_preferences`), si plusieurs mutations `PENDING` ciblent le même `(entityStore, entityId)` :
- Les mutations `UPDATE` successives sont fusionnées localement en une seule mutation conservant le dernier payload, la `baseRevision` initiale et le `clientTimestamp` le plus récent.
- **Interdit** sur `learning_events` et `assessment_attempts` (append-only : chaque événement est conservé intégralement).

### 5.3 Gestion des reprises réseau et concurrence multi-onglets

1. **Verrouillage multi-onglets** :
   - Utilisation de la **Web Locks API** (`navigator.locks.request('isp-learn-outbox-sync', { ifAvailable: true }, ...)`) afin qu'un seul onglet ou worker vide l'Outbox à la fois.
   - Fallback si `navigator.locks` est indisponible : bail horodaté dans `app_metadata` (`activeSyncLease` avec TTL de `30 s`).
2. **Récupération après crash / fermeture brutale** :
   - Au démarrage du moteur de sync, tout enregistrement resté `IN_FLIGHT` avec `inFlightSince` antérieur à `60 s` est automatiquement ramené à `PENDING` (l'idempotence serveur protège contre un envoi déjà abouti).
3. **Déclencheurs du flush (sans bloquer l'UI)** :
   - Passage de l'état hors-ligne à en ligne (`useOnlineStatus` / événement `online`).
   - Retour au premier plan de l'onglet (`visibilitychange` → `visible`) si des éléments sont `PENDING`.
   - Action manuelle explicite (« Synchroniser maintenant » dans `Plus` / indicateur de sync).
   - Intervalle doux (ex. toutes les `5 minutes`) uniquement si l'onglet est actif, connecté et qu'il reste des éléments éligibles.
   - *Note Safari/iOS* : l'API `Background Sync` (`SyncManager`) peut être activée en amélioration progressive sur navigateurs compatibles, mais **le contrat ne doit jamais dépendre d'elle** pour garantir la reprise sur iOS/Safari.
4. **Lots bornés & Politique de retry** :
   - Taille de lot : maximum **20 mutations** ou **256 Ko** par requête, triées par `createdAt ASC` (respect de l'ordre causal).
   - Backoff exponentiel avec jitter aléatoire `±20 %` : `2s → 5s → 15s → 45s → 2m → 5m → 15m` (plafonné à 15 min tant que la session reste ouverte).
   - Classification stricte des réponses :
     - **`200 / 207` (item `APPLIED` ou `ALREADY_APPLIED`)** : passe en `SYNCED` (nettoyé après 7 jours ou au-delà de 200 entrées archivées).
     - **`401 Unauthorized` (token expiré)** : l'item revient en `PENDING` (non incrémenté en erreur fatale), le moteur se met en pause proprement et affiche un état honnête « Reconnexion requise — vos données restent enregistrées localement ».
     - **`408`, `429` (respect `Retry-After`), `5xx`, erreur réseau** : passe en `FAILED_RETRYABLE` avec calcul de `nextRetryAt`.
     - **`400`, `403`, `422` (payload invalide, violation `D-18`, violation RBAC)** : passe en `DEAD_LETTER` après enregistrement du `lastErrorCode` et `lastErrorMessage` ; aucune boucle infinie de retry ; exposé honnêtement à l'utilisateur pour correction ou abandon explicite.

---

## 6. Stratégie de Résolution de Conflits par Entité

| Entité / Store | Type | Règle de résolution serveur & client | Justification métier |
| :--- | :--- | :--- | :--- |
| `learning_events` | Append-only | **Union par `id`** (`ON CONFLICT DO NOTHING`) | Un événement passé sur un appareil ne doit jamais écraser celui d'un autre appareil. |
| `assessment_attempts` | Append-only | **Union par `id`** (`ON CONFLICT DO NOTHING`) | Historique formatif complet conservé multi-appareils (`BR-13`). |
| `progress_projections` | Dérivé | **Recalcul local déterministe** après chaque Pull/Push | Évite tout conflit de compteurs ; `progress.ts` reste la source de calcul unique. |
| `reading_positions` | Mutable | **Max-Recency LWW** sur `lastOpenedAt` | On reprend au point de lecture le plus récent sans altérer la progression (`BR-04`). |
| `user_preferences` | Mutable | **LWW horodaté** sur `updatedAt` | Préférences simples (`language`, `theme`, `fontScale`, etc.) convergentes. |
| `FAVORITE` (`favorites_and_plans`) | Mutable + Tombstone | **LWW par `id` + `deletedAt`** | Une suppression hors-ligne reste définitive grâce au tombstone (`deletedAt`), sans résurrection fantôme. |
| `WEEKLY_PLAN` (`favorites_and_plans`) | Mutable + Tombstone | **LWW par `id` + `deletedAt`** | Aucun retard ni pénalité imposé (`BR-05`) ; un élément ignoré/supprimé reste honoré. |
| `NOTE` (`PersonalNoteEntry`) | Texte libre | **Préservation sans perte sur conflit de révision** | Si `baseRevision !== serverRevision`, le serveur conserve la révision distante et retourne le conflit ; le client crée une copie locale horodatée (ex. suffixée `[Conflit de synchronisation]`) pour que **aucune note de l'infirmier ne soit jamais silencieusement écrasée**. |
| Catalogues & Veille | Lecture seule apprenant | **Serveur autoritaire** (`Pull delta`) | Un contenu passé en `SUSPENDED` côté serveur est immédiatement retiré de la visibilité apprenant locale (`BR-09` / Tome 2). |

---

## 7. Garantie 100 % Utilisable Hors-Ligne & Honnêteté UI (`D-22 / D-23`)

### Parcours garantis 100 % fonctionnels hors-ligne en Jalon 2
- Navigation complète (5 destinations + lecteur dédié + recherche locale FR/AR).
- Lecture des parcours, leçons, fiches, procédures et cas déjà mis en cache localement.
- Passage des 4 formats d'évaluations formatives (`MCQ`, `CASE_VIGNETTE`, `FLASHCARD_SELF_CHECK`, `CLINICAL_REASONING_SCENARIO`) et consultation des corrections/rationales.
- Suivi complet de progression (`learning_events` + `progress_projections`), positions de lecture (`reading_positions`), favoris, notes personnelles et programme hebdomadaire souple.
- Consultation en lecture seule du cache local `watch_items_cache` (si déjà synchronisé au moins une fois).
- Export et import JSON local validé par Zod.

### États d'indicateur de synchronisation UI (Accessibles WCAG 2.2 AA, FR/AR)

L'UI n'affiche jamais de faux statut « Synchronisé » lorsque des mutations sont en attente ou que l'appareil est hors-ligne :
1. **`Mode local uniquement`** (non connecté) : fonctionnement identique à J1.
2. **`Hors ligne — Enregistré sur cet appareil (N en attente)`** : l'utilisateur sait que son travail est en sécurité dans IndexedDB.
3. **`Synchronisation en cours…`** : annonce polie non intrusive.
4. **`À jour (dernière synchro : HH:MM)`** : file `PENDING` / `FAILED_RETRYABLE` vide et `DEAD_LETTER = 0`.
5. **`Reconnexion requise`** (`401`) : les mutations locales restent intactes dans l'Outbox.
6. **`Action requise sur N élément(s)`** (`DEAD_LETTER`) : accès direct aux détails d'erreur (ex. donnée patient détectée ou conflit de note) avec options *Corriger*, *Réessayer* ou *Supprimer de la file*.
