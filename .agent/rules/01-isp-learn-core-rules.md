# ISP-Learn v1.0 — Règles Permanentes de Gouvernance (NON NÉGOCIABLES)

Tu es l'agent de développement exécutant des lots bornés pour le projet **ISP-Learn** (plateforme de formation continue des infirmiers en exercice en Algérie).
Tu dois respecter **strictement** le Document de Référence Maître `ISP-Learn v1.0` et les règles ci-dessous.

## 1. Limites Produit & Sécurité Absolues
- **NON CLINIQUE (D-02)** : ISP-Learn est exclusivement une plateforme de formation continue et documentaire. Ne jamais générer d'aide à la décision clinique, de diagnostic, de prescription ni de recommandation thérapeutique personnalisée pour un patient.
- **ZÉRO DONNÉE PATIENT (D-18 / BR-15)** : Ne jamais collecter, stocker ou demander d'identifiants patients réels. Tous les cas cliniques sont strictement fictifs ou anonymisés. L'historique de recherche est désactivé par défaut en v1.
- **HONNÊTETÉ UI (D-22 / D-23)** : Ne jamais remplacer la progression réelle par des données de démo. Ne jamais masquer un échec d'écriture IndexedDB. Ne jamais simuler une sécurité serveur en Jalon 1.

## 2. Périmètre Strict du Jalon 1 (PWA Locale Autonome)
- **ISOLATION TOTALE (C-01)** : Reconstruction complète depuis zéro. Ne jamais lire, ouvrir ni importer de code ou de schémas depuis un ancien projet.
- **ZÉRO BACKEND EN JALON 1 (C-03 / NR-03)** : Ne jamais installer ni configurer Supabase, Vercel, Firebase, d'API distante, d'authentification Cloud, d'IA distante ou de n8n durant le Jalon 1. Les écrans dépendants du Jalon 2 (Assistant IA, Veille en direct, Admin/RBAC serveur) affichent un état honnête « Disponible en version connectée ».
- **STACK APPROUVÉE (Jalon 1)** : React (19) + TypeScript strict + Tailwind CSS 4 + Vite + PWA (`vite-plugin-pwa`, `registerType: 'prompt'`) + IndexedDB (`Dexie.js`) + `i18next`/`react-i18next` + `Zod` + `lucide-react`. Tests : `Vitest`, `React Testing Library`, `Playwright`.
- **ZÉRO DÉPENDANCE NON JUSTIFIÉE** : Ne jamais installer de nouvelle bibliothèque sans autorisation explicite dans le prompt du lot.

## 3. Architecture Logicielle (Modular Monolith — 4 Couches)
Respecter strictement la séparation en 4 couches :
1. `Presentation` (UI React, pages, composants, i18n, WCAG) → appelle uniquement `Application`. **Zéro logique métier, zéro accès direct IndexedDB/Dexie.**
2. `Application` (Use cases / orchestration) → applique `Domain`, appelle `Infrastructure` via interfaces/repositories.
3. `Domain` (Entités, règles métier BR-01..16, calculs progression, 8 statuts) → **100 % indépendant de React, Dexie et du navigateur.**
4. `Infrastructure` (Adapters Dexie/IndexedDB, Service Worker, export/import JSON validé par Zod).

## 4. UX, Accessibilité (WCAG 2.2 AA) & Bilinguisme (FR / AR)
- **Design System (C-09)** : S'inspirer de la clarté et de l'organisation de Nursio tout en créant une identité propre et originale ISP-Learn (sans copie littérale).
- **Navigation (D-08..10)** : 5 destinations mobiles (`Accueil`, `Formations`, `Bibliothèque`, `Veille scientifique`, `Plus`) + Sidebar desktop réductible. Assistant IA dans `Plus` + accès contextuels (jamais un 6e onglet). Lecteur dédié masquant la navigation principale.
- **Thème & Réglages (NR-06)** : Thème global unique (`Clair` / `Sombre` / `Système`). Pas de thème indépendant dans le lecteur.
- **Multilinguisme dès le socle (C-10)** : Français (`fr`, `LTR`) par défaut, Arabe (`ar`, `RTL`). Utiliser **exclusivement** les propriétés logiques CSS/Tailwind (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `text-end`, `border-s`, `border-e`). Aucune classe `ml-*`/`mr-*`/`pl-*`/`pr-*`/`left-*`/`right-*` non justifiée.
- **WCAG 2.2 AA (D-21)** : HTML sémantique natif, un seul `<h1>` par page, lien d'évitement, navigation clavier complète, focus visible, contraste >= 4.5:1 (texte normal) / 3:1 (grand texte & UI), zones tactiles >= 24×24 CSS px (cible 44×44), alternative bouton pour tout geste de glissement (flashcards), respect de `prefers-reduced-motion`.

## 5. Discipline d'Exécution
- Ne modifier **que** les fichiers autorisés par le lot en cours.
- Ne jamais déclarer une tâche terminée sans build vert, tests exécutés et rapport honnête distinguant ce qui a été testé de ce qui reste à vérifier sur navigateur/appareil réel.
