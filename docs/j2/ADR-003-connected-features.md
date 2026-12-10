# ADR-003 — Contrats et Garde-fous des Fonctionnalités Connectées (`Veille scientifique M06` & `Assistant IA M07`)

- **Identifiant** : `ADR-003`
- **Statut** : `PROPOSÉ — En attente de validation`
- **Date** : `2026-12-10`
- **Périmètre** : Activation connectée de `M06 Veille scientifique` et `M07 Assistant IA` en Jalon 2
- **Références** :
  - [Page Veille scientifique J1](file:///c:/Projets/isp-learn-v2/src/modules/scientific-watch/ScientificWatchPage.tsx)
  - [Page Assistant IA J1](file:///c:/Projets/isp-learn-v2/src/modules/ai-assistant/AiAssistantPage.tsx)
  - [Règles métier & détecteur patient J1](file:///c:/Projets/isp-learn-v2/src/core/domain/business-rules.ts)
  - [Cycle éditorial à 8 statuts J1](file:///c:/Projets/isp-learn-v2/src/core/domain/editorial.ts)
  - [Hook état réseau J1](file:///c:/Projets/isp-learn-v2/src/shared/hooks/useOnlineStatus.ts)

---

## 1. Contexte et Invariants Produit

En Jalon 1 (`v1.0-j1`), les écrans `ScientificWatchPage` (`M06`) et `AiAssistantPage` (`M07`) affichent honnêtement l'état `HonestStateCard` (« Disponible en version connectée ») accompagné de `NonClinicalNotice`.

Lors de leur activation au Jalon 2, les invariants suivants demeurent **non négociables** :
- **Navigation (`D-08..10`)** : `Veille scientifique` reste l'une des 5 destinations principales (mobile + sidebar desktop) ; `Assistant IA` reste accessible depuis `Plus` et via des entrées contextuelles (ex. depuis une fiche ou le lecteur), **jamais comme un 6e onglet**.
- **Non clinique (`D-02`)** : ISP-Learn est exclusivement une plateforme de formation continue et documentaire (zéro aide à la décision clinique, zéro diagnostic, zéro prescription ni recommandation thérapeutique individualisée).
- **Zéro donnée patient (`D-18 / BR-15`)** : aucune donnée patient réelle ne doit être saisie, stockée ou transmise à un LLM ou à un workflow `n8n`.
- **Verrou éditorial humain (`BR-11`)** : ni l'IA ni `n8n` ne peuvent valider ou publier un contenu seuls.
- **Offline-First & Honnêteté UI (`D-22 / D-23`)** : dégradation gracieuse explicite hors-ligne, sans erreur silencieuse ni faux contenu.

---

## 2. Volet A — Contrat `Veille scientifique` (`M06`)

### 2.1 Chaîne d'ingestion `n8n` et Verrou `BR-11`

```mermaid
flowchart LR
    A["Sources approuvees (OMS, MSP, revues, guides)"] --> B["Workflow n8n planifie"]
    B --> C["Filtrage D-18 / BR-15 + schema Zod"]
    C --> D["API Ingestion Supabase (Role technique N8N_AUTOMATION)"]
    D --> E["Insertion en statut DRAFT ou IN_REVIEW uniquement"]
    E --> F["Double validation humaine BR-06 / BR-07"]
    F --> G["Publication humaine PUBLISHED + Audit BR-16"]
    G --> H["Pull PWA vers watch_items_cache"]
```

Contraintes techniques strictes sur l'ingestion `n8n` :
1. **Périmètre technique restreint** : le jeton `n8n` (secret côté serveur / Edge Function avec signature HMAC et IP/secret dédié) ne peut appeler **que** l'endpoint d'ingestion des brouillons de veille (`actorType: 'N8N_AUTOMATION'`).
2. **Interdiction SQL + Domaine (`BR-11`)** : une contrainte PostgreSQL (RLS + trigger) et `validateEditorialTransition` dans `src/core/domain/editorial.ts` interdisent formellement à `N8N_AUTOMATION` toute transition vers `READY_FOR_PUBLICATION` ou `PUBLISHED`.
3. **Traçabilité** : chaque item de veille comporte obligatoirement `sourceName`, `sourceUrl` (HTTPS vérifié), `publishedAt` de la source, `domainIds`, et la trace humaine de validation (`BR-06`, `BR-07`, `BR-16`).
4. **Retrait immédiat (`SUSPENDED`)** : si un item publié est suspendu pour erreur ou alerte éditoriale, le prochain Pull le retire immédiatement de la visibilité apprenant dans `watch_items_cache`.

### 2.2 Contrat `WatchRemotePort` (`src/core/application/`)

- **Opération** : `pullWatchItems({ updatedSince?: IsoDateTimeString, domainIds?: string[], cursor?: string, limit?: number })`
- **Réponse validée par Zod avant écriture dans `watch_items_cache`** :
  - `items`: liste d'items avec `status` limité côté apprenant à `PUBLISHED | UPDATE_NEEDED`, `nonClinicalDisclaimer: true`, `containsRealPatientData: false`, `reviewedAt`.
  - `suspendedIds`: identifiants passés en `SUSPENDED` ou `ARCHIVED` depuis `updatedSince`, à purger immédiatement du cache local.
  - `nextCursor` et `syncedAt`.
- **UI M06** :
  - Bandeau `NonClinicalNotice` obligatoire.
  - Filtres par domaines (`taxonomy_catalog`) et recherche locale dans le cache.
  - Mention claire de la source et avertissement explicite lors de l'ouverture d'un lien externe hors PWA.

### 2.3 Dégradation gracieuse hors-ligne (`M06`)

| Situation réseau | État de `watch_items_cache` | Comportement attendu |
| :--- | :--- | :--- |
| **En ligne** | Vide ou existant | Synchronisation incrémentale au chargement ou via bouton « Actualiser », horodatage de dernière mise à jour visible. |
| **Hors ligne** | **Contient des items** | Lecture et filtrage **100 % fonctionnels** sur `watch_items_cache` ; bandeau informatif honnête (« Hors ligne — Affichage du cache du JJ/MM à HH:MM ») ; liens externes signalés comme nécessitant une connexion. |
| **Hors ligne** | **Cache vide** | Affichage d'`HonestStateCard` : aucune donnée fictive, explication claire qu'une première connexion est nécessaire pour télécharger la veille validée. |

---

## 3. Volet B — Contrat `Assistant IA` documentaire (`M07`)

### 3.1 Périmètre non-clinique absolu (`D-02`) et RAG borné

L'Assistant IA d'ISP-Learn est exclusivement un **assistant documentaire et pédagogique** :
1. **Corpus RAG strictement verrouillé** : l'index `pgvector` n'indexe et ne restitue **que** les segments issus des ressources ISP-Learn au statut `PUBLISHED` (et fiches de veille au statut `PUBLISHED`). Les statuts `DRAFT`, `IN_REVIEW`, `SUSPENDED` et `ARCHIVED` sont exclus de l'index de recherche.
2. **Interdictions cliniques explicites (`D-02`)** :
   - Le système prompt serveur, le classifieur d'intention amont et le format de sortie refusent toute demande de diagnostic médical, d'interprétation de résultats pour un patient réel, de prescription, de calcul de posologie patient ou de triage d'urgence.
   - En cas de demande clinique ou de situation patient personnalisée, l'assistant retourne le statut `REFUSED_CLINICAL` avec un message pédagogique redirigeant vers les protocoles institutionnels du service / le médecin référent et les ressources de formation du catalogue.
3. **Mention `D-02` permanente** :
   - `NonClinicalNotice` est affiché en permanence sur la page `AiAssistantPage` (non masquable).
   - Chaque réponse générée inclut une mention compacte rappelant sa nature documentaire non-clinique.
4. **Citations obligatoires & anti-hallucination** :
   - Toute réponse `ANSWERED` doit citer au moins une source du corpus (`resourceId`, titre, section, version) sous forme de lien cliquable ouvrant directement le lecteur local (`M04`) sur la ressource correspondante.
   - Si aucune source `PUBLISHED` pertinente n'atteint le seuil de similarité requis, l'Edge Function ne doit pas extrapoler ni inventer : elle retourne `NO_VERIFIED_SOURCE`.
5. **Verrou `BR-11`** : l'assistant IA opère en **lecture seule** et ne dispose d'aucun droit d'écriture sur le catalogue, les validations éditoriales ou les évaluations.

### 3.2 Double barrière anti-données patient (`D-18 / BR-15`)

Pour garantir qu'aucune donnée patient réelle ne transite vers un fournisseur LLM ni ne soit stockée :

| Couche | Mécanisme exact | Comportement en cas de détection |
| :--- | :--- | :--- |
| **Barrière 1 — Client (avant tout appel réseau)** | Exécution synchrone de `detectPotentialPatientData` / `assertNoPatientData` (`src/core/domain/business-rules.ts` : NIN algérien 18 chiffres, CNAS/CASNOS/NSS, marqueurs FR/AR explicites, téléphones `+213`/`05/06/07`, e-mails) complétée en J2 par la détection de combinaisons identifiantes (date de naissance complète + initiale/nom/numéro de lit ou service). | **Blocage immédiat côté navigateur** : aucune requête HTTP n'est émise. Message accessible (FR/AR) expliquant le motif détecté sans réafficher la donnée brute, avec aide à la reformulation anonymisée. |
| **Barrière 2 — Serveur (Edge Function proxy IA)** | Ré-exécution systématique du même moteur de détection côté serveur avant tout appel au modèle d'embeddings ou au LLM. | Rejet HTTP **`422 Unprocessable Entity`** (`code: 'PATIENT_DATA_DETECTED'`). **Le prompt rejeté n'est jamais journalisé** ni conservé en base (seul un compteur technique anonyme d'incident de filtrage peut être incrémenté). |
| **Minimisation & Rétention Zéro LLM** | Aucun `userId`, e-mail ou nom de l'apprenant n'est envoyé dans le payload vers le fournisseur LLM. Le contrat fournisseur doit activer le mode *Zero Data Retention / No Training*. | Conformité `D-18 / BR-15` et préparation loi n° 18-07. |
| **Politique d'historique local** | Par défaut en J2, **l'historique des échanges avec l'Assistant IA n'est pas persisté** dans IndexedDB ni sur le serveur (mémoire de session volatile uniquement + bouton explicite « Effacer l'échange »). | Aligne `M07` sur la règle de confidentialité appliquée à l'historique de recherche (`BR-15`). |

### 3.3 Contrat `AiAssistantPort` (`src/core/application/`)

```ts
export type AiResponseStatus =
  | 'ANSWERED'
  | 'REFUSED_CLINICAL'
  | 'REFUSED_PATIENT_DATA'
  | 'NO_VERIFIED_SOURCE'
  | 'RATE_LIMITED';

export interface AiCitation {
  resourceId: string;
  title: string;
  sectionId?: string;
  sectionHeading?: string;
  version: string;
}

export interface AiQueryRequest {
  question: string;
  locale: 'fr' | 'ar';
  contextResourceId?: string; // Contexte pédagogique optionnel depuis le lecteur M04
}

export interface AiQueryResponse {
  status: AiResponseStatus;
  answerMarkdown?: string;
  citations: AiCitation[];
  refusalReasonCode?: string;
  nonClinicalDisclaimer: true;
  generatedAt: string;
}
```

Garde-fous d'exploitation côté Edge Function :
- Authentification JWT vérifiée (utilisateur authentifié actif) ;
- Limitation de débit par utilisateur (rate-limiting journalier/horaire pour maîtriser les coûts) ;
- Validation stricte du schéma de sortie par **Zod** avant rendu dans React.

### 3.4 Dégradation gracieuse hors-ligne (`M07`)

Lorsque `useOnlineStatus()` vaut `false` (ou si l'utilisateur n'est pas connecté / que l'appel réseau échoue) :
1. Le formulaire d'envoi est proprement désactivé (`disabled` avec libellé explicite, pas d'échec silencieux).
2. `HonestStateCard` affiche l'état réel (`Hors ligne` ou `Connexion requise`) et propose **deux actions de repli immédiates 100 % hors-ligne** :
   - Ouvrir la **Recherche globale locale FR/AR (`M15`)** sur les ressources téléchargées ;
   - Ouvrir la **Bibliothèque locale (`M05`)** et les fiches déjà mises en cache.

---

## 4. Exigences Transversales FR/AR (`RTL`) et WCAG 2.2 AA

Tout composant ajouté en J2 sur `M06` et `M07` doit respecter sans exception les règles J1 :
- **Bilinguisme & RTL (`C-10`)** : dictionnaires complets `fr.ts` et `ar.ts` ; **uniquement** des propriétés logiques CSS/Tailwind (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `border-s`, `rtl:rotate-180`).
- **WCAG 2.2 AA (`D-21`)** : un seul `<h1>` par page, zones live polies (`aria-live="polite"`) pour les états de chargement/réponse/blocage D-18, navigation clavier complète sur les filtres et citations, contraste >= 4.5:1, cibles tactiles >= 44×44 px, respect de `prefers-reduced-motion`.

---

## 5. Matrice de Conformité Récapitulative

| Exigence | Couverture `Veille scientifique (M06)` | Couverture `Assistant IA (M07)` |
| :--- | :--- | :--- |
| **`D-02` Non clinique** | `NonClinicalNotice` + sources documentaires uniquement | `NonClinicalNotice` + prompt/classifieur anti-clinique + `REFUSED_CLINICAL` |
| **`D-18 / BR-15` Zéro donnée patient** | Filtrage lors de l'ingestion `n8n` + aucune saisie patient | Double barrière Client + Edge Function (`422`) + zéro rétention prompt |
| **`BR-11` Pas d'auto-publication** | `n8n` limité à `DRAFT`/`IN_REVIEW` (SQL + Domain) | Lecture seule sur `PUBLISHED`, zéro droit d'écriture |
| **`BR-06/07` & `BR-16`** | Double validation humaine + audit serveur avant `PUBLISHED` | Citations liées uniquement aux versions `PUBLISHED` validées |
| **Offline-First (`D-22/23`)** | Cache complet `watch_items_cache` + état honnête si vide | Dégradation honnête + redirection vers `M15` et `M05` locaux |
| **Navigation (`D-08..10`)** | 4e destination principale inchangée | Dans `Plus` + accès contextuels, jamais un 6e onglet |
