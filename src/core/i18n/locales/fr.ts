export const fr = {
  app: {
    name: 'ISP-Learn',
    subtitle: 'Formation continue infirmière',
    milestoneBadge: 'Mode hors ligne',
  },
  a11y: {
    skipToContent: 'Aller au contenu principal',
    navSidebar: 'Navigation principale',
    navBottom: 'Navigation mobile',
    collapseSidebar: 'Réduire le menu latéral',
    expandSidebar: 'Développer le menu latéral',
    backToMore: 'Retour à Plus',
    openSearch: 'Ouvrir la recherche locale',
    backToPrevious: 'Retour',
    toggleLanguageToAr: 'Changer la langue (AR)',
    toggleLanguageToFr: 'Changer la langue (FR)',
    switchToLightTheme: 'Passer au thème clair',
    switchToDarkTheme: 'Passer au thème sombre',
  },
  nav: {
    home: 'Accueil',
    catalog: 'Formations',
    library: 'Bibliothèque',
    aiAssistant: 'Assistant IA',
    aiAssistantShort: 'Assistant',
    scientificWatch: 'Veille scientifique',
    scientificWatchShort: 'Veille',
    more: 'Plus',
  },
  status: {
    connectedOnlyBadge: 'Version connectée',
    connectedOnlyTitle: 'Disponible en version connectée',
    phase2ReadyBadge: 'Base locale active',
    localActiveBadge: 'Disponible hors ligne',
    loading: 'Chargement en cours…',
    updateNeededBadge: 'Mise à jour prévue',
  },
  errors: {
    genericRead: 'Impossible de lire les données enregistrées sur cet appareil.',
    genericWrite: 'Impossible d’enregistrer les modifications sur cet appareil.',
    detailsTitle: 'Détails techniques',
  },
  nonClinical: {
    title: 'Usage exclusivement éducatif et documentaire',
    body: "ISP-Learn est une plateforme de formation continue pour les infirmiers. Elle ne fournit aucune aide à la décision clinique, aucun diagnostic, aucune prescription ni recommandation thérapeutique personnalisée. Aucune donnée patient réelle ne doit être saisie.",
    compactBody:
      'Plateforme de formation continue uniquement : aucune aide à la décision clinique ni donnée patient réelle.',
  },
  progressStatus: {
    NOT_STARTED: 'Non commencé',
    IN_PROGRESS: 'En cours',
    COMPLETED: 'Terminé',
  },
  resourceKind: {
    LESSON: 'Leçon',
    PROCEDURE: 'Procédure',
    CASE_STUDY: 'Cas d’étude fictif',
    SHEET: 'Fiche mémo',
    QUIZ: 'Quiz formatif',
    FLASHCARDS: 'Fiches de révision',
  },
  home: {
    title: 'Accueil',
    intro:
      'Vue d’ensemble locale de votre formation continue, stockée sur cet appareil sans connexion requise.',
    emptyTitle: 'Aucune formation locale enregistrée pour le moment',
    emptyDescription:
      'Votre espace de formation est prêt : aucune donnée fictive ni progression simulée n’est affichée. Explorez les formations disponibles pour synchroniser le catalogue sur cet appareil ou planifiez un objectif optionnel pour cette semaine.',
    syncingCatalogStatus: 'Synchronisation des formations publiées…',
    importAction: 'Importer un fichier JSON',
    planAction: 'Ouvrir le plan hebdomadaire',
    metricsTitle: 'Progression réelle locale',
    pathsMetricLabel: 'Parcours terminés',
    resourcesMetricLabel: 'Ressources terminées',
    weeklyMetricLabel: 'Objectifs de la semaine',
    favoritesMetricLabel: 'Favoris & notes',
    activePathsTitle: 'Parcours locaux',
    openPathResource: 'Ouvrir une ressource',
    weeklyOverviewTitle: 'Programme de la semaine',
    weeklyMinutes: 'minutes réalisées sur',
    weeklyNoPenalty: 'Souple et facultatif : aucune pénalité en cas de report.',
    quickLinksTitle: 'Accès rapides',
    openCatalog: 'Voir les formations',
    openLibrary: 'Ouvrir la bibliothèque',
    openProgress: 'Suivi de progression',
    openWeeklyPlan: 'Plan hebdomadaire',
    openSettings: 'Langue et thème',
    openAssessments: 'Évaluations formatives',
    openSearch: 'Recherche locale',
    openAiAssistant: 'Assistant IA',
    openGuide: 'Guide d’utilisation',
    resumeSectionTitle: 'Reprendre ma lecture',
    resumeAction: 'Reprendre',
    resumeReadingMarker: 'Repère de lecture',
    quickStartBadge: 'Prêt à apprendre',
    quickStartTitle: 'Reprendre ma lecture',
    quickStartDescription:
      'Aucune session en cours pour le moment. Choisissez un parcours ou une fiche pour démarrer à votre rythme.',
    quickStartAction: 'Explorer les formations',
    servicesStripTitle: 'Par service hospitalier',
    servicesStripSubtitle:
      'Accédez directement aux formations de votre spécialité et épinglez votre service principal.',
    pinnedServiceBadge: 'Mon service',
    pinServiceAction: 'Épingler ce service en premier',
    unpinServiceAction: 'Retirer l’épingle du service',
    onboardingTitle: 'Bienvenue sur ISP-Learn',
    onboardingOfflineSummary:
      'Formations infirmières validées, accessibles 100 % hors ligne sur votre téléphone.',
    onboardingGuideLink: 'Voir le guide complet',
    onboardingSelectServicePrompt: 'Choisissez votre service principal',
    onboardingSkipAction: 'Passer',
    onboardingServiceConfiguredToast: 'Service principal configuré : {{service}}',
    expressReviewTitle: 'Révision express · 2 min (3 questions)',
    expressReviewSubtitleService: 'Ciblée sur {{service}} · 100 % hors ligne',
    expressReviewSubtitleDefault:
      '3 questions rapides pour ancrer vos repères · 100 % hors ligne',
    expressReviewStartAction: 'Démarrer',
  },
  catalog: {
    title: 'Formations',
    intro: 'Parcours structurés et ressources canoniques disponibles localement sur votre appareil.',
    emptyTitle: 'Catalogue local vide',
    emptyDescription:
      'Aucun parcours ni ressource n’est encore importé sur cet appareil. Importez une sauvegarde ou un pack de formations depuis la Bibliothèque.',
    goToImport: 'Aller à l’import JSON',
    filterLabel: 'Filtrer les formations locales',
    filterPlaceholder: 'Rechercher par titre ou résumé…',
    allDomains: 'Tous les services hospitaliers',
    serviceFilterLabel: 'Service hospitalier',
    clearServiceFilter: 'Réinitialiser',
    servicesCountSuffix: 'services hospitaliers',
    noSearchHistoryNotice: 'Filtrage local instantané : aucun historique de recherche conservé.',
    noFilterResults: 'Aucun parcours ni ressource ne correspond à ce filtre.',
    pathsSectionTitle: 'Parcours de formation',
    standaloneSectionTitle: 'Ressources complémentaires',
    objectivesTitle: 'Objectifs définis à l’avance',
    requiredLabel: 'Obligatoire',
    optionalLabel: 'Facultative (non bloquante)',
    requiredProgress: 'obligatoires terminées',
    optionalProgress: 'facultatives',
    estimatedDuration: 'min estimées',
    openInReader: 'Ouvrir dans le lecteur',
    openGlobalSearch: 'Recherche locale approfondie',
    allServicesShort: 'Tous',
    allServicesModalTrigger: 'Tous les services ({{count}})',
    allServicesModalTitle: 'Tous les services hospitaliers',
    allServicesModalSearchPlaceholder: 'Filtrer les services…',
    closeModal: 'Fermer',
    startPathAction: 'Commencer',
    continuePathAction: 'Continuer',
    reviewPathAction: 'Revoir',
    showLessonsAction: 'Voir les leçons ({{count}})',
    hideLessonsAction: 'Masquer les leçons',
  },
  reader: {
    exitReader: 'Quitter le lecteur',
    exitReaderShort: 'Quitter',
    notFoundTitle: 'Ressource introuvable ou retirée',
    notFoundDescription:
      'Cette ressource n’est pas disponible localement ou a été retirée de la vue apprenant.',
    backToCatalog: 'Retour aux formations',
    versionLabel: 'Version',
    humanValidatedBadge: 'Validé · Double relecture humaine',
    progressSectionTitle: 'Progression pédagogique',
    progressSeparateHint:
      'La validation pédagogique reste indépendante de votre repère de lecture.',
    markStarted: 'Commencer',
    markCompleted: 'Marquer comme terminée',
    resetProgress: 'Réinitialiser',
    addFavorite: 'Ajouter aux favoris',
    removeFavorite: 'Retirer des favoris',
    readingPositionTitle: 'Repère de lecture local',
    readingPositionEmpty: 'Aucun repère de lecture enregistré.',
    readingPositionCurrent: 'Repère enregistré :',
    savePositionHere: 'Enregistrer ce repère',
    saveSectionMarker: 'Placer le repère sur cette section',
    positionSavedStatus: 'Position de lecture enregistrée sans modifier la progression.',
    objectivesTitle: 'Objectifs pédagogiques',
    contentSectionTitle: 'Contenu de la ressource',
    contentMissingNotice:
      'Le texte détaillé de cette ressource n’est pas encore disponible sur cet appareil.',
    keyTakeawaysTitle: 'Points clés à retenir',
    referencesTitle: 'Références documentaires',
    notesTitle: 'Notes personnelles locales',
    notesPrivacyWarning:
      'Rappel strict : n’inscrivez aucune donnée patient réelle (nom, dossier, NIN, CNAS, téléphone ou courriel).',
    noteLabel: 'Nouvelle note personnelle',
    notePlaceholder: 'Saisir un mémo de révision anonymisé…',
    saveNote: 'Enregistrer la note',
    deleteNote: 'Supprimer la note',
    emptyNotes: 'Aucune note enregistrée pour cette ressource.',
    noteSavedStatus: 'Note personnelle enregistrée localement.',
    tocLabel: 'Sommaire de la ressource',
    tocShortLabel: 'Sommaire',
    notesDrawerTrigger: 'Notes',
    closeDrawer: 'Fermer',
    fontSizeGroupLabel: 'Taille du texte',
    fontSizeSmallLabel: 'Réduire la taille du texte',
    fontSizeMediumLabel: 'Taille de texte normale',
    fontSizeLargeLabel: 'Agrandir la taille du texte',
    readingProgressBarLabel: 'Avancement de lecture',
    sectionBookmarked: 'Repère actif sur cette section',
    editNote: 'Modifier la note',
    saveNoteChanges: 'Enregistrer',
    cancelEdit: 'Annuler',
    noteUpdatedStatus: 'Note personnelle mise à jour.',
    markInProgress: 'En cours',
    launchQuizAction: 'Lancer le QCM',
    aiAssistantShortAction: 'Assistant IA',
    tableScrollHint: 'Tableau défilable horizontalement',
    calloutTakeawayLabel: 'À retenir',
    calloutWarningLabel: 'Attention',
    calloutInfoLabel: 'Repère clinique',
    linkedAssessmentsTitle: 'Évaluations formatives associées',
    openAssessment: 'Lancer l’évaluation formative',
    externalReferenceLabel: 'Consulter la référence',
    askAiAboutResource: 'Poser une question documentaire (Assistant IA)',
    askAiContextAction: 'Poser une question à l’IA sur cette leçon',
    aiShortLabel: 'IA',
    scheduleThisWeekAction: 'Planifier cette semaine',
    scheduledThisWeekAction: 'Planifié cette semaine',
    scheduledThisWeekToast: 'Ajouté à votre plan hebdomadaire.',
    expressSummaryTitle: 'Résumé express · 60 s',
    expressSummaryCountOne: '1 point clé',
    expressSummaryCountMany: '{{count}} points clés',
    expressSummaryVigilanceLabel: 'Vigilance',
    expressSummaryTakeawayLabel: 'À retenir',
    testKnowledgeCta: 'Tester mes connaissances sur cette leçon',
    expressFallbackCta: 'Lancer une révision express (3 questions)',
    expressFallbackMeta: '2 min · 100 % hors ligne',
    shortAssessmentFormat: {
      MCQ: 'QCM',
      CASE_VIGNETTE: 'Vignette',
      FLASHCARD_SELF_CHECK: 'Flashcards',
      CLINICAL_REASONING_SCENARIO: 'Scénario',
    },
  },
  library: {
    title: 'Bibliothèque',
    intro: 'Vos favoris, notes personnelles locales et outils de sauvegarde.',
    tabsLabel: 'Sections de la bibliothèque',
    tabFavorites: 'Favoris',
    tabNotes: 'Mes notes',
    tabBackup: 'Sauvegarde & Import',
    searchFavoritesLabel: 'Filtrer les favoris',
    searchFavoritesPlaceholder: 'Rechercher un favori par titre…',
    searchNotesLabel: 'Filtrer les notes',
    searchNotesPlaceholder: 'Rechercher dans vos notes…',
    clearFilter: 'Effacer le filtre',
    noFilterResults: 'Aucun élément ne correspond à votre recherche.',
    editNote: 'Modifier',
    saveEdit: 'Enregistrer',
    cancelEdit: 'Annuler',
    noteUpdatedStatus: 'Note mise à jour localement.',
    confirmDeletePrompt: 'Confirmer ?',
    confirmDeleteAction: 'Confirmer',
    cancelDeleteAction: 'Annuler',
    advancedJsonToggle: 'Mode avancé (coller du JSON)',
    importModeReplaceHint: 'Remplace entièrement les données locales actuelles.',
    importModeMergeHint: 'Ajoute ou met à jour sans effacer vos données existantes.',
    favoritesTitle: 'Favoris locaux',
    emptyFavoritesTitle: 'Aucun favori local',
    emptyFavoritesDescription:
      'Ajoutez une ressource en favori depuis le lecteur pour la retrouver rapidement ici.',
    browseCatalog: 'Parcourir les formations',
    openResource: 'Ouvrir',
    removeFavorite: 'Retirer',
    notesTitle: 'Notes personnelles',
    emptyNotesTitle: 'Aucune note personnelle',
    emptyNotesDescription:
      'Vos notes anonymisées créées dans le lecteur apparaîtront ici.',
    deleteNote: 'Supprimer',
    unknownResource: 'Ressource non présente dans le catalogue visible',
    backupTitle: 'Sauvegarde & importation locale',
    backupDescription:
      'Exportez l’ensemble de vos données de formation locales ou importez un fichier de sauvegarde ISP-Learn.',
    countsSummary: 'État actuel de la base locale',
    pathsCount: 'parcours',
    resourcesCount: 'ressources',
    assessmentsCount: 'évaluations',
    attemptsCount: 'tentatives',
    eventsCount: 'événements',
    favoritesCount: 'favoris',
    notesCount: 'notes',
    plansCount: 'éléments de plan',
    exportButton: 'Exporter la sauvegarde JSON',
    exportSuccess: 'Sauvegarde JSON générée et téléchargée.',
    importModeLabel: 'Mode d’importation',
    importModeReplace: 'Remplacer la base locale (REPLACE)',
    importModeMerge: 'Fusionner avec l’existant (MERGE)',
    importFileLabel: 'Importer depuis un fichier .json',
    importPasteLabel: 'Ou coller un contenu JSON ISP-Learn v1',
    importPastePlaceholder: '{"schemaVersion": 1, "appName": "ISP-Learn", ...}',
    importPasteButton: 'Importer le JSON saisi',
    importSuccess: 'Importation validée et enregistrée localement.',
    importRecordsCount: 'enregistrements importés.',
    importEmptyInput: 'Veuillez fournir un contenu JSON avant d’importer.',
  },
  progress: {
    title: 'Progression locale',
    intro: 'Suivi formatif calculé uniquement à partir de vos événements d’apprentissage enregistrés.',
    nonCertifyingNotice:
      'Suivi strictement formatif : les quiz et parcours complétés ne certifient pas la maîtrise clinique.',
    emptyTitle: 'Aucune progression locale enregistrée',
    emptyDescription:
      'Aucune donnée fictive n’est affichée. Importez des formations et validez des ressources pour suivre votre avancement réel.',
    summaryPaths: 'Parcours terminés',
    summaryResources: 'Ressources terminées',
    summaryEvents: 'Événements enregistrés',
    printExportButton: 'Imprimer / Exporter en PDF',
    printReportTitle: 'Bilan d’auto-formation continue',
    printExportDateLabel: 'Exporté le',
    printAssessmentsSummary: 'Évaluations formatives',
    printWeeklySummary: 'Plan hebdomadaire',
    printAttemptsSuffix: 'tentative(s) locale(s)',
    printDisclaimer:
      'Synthèse informative d’auto-formation continue locale — sans valeur certificative ni donnée patient (cadre éthique ISP-Learn).',
    pathsSectionTitle: 'Avancement par parcours',
    resourcesSectionTitle: 'Avancement par ressource',
    readingPositionsTitle: 'Positions de lecture enregistrées (séparées)',
    readingPositionsHint:
      'Le repère de lecture permet seulement de reprendre votre lecture sans valider la progression.',
    emptyReadingPositions: 'Aucune position de lecture enregistrée.',
    recentEventsTitle: 'Journal récent d’apprentissage',
    emptyEvents: 'Aucun événement d’apprentissage enregistré.',
    eventTypes: {
      RESOURCE_STARTED: 'Ressource commencée',
      RESOURCE_COMPLETED: 'Ressource terminée',
      RESOURCE_RESET: 'Progression réinitialisée',
      ASSESSMENT_SUBMITTED: 'Évaluation soumise',
    },
  },
  weeklyPlan: {
    title: 'Plan hebdomadaire',
    intro: 'Organisez librement vos sessions de révision hebdomadaires en local.',
    flexibleRuleNotice:
      'Programme 100 % facultatif, modifiable et ignorable à tout moment sans pénalité ni retard.',
    previousWeek: 'Semaine précédente',
    nextWeek: 'Semaine suivante',
    currentWeek: 'Semaine actuelle',
    weekLabel: 'Semaine ISO',
    summaryPlanned: 'Planifiés',
    summaryDone: 'Réalisés',
    summarySkipped: 'Ignorés',
    summaryMinutes: 'Minutes réalisées',
    summaryPenalty: 'Pénalités : 0',
    addTitle: 'Ajouter un objectif optionnel',
    labelField: 'Intitulé de la session',
    labelPlaceholder: 'Ex. Revoir la fiche asepsie des soins',
    minutesField: 'Durée prévue (minutes)',
    resourceField: 'Ressource liée (facultatif)',
    noResourceOption: 'Aucune ressource liée',
    addButton: 'Ajouter au plan',
    emptyTitle: 'Aucun objectif pour cette semaine',
    emptyDescription:
      'Ajoutez librement une session ou naviguez vers une autre semaine ISO.',
    statusPlanned: 'Planifié',
    statusDone: 'Réalisé',
    statusSkipped: 'Ignoré',
    deleteItem: 'Supprimer',
    openLinkedResource: 'Ouvrir la ressource',
  },
  scientificWatch: {
    title: 'Veille scientifique',
    intro: 'Synthèses documentaires validées et actualités des bonnes pratiques en soins infirmiers.',
    connectedDescription:
      'La veille scientifique synchronisée est disponible en version connectée. Aucun flux distant n’est actif dans cette version locale autonome.',
    emptyLocalTitle: 'Aucune fiche de veille en cache local',
    emptyLocalDescription:
      'Votre cache local est vide et aucun serveur distant n’est configuré sur cet appareil. Aucune donnée de démonstration fictive n’est affichée.',
    emptyOfflineBadge: 'Hors ligne — Cache vide',
    emptyOfflineTitle: 'Aucune veille téléchargée pour l’usage hors ligne',
    emptyOfflineDescription:
      'Une première connexion réseau avec un serveur configuré est nécessaire pour télécharger les synthèses de veille scientifique validées dans votre cache local.',
    connectedReadyBadge: 'Serveur de veille connecté',
    emptyRemoteTitle: 'Aucune synthèse de veille publiée pour le moment',
    emptyRemoteDescription:
      'Le cache local est vide. Utilisez le bouton d’actualisation ci-dessous pour récupérer les fiches de veille scientifique validées (statut PUBLISHED uniquement).',
    offlineCacheBadge: 'Cache hors-ligne actif',
    offlineCacheNotice:
      'Vous consultez actuellement le cache local stocké sur cet appareil. Les filtres restent 100 % fonctionnels sans connexion.',
    lastUpdatedLabel: 'Dernière mise à jour :',
    neverSynced: 'Jamais synchronisée',
    refreshButton: 'Actualiser',
    refreshingButton: 'Actualisation…',
    refreshSuccess: 'Cache local de veille mis à jour depuis les publications validées.',
    refreshUpToDate: 'La veille scientifique locale est déjà à jour.',
    refreshOfflineNotice:
      'Appareil hors ligne : impossible de contacter le serveur. Le cache local reste disponible.',
    genericLoadError: 'Impossible de lire le cache local de veille scientifique.',
    genericRefreshError: 'Impossible d’actualiser la veille scientifique depuis le serveur.',
    searchLabel: 'Filtrer la veille en cache',
    searchPlaceholder: 'Rechercher par mot-clé ou source…',
    noSearchHistoryNotice: 'Filtrage local instantané sur le cache : aucun historique conservé.',
    domainFilterLabel: 'Filtrer par thématique',
    allDomains: 'Toutes les thématiques',
    sourceFilterLabel: 'Filtrer par source',
    allSources: 'Toutes les sources',
    resultsCount: 'fiche(s) publiée(s)',
    noFilterResults: 'Aucune fiche de veille en cache ne correspond à ces filtres.',
    listSectionTitle: 'Synthèses validées en cache local',
    sourceLabel: 'Source',
    publishedOnLabel: 'Publié le',
    openSourceLink: 'Consulter la source externe',
    externalLinkNotice: 'Lien externe hors application ISP-Learn (HTTPS vérifié).',
    externalLinkOfflineHint: 'Connexion Internet requise pour ouvrir la source externe.',
  },
  more: {
    title: 'Plus',
    intro: 'Préférences d’affichage, langue de l’interface, suivi local et outils complémentaires.',
    languageSection: 'Langue de l’interface',
    themeSection: 'Apparence',
    localTrackingSection: 'Suivi local',
    libraryCardTitle: 'Bibliothèque',
    libraryCardDescription: 'Favoris locaux, notes personnelles et sauvegarde JSON.',
    quickUtilitiesSection: 'Aide & installation',
    guideCardTitle: 'Guide d’utilisation',
    guideCardDescription: 'Prendre en main les formations, le mode hors-ligne et l’Assistant IA.',
    shareCardTitle: 'Partager ISP-Learn',
    shareCardDescription: 'Envoyer le lien de la plateforme à vos collègues infirmiers.',
    sharePlatformText:
      'ISP-Learn — Plateforme bilingue FR/AR de formation continue infirmière, accessible hors ligne.',
    shareLinkCopiedToast: 'Lien copié dans le presse-papiers.',
    shareErrorToast: 'Impossible de partager ou copier le lien.',
    progressCardTitle: 'Progression locale',
    progressCardDescription: 'Parcours, ressources terminées et positions de lecture.',
    weeklyPlanCardTitle: 'Plan hebdomadaire',
    weeklyPlanCardDescription: 'Objectifs hebdomadaires souples et sans pénalité.',
    assessmentsCardTitle: 'Évaluations formatives',
    assessmentsCardDescription: '4 formats d’auto-évaluation locale sans note certificative.',
    searchCardTitle: 'Recherche locale',
    searchCardDescription: 'Recherche instantanée FR/AR sur vos contenus hors ligne.',
    toolsSection: 'Outils complémentaires',
    aiCardTitle: 'Assistant IA',
    aiCardDescription: 'Aide à la révision documentaire (version connectée).',
    governanceSection: 'Gouvernance & Édition (rôles habilités)',
    editorialCardTitle: 'Espace éditorial (M11–M13)',
    editorialCardDescription:
      'Brouillons, double validation scientifique/pédagogique, publication et médias lourds P1.',
    adminCardTitle: 'Console d’administration & Audit',
    adminCardDescription:
      'Gestion des 6 rôles officiels et consultation lecture seule du journal BR-16.',
    legalEthicsTitle: 'Cadre éthique & réglementaire',
    legalEthicsSubtitle:
      'Garanties réglementaires, déontologiques et supervision humaine intégrées à ISP-Learn.',
    legalDataProtectionTitle:
      'Protection des données (Loi n° 18-07 modifiée et complétée par la Loi n° 25-11)',
    legalDataProtectionBody:
      'Minimisation des données, interdiction stricte de saisie de données identifiantes de patients (D-18) et maîtrise locale via PWA.',
    legalNursingFrameworkTitle:
      'Cadre professionnel infirmier (Loi n° 18-11 & Décret exécutif n° 24-422)',
    legalNursingFrameworkBody:
      'Soutien à la formation continue et à l’actualisation des connaissances sans substitution au jugement clinique ni aux protocoles institutionnels.',
    legalHumanOversightTitle:
      'Supervision humaine (Human-in-the-loop — OMS 2021/2024)',
    legalHumanOversightBody:
      'Double validation scientifique et pédagogique obligatoire avant publication (BR-06 / BR-07), RAG ancré uniquement sur le corpus validé et traçabilité des sources.',
  },
  language: {
    label: 'Choisir la langue',
    fr: 'Français',
    frDesc: 'Affichage de gauche à droite (LTR)',
    ar: 'العربية',
    arDesc: 'Affichage de droite à gauche (RTL)',
  },
  theme: {
    label: 'Choisir le thème',
    light: 'Clair',
    dark: 'Sombre',
    system: 'Système',
  },
  aiAssistant: {
    title: 'Assistant IA',
    intro: 'Compagnon pédagogique et documentaire fondé uniquement sur les contenus validés (PUBLISHED) de la plateforme.',
    connectedDescription:
      'L’Assistant IA nécessite une connexion au service dédié. Conformément aux règles de gouvernance, l’IA ne valide ni ne publie jamais de contenu scientifique ou pédagogique seule.',
    safetyToggleShow: 'Détails D-02 / D-18',
    safetyToggleHide: 'Masquer les détails',
    starterPromptsLabel: 'Exemples rapides',
    quickPromptsServicePrefix: 'Questions rapides',
    starterPromptRagShort: 'Étapes friction hydro-alcoolique',
    starterPromptRag:
      'Quelles sont les étapes clés de la friction hydro-alcoolique selon les fiches publiées ?',
    starterPromptGeneralShort: 'Principe de l’outil SBAR',
    starterPromptGeneral:
      'Comment structurer une transmission infirmière avec l’outil SBAR en formation continue ?',
    starterPromptGuardrailShort: 'Périmètre non clinique (D-02)',
    starterPromptGuardrail:
      'Peux-tu poser un diagnostic ou prescrire un traitement pour un patient ?',
    voiceStartLabel: 'Démarrer la dictée vocale',
    voiceStartShort: 'Dicter',
    voiceStopLabel: 'Arrêter la dictée',
    voiceListeningHint:
      'Écoute en cours… Vérifiez le texte avant l’envoi (aucun audio enregistré).',
    voiceErrorPermission:
      'Accès au microphone refusé. Autorisez le micro dans votre navigateur pour utiliser la dictée.',
    voiceErrorNoSpeech: 'Aucune voix détectée. Parlez plus près du micro et réessayez.',
    voiceErrorNetwork: 'Erreur réseau lors de la reconnaissance vocale.',
    voiceErrorGeneric: 'Impossible de démarrer la dictée vocale sur cet appareil.',
    privacyReminderTitle: 'Protection stricte des données (D-18 / BR-15)',
    privacyReminderBody:
      'N’inscrivez jamais de données patient réelles : ni nom, ni NIN, ni numéro CNAS/CASNOS/NSS, ni téléphone, ni courriel, ni date de naissance associée à un lit ou service.',
    volatileHistoryNotice:
      'Confidentialité : l’historique des échanges reste strictement volatile en mémoire pour cette session et n’est jamais enregistré localement par défaut.',
    clearHistoryButton: 'Effacer l’échange',
    historyClearedStatus: 'Historique de session effacé de la mémoire.',
    copyAnswerButton: 'Copier',
    copiedAnswerButton: 'Copié',
    copyAnswerAriaLabel: 'Copier la réponse de l’assistant',
    copySuccessToast: 'Réponse copiée dans le presse-papiers.',
    copyErrorToast: 'Impossible de copier la réponse automatiquement.',
    backToLesson: 'Retour à la leçon',
    connectedBadge: 'Assistant documentaire RAG connecté',
    offlineBadge: 'Hors ligne — Assistant IA indisponible',
    offlineTitle: 'Assistant IA indisponible hors ligne',
    offlineDescription:
      'Une connexion réseau est requise pour interroger le corpus documentaire distant. Utilisez dès maintenant la recherche globale locale ou votre bibliothèque hors ligne.',
    fallbackSearchAction: 'Recherche locale (M15)',
    fallbackLibraryAction: 'Ouvrir la bibliothèque (M05)',
    contextResourceLabel: 'Contexte de lecture actif :',
    clearContextAction: 'Retirer le contexte',
    questionLabel: 'Votre question documentaire ou pédagogique (anonymisée)',
    questionPlaceholder:
      'Ex. Quelles sont les étapes clés de l’hygiène des mains dans le référentiel publié ?',
    submitButton: 'Interroger le corpus validé',
    submittingButton: 'Recherche documentaire…',
    offlineFormDisabledHint:
      'Formulaire désactivé hors ligne. Repli disponible ci-dessus vers la recherche locale et la bibliothèque.',
    emptyExchangeHint:
      'Posez une question pédagogique sur les ressources validées. Chaque réponse validée renvoie vers ses sources officielles.',
    exchangeListLabel: 'Échanges de la session en cours',
    yourQuestionLabel: 'Votre question',
    assistantResponseLabel: 'Réponse documentaire',
    redactedQuestionLabel:
      'Question bloquée et masquée (D-18 / BR-15) : aucune donnée potentiellement identifiante n’est conservée ni affichée.',
    answerNonClinicalNote:
      'Rappel D-02 : réponse strictement documentaire et pédagogique, sans avis clinique ni prescription.',
    citationsTitle: 'Sources validées (PUBLISHED) citées',
    openCitationAction: 'Ouvrir dans le lecteur',
    openWatchCitationAction: 'Voir dans la veille',
    citationVersionPrefix: 'v',
    statusAnsweredBadge: 'Réponse sourcée',
    statusGeneralPedagogicalBadge: 'Repère pédagogique général (hors corpus validé)',
    generalPedagogicalNoticeTitle:
      'Explication pédagogique générale (non issue d’une fiche validée ISP-Learn)',
    generalPedagogicalNoticeBody:
      'Ce sujet n’est pas encore couvert dans le corpus publié de la plateforme. Cette explication générale est fournie à titre éducatif uniquement (non clinique, D-02) : référez-vous toujours aux protocoles institutionnels de votre établissement.',
    statusRefusedClinicalBadge: 'Hors périmètre clinique (D-02)',
    refusedClinicalTitle: 'Demande clinique ou thérapeutique refusée (D-02)',
    refusedClinicalBody:
      'ISP-Learn est une plateforme de formation continue et ne fournit aucun diagnostic, aucune prescription ni calcul de posologie personnalisé. Référez-vous aux protocoles institutionnels de votre service et au médecin référent, ou consultez nos ressources pédagogiques locales.',
    statusRefusedPatientDataBadge: 'Bloqué — Données patient (D-18 / BR-15)',
    refusedPatientDataClientTitle: 'Envoi bloqué côté navigateur avant toute requête réseau',
    refusedPatientDataServerTitle: 'Requête rejetée par le filtre serveur (HTTP 422)',
    refusedPatientDataBody:
      'Un identifiant ou contexte patient potentiel a été détecté. La requête n’est pas conservée ni journalisée. Pour toute situation clinique réelle, référez-vous aux protocoles institutionnels et aux cliniciens qualifiés ; sinon, reformulez votre question de manière générale et anonyme.',
    refusedPatientDataRulesLabel: 'Motif technique détecté :',
    statusNoVerifiedSourceBadge: 'Aucune source publiée vérifiée',
    noVerifiedSourceTitle: 'Aucune source publiée vérifiée pour répondre',
    noVerifiedSourceBody:
      'Aucun segment du corpus PUBLISHED n’a atteint le niveau de preuve documentaire requis. L’Assistant IA n’extrapole pas sans source vérifiée.',
    statusRateLimitedBadge: 'Limite de requêtes atteinte',
    rateLimitedTitle: 'Quota temporaire atteint',
    rateLimitedBody:
      'Vous avez atteint la limite temporaire d’interrogations. Réessayez ultérieurement ou utilisez la recherche locale hors ligne.',
    authRequiredError:
      'Connexion requise ou session expirée (401/403) pour interroger le service distant.',
    genericError: 'Impossible d’obtenir une réponse de l’Assistant IA pour le moment.',
    patientDataRules: {
      ALGERIAN_NIN_18_DIGITS: 'Numéro d’identification nationale (NIN 18 chiffres)',
      SOCIAL_SECURITY_OR_LONG_ID: 'Numéro CNAS / CASNOS / NSS ou identifiant long',
      EXPLICIT_PATIENT_IDENTITY_MARKER_FR: 'Marqueur explicite d’identité ou de dossier patient',
      EXPLICIT_PATIENT_IDENTITY_MARKER_AR: 'عبارة صريحة تشير إلى هوية أو ملف مريض',
      PHONE_NUMBER: 'Numéro de téléphone',
      EMAIL_ADDRESS: 'Adresse courriel',
      PATIENT_BIRTHDATE_CONTEXT_COMBINATION:
        'Combinaison date de naissance complète et contexte patient / lit / service',
      PATIENT_DATA_DETECTED: 'Donnée potentiellement identifiante détectée',
      SERVER_PATIENT_DATA_DETECTED: 'Identifiant patient détecté par la barrière serveur (422)',
    },
  },
  assessments: {
    title: 'Évaluations formatives',
    intro: 'Entraînement local sur 4 formats interactifs, sans note certificative ni sanction.',
    nonCertifyingBanner:
      'Évaluation strictement formative : aucun diplôme, aucune certification clinique ni pénalité en cas d’erreur.',
    emptyTitle: 'Aucune évaluation locale disponible',
    emptyDescription:
      'Aucune évaluation formative n’est encore importée sur cet appareil. Importez un pack de formations depuis la Bibliothèque.',
    goToImport: 'Aller à l’import JSON',
    filterAll: 'Tous les formats',
    formats: {
      MCQ: 'QCM formatif',
      CASE_VIGNETTE: 'Vignette de cas fictif',
      FLASHCARD_SELF_CHECK: 'Auto-vérification par flashcards',
      CLINICAL_REASONING_SCENARIO: 'Scénario de raisonnement infirmier',
    },
    passingThresholdLabel: 'Repère indicatif',
    attemptsCountLabel: 'tentatives locales',
    lastScoreLabel: 'Dernier repère',
    startOrResume: 'Ouvrir l’évaluation',
    backToList: 'Toutes les évaluations',
    fictionalCaseNotice:
      'Cas clinique fictif et anonymisé à but exclusivement pédagogique.',
    multipleChoiceHint: 'Plusieurs choix possibles.',
    singleChoiceHint: 'Un seul choix attendu.',
    submitButton: 'Valider l’entraînement formatif',
    retryButton: 'Nouvelle tentative formative',
    selectAnswerPrompt: 'Veuillez sélectionner au moins une réponse avant de valider.',
    resultTitle: 'Bilan formatif local',
    scoreLabel: 'Score formatif',
    thresholdMet: 'Repère formatif atteint',
    thresholdNotMet: 'Révision conseillée (sans pénalité)',
    nonCertifyingResultNote:
      'Ce résultat reste purement indicatif et ne certifie pas la maîtrise clinique.',
    savedAttemptStatus: 'Tentative formative enregistrée localement.',
    rationaleLabel: 'Justification pédagogique',
    correctAnswerLabel: 'Réponse(s) attendue(s)',
    yourAnswerLabel: 'Votre choix',
    flashcardProgress: 'Carte',
    revealAnswer: 'Révéler la réponse',
    hideAnswer: 'Masquer la réponse',
    previousCard: 'Carte précédente',
    nextCard: 'Carte suivante',
    selfCheckPrompt: 'Auto-évaluation sur cette carte',
    scenarioProgress: 'Étape',
    previousStep: 'Étape précédente',
    nextStep: 'Étape suivante',
    historyTitle: 'Historique local des tentatives',
    emptyHistory: 'Aucune tentative enregistrée pour cette évaluation.',
    questionWord: 'question',
    questionsWord: 'questions',
    questionProgressLabel: 'Question',
    answeredProgressLabel: 'répondues',
    focusModeLabel: '1 question',
    listModeLabel: 'Toutes',
    viewModeGroupLabel: 'Mode d’affichage des questions',
    previousQuestion: 'Question précédente',
    nextQuestion: 'Question suivante',
    questionCorrect: 'Correcte',
    questionToReview: 'À revoir',
    flashcardFrontLabel: 'Question — Recto',
    flashcardBackLabel: 'Réponse — Verso',
    scoreSummaryLabel: 'Résultat de la session',
    expressBannerTitle: 'Révision express · 2 min (3 questions)',
    expressBannerDescription:
      'Session courte 100 % hors ligne avec justification pédagogique immédiate après chaque réponse.',
    expressBannerPinnedHint: 'Priorité donnée à votre service : {{service}}',
    expressStartButton: 'Lancer la révision express',
    expressBadge: 'Révision express · 2 min',
    expressCheckAnswerButton: 'Vérifier ma réponse',
    expressFinishButton: 'Voir le bilan',
    expressSummaryTitle: 'Série express terminée',
    expressSummaryScore: '{{correct}} / {{total}} réponses justes',
    expressNonCertifyingReminder:
      'Rappel formatif (BR-13) : cette révision express est strictement pédagogique et ne certifie pas la maîtrise clinique.',
    expressNewRoundButton: 'Nouvelle série (3 questions)',
    expressReturnButton: 'Retour',
    expressEmptyNotice:
      'Aucune question formative locale disponible pour la révision express.',
  },
  recommendations: {
    title: 'Recommandations explicables',
    subtitle: 'Calculées localement selon votre progression réelle et vos objectifs hebdomadaires.',
    whyLabel: 'Pourquoi cette recommandation ?',
    evidenceLabel: 'Donnée réelle associée',
    dismissButton: 'Ignorer',
    restoreButton: 'Rétablir',
    restoreAllButton: 'Tout rétablir',
    dismissedTitle: 'Recommandations ignorées (réversibles)',
    dismissedCount: 'ignorée(s)',
    allCompletedTitle: 'Toutes les ressources locales sont terminées',
    allCompletedDescription:
      'Aucune action en attente : vous pouvez réviser une évaluation formative ou importer de nouveaux contenus.',
    allDismissedTitle: 'Toutes les recommandations actuelles sont masquées',
    allDismissedDescription:
      'Vous pouvez rétablir à tout moment les suggestions ignorées ci-dessous.',
    openResourceAction: 'Ouvrir dans le lecteur',
    openAssessmentAction: 'Réviser l’évaluation',
    reasons: {
      WEEKLY_PLAN_LINKED: 'Plan hebdomadaire',
      CONTINUE_IN_PROGRESS_RESOURCE: 'Ressource commencée',
      ASSESSMENT_REINFORCEMENT: 'Révision formative',
      NEXT_REQUIRED_IN_ACTIVE_PATH: 'Parcours en cours',
      START_NEXT_PATH_REQUIRED: 'Nouveau parcours',
      STANDALONE_UNCOMPLETED_RESOURCE: 'À découvrir',
    },
  },
  search: {
    shortAction: 'Recherche',
    title: 'Recherche locale',
    intro: 'Recherche instantanée sur les parcours, ressources, évaluations et notes présents sur cet appareil.',
    privacyBanner:
      'Confidentialité BR-15 : recherche 100 % locale sans requête réseau. L’historique de recherche est désactivé par défaut en v1.',
    inputLabel: 'Rechercher dans les contenus locaux',
    inputPlaceholder: 'Mots-clés en français ou en arabe…',
    clearButton: 'Effacer',
    filters: {
      ALL: 'Tout',
      LEARNING_PATH: 'Parcours',
      RESOURCE: 'Ressources',
      ASSESSMENT: 'Évaluations',
      NOTE: 'Notes',
    },
    promptTitle: 'Saisissez un mot-clé pour rechercher',
    promptDescription:
      'La recherche explore les titres, résumés, sections de cours, questions d’évaluation et notes anonymisées stockées en local.',
    emptyCatalogTitle: 'Aucun contenu local à indexer',
    emptyCatalogDescription:
      'Importez d’abord un pack JSON dans la Bibliothèque pour rechercher des formations en local.',
    resultsCount: 'résultat(s) local(aux)',
    noResultsTitle: 'Aucun résultat local trouvé',
    noResultsDescription: 'Essayez un autre terme ou modifiez le filtre de catégorie.',
    openAction: 'Ouvrir',
    openAssessmentAction: 'Lancer l’évaluation',
    matchedInLabel: 'Correspondance',
  },
  pwa: {
    onlineBadge: 'En ligne',
    onlineHint: 'Connexion active : la plateforme reste également prête hors ligne.',
    offlineBadge: 'Hors ligne · Prêt',
    offlineShortBadge: 'Hors ligne',
    offlineHint: 'Mode hors-ligne actif : vos données locales restent accessibles sur cet appareil.',
    updateAvailableTitle: 'Nouvelle version disponible',
    updateAvailableDescription:
      'Une mise à jour locale d’ISP-Learn est prête. Rechargez quand vous le souhaitez pour l’appliquer.',
    updateAction: 'Mettre à jour maintenant',
    updatingAction: 'Mise à jour…',
    laterAction: 'Plus tard',
    checkUpdatesTitle: 'Vérifier les mises à jour',
    checkUpdatesDescription: 'Rechercher immédiatement une nouvelle version d’ISP-Learn.',
    checkingUpdatesAction: 'Vérification…',
    upToDateToast: 'Application à jour.',
    checkOfflineToast: 'Hors ligne : impossible de vérifier les mises à jour sans réseau.',
    checkErrorToast: 'Impossible de vérifier les mises à jour pour le moment.',
    offlineReadyTitle: 'Prêt pour le mode hors-ligne',
    offlineReadyDescription:
      'Les ressources de l’application sont enregistrées sur cet appareil pour un usage hors connexion.',
    dismissNotification: 'Fermer la notification',
    registrationErrorTitle: 'Service Worker indisponible',
    registrationErrorDescription:
      'L’enregistrement du mode hors-ligne a échoué. Vos données locales restent toutefois accessibles.',
    installTitle: 'Installer l’application',
    installAndroidDescription:
      'Ajoutez ISP-Learn sur votre écran d’accueil pour un accès rapide, même hors ligne.',
    installAction: 'Installer ISP-Learn',
    installSuccessToast: 'ISP-Learn a été installé sur votre appareil.',
    installIosDescription: 'Sur iPhone ou iPad (Safari), installez l’application en 2 étapes :',
    installIosStep1: 'Appuyez sur le bouton Partager en bas de Safari.',
    installIosStep2: 'Choisissez « Sur l’écran d’accueil », puis validez.',
  },
  guide: {
    modalTitle: 'Guide d’utilisation',
    modalSubtitle: 'Prise en main rapide d’ISP-Learn sur mobile et ordinateur.',
    closeButton: 'Fermer le guide',
    openGuideSidebarLabel: 'Guide d’utilisation',
    formationsTitle: '1. Formations, mode hors-ligne & installation PWA',
    formationsBody:
      'Parcourez les parcours et fiches validées dans Formations. Les contenus synchronisés restent lisibles hors connexion. Sur Android/Chrome, installez l’application depuis Plus ; sur iPhone/iPad (Safari), utilisez Partager → Sur l’écran d’accueil.',
    assessmentsTitle: '2. Auto-évaluations formatives (sans pénalité)',
    assessmentsBody:
      'Entraînez-vous avec les QCM, vignettes de cas fictifs, flashcards et scénarios cliniques. Chaque tentative est enregistrée localement sur votre appareil à titre purement formatif, sans note certificative.',
    watchTitle: '3. Veille scientifique validée',
    watchBody:
      'Retrouvez les synthèses de recommandations (OMS, revues et sociétés savantes) soumises à une double relecture humaine scientifique et pédagogique avant publication.',
    aiLegalTitle: '4. Assistant IA & cadre légal (Loi n° 18-07 / 25-11)',
    aiLegalBody:
      'L’Assistant IA répond uniquement à partir des fiches publiées et vérifiées, à but éducatif et non clinique. Ne saisissez jamais de données patient réelles (nom, NIN, CNAS, téléphone ou lit).',
  },
  auth: {
    sectionTitle: 'Compte connecté (optionnel)',
    sectionDescription:
      'La formation continue locale reste 100 % accessible sans compte. La connexion prépare les futurs usages connectés et rôles éditoriaux.',
    unconfiguredBadge: 'Mode local uniquement — serveur non configuré',
    unconfiguredDescription:
      'Aucune instance serveur n’est configurée sur cet appareil. Vos parcours, quiz, notes et sauvegardes JSON fonctionnent intégralement hors-ligne en local.',
    localWithoutAccountBadge: 'Mode local actif (sans compte)',
    loadingStatus: 'Vérification de la session…',
    connectedBadge: 'Compte connecté',
    offlineWarning:
      'Vous êtes hors ligne : la connexion au serveur est temporairement indisponible, mais vos données locales restent intactes.',
    emailLabel: 'Adresse e-mail professionnelle',
    emailPlaceholder: 'infirmier@exemple.dz',
    passwordLabel: 'Mot de passe',
    passwordPlaceholder: '••••••••',
    signInButton: 'Se connecter (optionnel)',
    signingInButton: 'Connexion…',
    signOutButton: 'Se déconnecter et revenir en mode local',
    signingOutButton: 'Déconnexion…',
    signedInAsLabel: 'Connecté en tant que',
    rolesLabel: 'Rôle(s) attribué(s)',
    syncNotice:
      'Vos données locales restent enregistrées sur cet appareil en priorité ; la synchronisation Outbox peut être déclenchée ci-dessous lorsque le réseau est disponible.',
    genericAuthError: 'La connexion optionnelle n’a pas pu aboutir.',
    roles: {
      APPRENANT: 'Apprenant',
      AUTEUR: 'Auteur',
      RELECTEUR_SCIENTIFIQUE: 'Relecteur scientifique',
      RELECTEUR_PEDAGOGIQUE: 'Relecteur pédagogique',
      RESPONSABLE_EDITORIAL: 'Responsable éditorial',
      ADMINISTRATEUR: 'Administrateur',
    },
  },
  sync: {
    sectionTitle: 'Synchronisation Outbox (Offline-First)',
    sectionDescription:
      'Vos lectures, quiz, favoris et notes sont toujours enregistrés localement en priorité sur cet appareil.',
    badges: {
      LOCAL_ONLY: 'Mode local uniquement',
      OFFLINE: 'Hors ligne — Enregistré sur cet appareil',
      SYNCING: 'Synchronisation en cours…',
      UP_TO_DATE: 'À jour',
      PENDING: 'En attente d’envoi',
      AUTH_REQUIRED: 'Reconnexion requise',
      ACTION_REQUIRED: 'Action requise',
      ERROR: 'Synchronisation différée',
    },
    localOnlyNotice:
      'Mode local uniquement : aucune synchronisation distante n’est active. Vos données et sauvegardes JSON restent entièrement disponibles hors-ligne.',
    offlineNotice:
      'Appareil hors ligne : vos modifications restent enregistrées en sécurité sur cet appareil et seront envoyées dès le retour du réseau.',
    authRequiredNotice:
      'Reconnexion requise (401) : votre session a expiré. Vos données locales restent enregistrées dans la file Outbox sans aucune perte.',
    pendingSummary: 'élément(s) en attente d’envoi',
    retryableSummary: 'élément(s) en attente de nouvelle tentative',
    deadLetterSummary: 'élément(s) en erreur bloquante',
    lastSyncedLabel: 'Dernière synchronisation :',
    neverSynced: 'Aucune synchronisation effectuée',
    conflictCopiesNotice:
      'Conflit détecté sur une note personnelle : une copie locale horodatée a été conservée sans écrasement.',
    syncNowButton: 'Synchroniser maintenant',
    syncingButton: 'Synchronisation…',
    deadLetterTitle: 'Éléments nécessitant votre attention',
    retryItemButton: 'Réessayer',
    discardItemButton: 'Supprimer de la file',
    genericSyncError: 'La synchronisation n’a pas pu aboutir.',
  },
  editorial: {
    title: 'Espace éditorial (M11–M13)',
    intro:
      'Workflow éditorial à 8 statuts, double validation humaine séparée (BR-06 / BR-07), médias lourds P1 et immuabilité des versions publiées (BR-09).',
    connectedBadge: 'Workflow éditorial connecté',
    unconfiguredTitle: 'Espace éditorial disponible en version connectée',
    unconfiguredDescription:
      'Aucun serveur éditorial distant n’est configuré sur cet appareil. Le catalogue local hors-ligne reste entièrement utilisable.',
    offlineTitle: 'Espace éditorial indisponible hors ligne',
    offlineDescription:
      'La création de brouillons, les validations humaines et les médias lourds P1 nécessitent une connexion réseau.',
    authRequiredTitle: 'Connexion requise pour accéder à l’espace éditorial',
    authRequiredDescription:
      'Connectez-vous avec un compte disposant d’un rôle éditorial dans Plus pour accéder à l’atelier M11–M13.',
    forbiddenTitle: 'Rôle éditorial requis',
    forbiddenDescription:
      'Votre compte actuel ne dispose pas des habilitations éditoriales (Auteur, Relecteur scientifique/pédagogique, Responsable éditorial ou Administrateur).',
    backToMoreAction: 'Retour à Plus',
    statusFilterLabel: 'Filtrer par statut éditorial',
    allStatuses: 'Tous les statuts',
    serviceFilterLabel: 'Filtrer par service hospitalier',
    allServices: 'Tous les services hospitaliers',
    refreshAction: 'Actualiser la file',
    newDraftAction: 'Nouveau brouillon',
    emptyResourcesTitle: 'Aucune ressource éditoriale enregistrée',
    emptyResourcesDescription:
      'Aucune ressource n’a encore été créée sur l’instance distante pour ce filtre.',
    statuses: {
      DRAFT: 'Brouillon',
      IN_REVIEW: 'En relecture',
      REVISION_REQUIRED: 'Révision requise',
      READY_FOR_PUBLICATION: 'Prêt pour publication',
      PUBLISHED: 'Publié',
      UPDATE_NEEDED: 'Mise à jour requise',
      SUSPENDED: 'Suspendu',
      ARCHIVED: 'Archivé',
    },
    tracks: {
      SCIENTIFIC: 'Piste scientifique (BR-06)',
      PEDAGOGICAL: 'Piste pédagogique (BR-07)',
    },
    outcomes: {
      APPROVED: 'Approuvée',
      REJECTED: 'Rejetée',
    },
    draftSectionTitle: 'Atelier de rédaction (M11)',
    editDraftTitle: 'Modifier le brouillon',
    createDraftTitle: 'Créer un brouillon éditorial',
    slugLabel: 'Slug canonique',
    slugPlaceholder: 'ex. friction-hydro-alcoolique',
    versionLabel: 'Version sémantique',
    kindLabel: 'Type de ressource',
    servicesLabel: 'Services hospitaliers',
    servicesEmptyHint: 'Aucun service hospitalier assigné.',
    servicesToggleLabel: 'Choisir les services hospitaliers',
    servicesSearchPlaceholder: 'Rechercher un service hospitalier…',
    servicesSelectedCount: 'sélectionné(s)',
    servicesNoMatch: 'Aucun service hospitalier trouvé.',
    removeServiceAction: 'Retirer',
    titleFrLabel: 'Titre (FR)',
    titleArLabel: 'Titre (AR, facultatif)',
    summaryFrLabel: 'Résumé pédagogique (FR)',
    summaryArLabel: 'Résumé pédagogique (AR, facultatif)',
    bodyFrLabel: 'Contenu Markdown (FR, facultatif)',
    bodyArLabel: 'Contenu Markdown (AR, facultatif)',
    nonClinicalConfirmLabel:
      'Je confirme le caractère strictement éducatif et non clinique de ce contenu (D-02).',
    zeroPatientConfirmLabel:
      'Je certifie l’absence totale de toute donnée patient réelle (D-18 / BR-15).',
    saveDraftButton: 'Enregistrer le brouillon',
    savingButton: 'Enregistrement…',
    submitReviewButton: 'Soumettre en relecture (IN_REVIEW)',
    draftSavedStatus: 'Brouillon enregistré sur le serveur.',
    submittedForReviewStatus: 'Ressource soumise à la double validation humaine.',
    patientDataBlockedTitle: 'Soumission bloquée par le garde-fou D-18 / BR-15',
    immutableNotice:
      'BR-09 : Cette version est immuable en place. Créez une nouvelle version brouillon pour toute modification.',
    createNewVersionButton: 'Créer une nouvelle version brouillon',
    newVersionCreatedStatus: 'Nouvelle version brouillon créée depuis la version publiée.',
    reviewsSectionTitle: 'Double validation humaine séparée (M12 — BR-06 / BR-07)',
    dualValidationReadyBadge: 'Double validation complète (2 relecteurs distincts)',
    dualValidationPendingBadge: 'Double validation incomplète',
    scientificStatusLabel: 'Validation scientifique',
    pedagogicalStatusLabel: 'Validation pédagogique',
    approvedBadge: 'Validée',
    pendingBadge: 'En attente',
    rejectedBadge: 'Rejetée',
    selfValidationWarning:
      'BR-06 / BR-07 : L’auteur d’une ressource ne peut jamais auto-valider son propre contenu.',
    reviewTrackLabel: 'Piste de validation',
    reviewOutcomeLabel: 'Décision humaine',
    reviewReasonLabel: 'Commentaire ou motif de révision',
    reviewReasonPlaceholder: 'Précisez les points vérifiés ou les corrections attendues (sans donnée patient)…',
    rejectionTargetLabel: 'Redirection en cas de rejet',
    submitDecisionButton: 'Enregistrer la décision de relecture',
    reviewRecordedStatus: 'Décision de relecture enregistrée et tracée (BR-16).',
    noReviewsYet: 'Aucune revue humaine enregistrée pour cette version.',
    governanceSectionTitle: 'Publication, suspension & cycle de vie (M13)',
    transitionReasonLabel: 'Motif de transition (obligatoire pour révision, mise à jour, suspension ou archivage)',
    transitionReasonPlaceholder: 'Indiquez un motif clair (sans donnée patient)…',
    noErrorVerifiedLabel:
      'Absence d’erreur vérifiée permettant le retour direct de SUSPENDED vers PUBLISHED.',
    markReadyButton: 'Marquer prêt pour publication',
    publishButton: 'Publier (PUBLISHED)',
    markUpdateNeededButton: 'Signaler mise à jour requise',
    suspendButton: 'Suspendre immédiatement (SUSPENDED)',
    archiveButton: 'Archiver définitivement (ARCHIVED)',
    republishFromSuspendedButton: 'Lever la suspension (PUBLISHED)',
    transitionAppliedStatus: 'Statut éditorial mis à jour et journalisé.',
    mediaSectionTitle: 'Médias lourds P1 (hors IndexedDB)',
    mediaSectionHint:
      'Stockés dans le bucket objet distant (editorial-media-p1) avec URL signées. PDF <= 10 Mo ; PNG/JPEG/WebP <= 5 Mo. Aucun binaire lourd stocké dans IndexedDB.',
    mediaFileLabel: 'Fichier PDF ou schéma HD',
    mediaTitleFrLabel: 'Titre du média (FR)',
    mediaTitleArLabel: 'Titre du média (AR, facultatif)',
    mediaAltFrLabel: 'Texte alternatif WCAG (FR, obligatoire pour image)',
    mediaAltArLabel: 'Texte alternatif WCAG (AR, facultatif)',
    mediaZeroPatientConfirmLabel:
      'Je certifie que cette pièce jointe ne contient aucune donnée patient réelle (D-18 / BR-15).',
    uploadMediaButton: 'Téléverser le média P1',
    uploadingMediaButton: 'Téléversement…',
    downloadMediaButton: 'Ouvrir via URL signée',
    deleteMediaButton: 'Retirer',
    mediaEmpty: 'Aucun média lourd P1 rattaché à cette version.',
    mediaUploadedStatus: 'Média P1 téléversé et journalisé (BR-16).',
    mediaDeletedStatus: 'Média P1 supprimé.',
    mediaSignedUrlReady: 'URL signée temporaire générée :',
    linkedAssessmentsSectionTitle: 'Évaluation QCM liée',
    linkedAssessmentsEmpty: 'Aucune évaluation QCM n’est liée à cette ressource.',
    linkedAssessmentFormativeHint:
      'Évaluation strictement formative et non certifiante (BR-13).',
    assessmentPassingScoreLabel: 'Seuil repère',
    assessmentQuestionsCountLabel: 'questions',
    assessmentPreviewFrLabel: 'Aperçu FR',
    assessmentPreviewArLabel: 'Aperçu AR',
    assessmentCorrectOptionBadge: 'Bonne réponse',
    assessmentRationaleLabel: 'Justification',
    assessmentSubmitReviewButton: 'Soumettre le QCM en relecture (IN_REVIEW)',
    assessmentPublishButton: 'Publier le QCM (PUBLISHED)',
    assessmentSuspendButton: 'Suspendre le QCM (SUSPENDED)',
    assessmentEditButton: 'Modifier les métadonnées du QCM',
    assessmentCancelEditButton: 'Annuler',
    assessmentSaveButton: 'Enregistrer le QCM',
    assessmentTitleFrLabel: 'Titre du QCM (FR)',
    assessmentTitleArLabel: 'Titre du QCM (AR, facultatif)',
    assessmentInstructionsFrLabel: 'Consignes (FR)',
    assessmentInstructionsArLabel: 'Consignes (AR, facultatif)',
    assessmentPassingScoreInputLabel: 'Seuil repère (%)',
    assessmentVersionLabel: 'Version du QCM',
    assessmentStatusUpdated: 'Statut de l’évaluation QCM mis à jour.',
    assessmentUpdatedStatus: 'Évaluation QCM enregistrée sur le serveur.',
    tabsLabel: 'Onglets de l’éditeur',
    tabDrafting: 'Rédaction (FR / AR)',
    tabAssessments: 'QCM liés',
    tabValidation: 'Validation',
    tabMediaGovernance: 'Médias & Gouvernance',
    searchFilterLabel: 'Rechercher une ressource',
    searchFilterPlaceholder: 'Filtrer par titre ou slug…',
    lifecycleStepperLabel: 'Cycle de vie éditorial',
    stepperDraft: 'Brouillon',
    stepperInReview: 'En revue',
    stepperReady: 'Prêt',
    stepperPublished: 'Publié',
    editorModeGroupLabel: 'Mode d’édition Markdown',
    editorModeEdit: 'Éditer',
    editorModePreview: 'Aperçu lecteur',
    previewLangFr: 'Aperçu FR',
    previewLangAr: 'Aperçu AR',
    previewEmptyHint: 'Aucun contenu Markdown saisi pour cette langue.',
    saveFirstHint:
      'Enregistrez d’abord le brouillon pour accéder aux QCM, validations et médias.',
    resourcesCountLabel: 'ressource(s)',
    genericError: 'Une erreur est survenue dans l’espace éditorial.',
  },
  admin: {
    title: 'Console d’administration & Audit',
    intro:
      'Gestion des attributions des 6 rôles officiels (Administrateur uniquement) et consultation en lecture seule du journal d’audit immuable (BR-16).',
    connectedBadge: 'Gouvernance connectée',
    unconfiguredTitle: 'Console d’administration disponible en version connectée',
    unconfiguredDescription:
      'Aucun serveur Supabase n’est configuré sur cet appareil. Aucune simulation de sécurité serveur n’est affichée en local (D-23).',
    offlineTitle: 'Console d’administration indisponible hors ligne',
    offlineDescription:
      'La gestion des rôles RBAC et la lecture du journal d’audit serveur nécessitent une connexion réseau.',
    authRequiredTitle: 'Connexion requise',
    authRequiredDescription:
      'Connectez-vous avec un compte Administrateur ou Responsable éditorial depuis Plus.',
    forbiddenTitle: 'Accès gouvernance refusé',
    forbiddenDescription:
      'Cette console est strictement réservée aux rôles ADMINISTRATEUR et RESPONSABLE_EDITORIAL.',
    rolesSectionTitle: 'Affectation des 6 rôles officiels (ADMINISTRATEUR)',
    rolesAdminOnlyTitle: 'Gestion des rôles réservée à l’Administrateur',
    rolesAdminOnlyDescription:
      'Votre rôle Responsable éditorial vous autorise à consulter le journal d’audit en lecture seule, mais seule l’administration peut attribuer ou révoquer des rôles.',
    emptyUsersTitle: 'Aucun utilisateur géré retourné',
    targetUserLabel: 'Utilisateur cible',
    roleToAssignLabel: 'Rôle à attribuer',
    assignReasonLabel: 'Motif administratif (BR-16)',
    assignReasonPlaceholder: 'Ex. Habilitation comité scientifique validée…',
    assignRoleButton: 'Attribuer le rôle',
    revokeRoleButton: 'Révoquer',
    roleAssignedStatus: 'Rôle attribué et tracé dans le journal BR-16.',
    roleRevokedStatus: 'Rôle révoqué et tracé dans le journal BR-16.',
    auditSectionTitle: 'Journal d’audit immuable (BR-16)',
    auditReadOnlyBadge: 'Lecture seule · Append-only',
    auditActionFilterLabel: 'Filtrer par action',
    allActionsOption: 'Toutes les actions',
    refreshAuditButton: 'Actualiser le journal',
    emptyAuditTitle: 'Aucune entrée d’audit trouvée',
    emptyAuditDescription: 'Aucune entrée ne correspond au filtre sélectionné.',
    auditColumns: {
      occurredAt: 'Horodatage',
      action: 'Action',
      actor: 'Acteur',
      target: 'Cible',
      reason: 'Motif',
    },
    auditActions: {
      AUTH_SIGN_IN: 'Connexion',
      AUTH_SIGN_OUT: 'Déconnexion',
      PROFILE_UPDATED: 'Profil mis à jour',
      ROLE_ASSIGNED: 'Rôle attribué',
      ROLE_REVOKED: 'Rôle révoqué',
      EDITORIAL_TRANSITION: 'Transition éditoriale',
      VALIDATION_REVIEW_RECORDED: 'Revue enregistrée',
      CONTENT_PUBLISHED: 'Contenu publié',
      CONTENT_SUSPENDED: 'Contenu suspendu',
      ADMIN_ACCESS: 'Accès admin',
      MEDIA_ASSET_ATTACHED: 'Média P1 ajouté',
      MEDIA_ASSET_REMOVED: 'Média P1 retiré',
    },
    genericError: 'Impossible d’exécuter l’opération d’administration.',
  },
  toast: {
    dismiss: 'Fermer la notification',
    syncCompleted: 'Synchronisation terminée.',
    resourcePublished: 'Ressource publiée dans le catalogue.',
    assessmentPublished: 'QCM publié dans le catalogue.',
    favoriteAdded: 'Ajouté aux favoris.',
    favoriteRemoved: 'Retiré des favoris.',
    noteDeleted: 'Note supprimée.',
    servicePinned: 'Service épinglé : {{service}}',
    serviceUnpinned: 'Service désépinglé : {{service}}',
  },
} as const;

export type TranslationDictionary = {
  app: {
    name: string;
    subtitle: string;
    milestoneBadge: string;
  };
  a11y: {
    skipToContent: string;
    navSidebar: string;
    navBottom: string;
    collapseSidebar: string;
    expandSidebar: string;
    backToMore: string;
    openSearch: string;
    backToPrevious: string;
    toggleLanguageToAr: string;
    toggleLanguageToFr: string;
    switchToLightTheme: string;
    switchToDarkTheme: string;
  };
  nav: {
    home: string;
    catalog: string;
    library: string;
    aiAssistant: string;
    aiAssistantShort: string;
    scientificWatch: string;
    scientificWatchShort: string;
    more: string;
  };
  status: {
    connectedOnlyBadge: string;
    connectedOnlyTitle: string;
    phase2ReadyBadge: string;
    localActiveBadge: string;
    loading: string;
    updateNeededBadge: string;
  };
  errors: {
    genericRead: string;
    genericWrite: string;
    detailsTitle: string;
  };
  nonClinical: {
    title: string;
    body: string;
    compactBody: string;
  };
  progressStatus: {
    NOT_STARTED: string;
    IN_PROGRESS: string;
    COMPLETED: string;
  };
  resourceKind: {
    LESSON: string;
    PROCEDURE: string;
    CASE_STUDY: string;
    SHEET: string;
    QUIZ: string;
    FLASHCARDS: string;
  };
  home: {
    title: string;
    intro: string;
    emptyTitle: string;
    emptyDescription: string;
    syncingCatalogStatus: string;
    importAction: string;
    planAction: string;
    metricsTitle: string;
    pathsMetricLabel: string;
    resourcesMetricLabel: string;
    weeklyMetricLabel: string;
    favoritesMetricLabel: string;
    activePathsTitle: string;
    openPathResource: string;
    weeklyOverviewTitle: string;
    weeklyMinutes: string;
    weeklyNoPenalty: string;
    quickLinksTitle: string;
    openCatalog: string;
    openLibrary: string;
    openProgress: string;
    openWeeklyPlan: string;
    openSettings: string;
    openAssessments: string;
    openSearch: string;
    openAiAssistant: string;
    openGuide: string;
    resumeSectionTitle: string;
    resumeAction: string;
    resumeReadingMarker: string;
    quickStartBadge: string;
    quickStartTitle: string;
    quickStartDescription: string;
    quickStartAction: string;
    servicesStripTitle: string;
    servicesStripSubtitle: string;
    pinnedServiceBadge: string;
    pinServiceAction: string;
    unpinServiceAction: string;
    onboardingTitle: string;
    onboardingOfflineSummary: string;
    onboardingGuideLink: string;
    onboardingSelectServicePrompt: string;
    onboardingSkipAction: string;
    onboardingServiceConfiguredToast: string;
    expressReviewTitle: string;
    expressReviewSubtitleService: string;
    expressReviewSubtitleDefault: string;
    expressReviewStartAction: string;
  };
  catalog: {
    title: string;
    intro: string;
    emptyTitle: string;
    emptyDescription: string;
    goToImport: string;
    filterLabel: string;
    filterPlaceholder: string;
    allDomains: string;
    serviceFilterLabel: string;
    clearServiceFilter: string;
    servicesCountSuffix: string;
    noSearchHistoryNotice: string;
    noFilterResults: string;
    pathsSectionTitle: string;
    standaloneSectionTitle: string;
    objectivesTitle: string;
    requiredLabel: string;
    optionalLabel: string;
    requiredProgress: string;
    optionalProgress: string;
    estimatedDuration: string;
    openInReader: string;
    openGlobalSearch: string;
    allServicesShort: string;
    allServicesModalTrigger: string;
    allServicesModalTitle: string;
    allServicesModalSearchPlaceholder: string;
    closeModal: string;
    startPathAction: string;
    continuePathAction: string;
    reviewPathAction: string;
    showLessonsAction: string;
    hideLessonsAction: string;
  };
  reader: {
    exitReader: string;
    exitReaderShort: string;
    notFoundTitle: string;
    notFoundDescription: string;
    backToCatalog: string;
    versionLabel: string;
    humanValidatedBadge: string;
    progressSectionTitle: string;
    progressSeparateHint: string;
    markStarted: string;
    markCompleted: string;
    resetProgress: string;
    addFavorite: string;
    removeFavorite: string;
    readingPositionTitle: string;
    readingPositionEmpty: string;
    readingPositionCurrent: string;
    savePositionHere: string;
    saveSectionMarker: string;
    positionSavedStatus: string;
    objectivesTitle: string;
    contentSectionTitle: string;
    contentMissingNotice: string;
    keyTakeawaysTitle: string;
    referencesTitle: string;
    notesTitle: string;
    notesPrivacyWarning: string;
    noteLabel: string;
    notePlaceholder: string;
    saveNote: string;
    deleteNote: string;
    emptyNotes: string;
    noteSavedStatus: string;
    tocLabel: string;
    tocShortLabel: string;
    notesDrawerTrigger: string;
    closeDrawer: string;
    fontSizeGroupLabel: string;
    fontSizeSmallLabel: string;
    fontSizeMediumLabel: string;
    fontSizeLargeLabel: string;
    readingProgressBarLabel: string;
    sectionBookmarked: string;
    editNote: string;
    saveNoteChanges: string;
    cancelEdit: string;
    noteUpdatedStatus: string;
    markInProgress: string;
    launchQuizAction: string;
    aiAssistantShortAction: string;
    tableScrollHint: string;
    calloutTakeawayLabel: string;
    calloutWarningLabel: string;
    calloutInfoLabel: string;
    linkedAssessmentsTitle: string;
    openAssessment: string;
    externalReferenceLabel: string;
    askAiAboutResource: string;
    askAiContextAction: string;
    aiShortLabel: string;
    scheduleThisWeekAction: string;
    scheduledThisWeekAction: string;
    scheduledThisWeekToast: string;
    expressSummaryTitle: string;
    expressSummaryCountOne: string;
    expressSummaryCountMany: string;
    expressSummaryVigilanceLabel: string;
    expressSummaryTakeawayLabel: string;
    testKnowledgeCta: string;
    expressFallbackCta: string;
    expressFallbackMeta: string;
    shortAssessmentFormat: {
      MCQ: string;
      CASE_VIGNETTE: string;
      FLASHCARD_SELF_CHECK: string;
      CLINICAL_REASONING_SCENARIO: string;
    };
  };
  library: {
    title: string;
    intro: string;
    tabsLabel: string;
    tabFavorites: string;
    tabNotes: string;
    tabBackup: string;
    searchFavoritesLabel: string;
    searchFavoritesPlaceholder: string;
    searchNotesLabel: string;
    searchNotesPlaceholder: string;
    clearFilter: string;
    noFilterResults: string;
    editNote: string;
    saveEdit: string;
    cancelEdit: string;
    noteUpdatedStatus: string;
    confirmDeletePrompt: string;
    confirmDeleteAction: string;
    cancelDeleteAction: string;
    advancedJsonToggle: string;
    importModeReplaceHint: string;
    importModeMergeHint: string;
    favoritesTitle: string;
    emptyFavoritesTitle: string;
    emptyFavoritesDescription: string;
    browseCatalog: string;
    openResource: string;
    removeFavorite: string;
    notesTitle: string;
    emptyNotesTitle: string;
    emptyNotesDescription: string;
    deleteNote: string;
    unknownResource: string;
    backupTitle: string;
    backupDescription: string;
    countsSummary: string;
    pathsCount: string;
    resourcesCount: string;
    assessmentsCount: string;
    attemptsCount: string;
    eventsCount: string;
    favoritesCount: string;
    notesCount: string;
    plansCount: string;
    exportButton: string;
    exportSuccess: string;
    importModeLabel: string;
    importModeReplace: string;
    importModeMerge: string;
    importFileLabel: string;
    importPasteLabel: string;
    importPastePlaceholder: string;
    importPasteButton: string;
    importSuccess: string;
    importRecordsCount: string;
    importEmptyInput: string;
  };
  progress: {
    title: string;
    intro: string;
    nonCertifyingNotice: string;
    emptyTitle: string;
    emptyDescription: string;
    summaryPaths: string;
    summaryResources: string;
    summaryEvents: string;
    printExportButton: string;
    printReportTitle: string;
    printExportDateLabel: string;
    printAssessmentsSummary: string;
    printWeeklySummary: string;
    printAttemptsSuffix: string;
    printDisclaimer: string;
    pathsSectionTitle: string;
    resourcesSectionTitle: string;
    readingPositionsTitle: string;
    readingPositionsHint: string;
    emptyReadingPositions: string;
    recentEventsTitle: string;
    emptyEvents: string;
    eventTypes: {
      RESOURCE_STARTED: string;
      RESOURCE_COMPLETED: string;
      RESOURCE_RESET: string;
      ASSESSMENT_SUBMITTED: string;
    };
  };
  weeklyPlan: {
    title: string;
    intro: string;
    flexibleRuleNotice: string;
    previousWeek: string;
    nextWeek: string;
    currentWeek: string;
    weekLabel: string;
    summaryPlanned: string;
    summaryDone: string;
    summarySkipped: string;
    summaryMinutes: string;
    summaryPenalty: string;
    addTitle: string;
    labelField: string;
    labelPlaceholder: string;
    minutesField: string;
    resourceField: string;
    noResourceOption: string;
    addButton: string;
    emptyTitle: string;
    emptyDescription: string;
    statusPlanned: string;
    statusDone: string;
    statusSkipped: string;
    deleteItem: string;
    openLinkedResource: string;
  };
  scientificWatch: {
    title: string;
    intro: string;
    connectedDescription: string;
    emptyLocalTitle: string;
    emptyLocalDescription: string;
    emptyOfflineBadge: string;
    emptyOfflineTitle: string;
    emptyOfflineDescription: string;
    connectedReadyBadge: string;
    emptyRemoteTitle: string;
    emptyRemoteDescription: string;
    offlineCacheBadge: string;
    offlineCacheNotice: string;
    lastUpdatedLabel: string;
    neverSynced: string;
    refreshButton: string;
    refreshingButton: string;
    refreshSuccess: string;
    refreshUpToDate: string;
    refreshOfflineNotice: string;
    genericLoadError: string;
    genericRefreshError: string;
    searchLabel: string;
    searchPlaceholder: string;
    noSearchHistoryNotice: string;
    domainFilterLabel: string;
    allDomains: string;
    sourceFilterLabel: string;
    allSources: string;
    resultsCount: string;
    noFilterResults: string;
    listSectionTitle: string;
    sourceLabel: string;
    publishedOnLabel: string;
    openSourceLink: string;
    externalLinkNotice: string;
    externalLinkOfflineHint: string;
  };
  more: {
    title: string;
    intro: string;
    languageSection: string;
    themeSection: string;
    localTrackingSection: string;
    libraryCardTitle: string;
    libraryCardDescription: string;
    quickUtilitiesSection: string;
    guideCardTitle: string;
    guideCardDescription: string;
    shareCardTitle: string;
    shareCardDescription: string;
    sharePlatformText: string;
    shareLinkCopiedToast: string;
    shareErrorToast: string;
    progressCardTitle: string;
    progressCardDescription: string;
    weeklyPlanCardTitle: string;
    weeklyPlanCardDescription: string;
    assessmentsCardTitle: string;
    assessmentsCardDescription: string;
    searchCardTitle: string;
    searchCardDescription: string;
    toolsSection: string;
    aiCardTitle: string;
    aiCardDescription: string;
    governanceSection: string;
    editorialCardTitle: string;
    editorialCardDescription: string;
    adminCardTitle: string;
    adminCardDescription: string;
    legalEthicsTitle: string;
    legalEthicsSubtitle: string;
    legalDataProtectionTitle: string;
    legalDataProtectionBody: string;
    legalNursingFrameworkTitle: string;
    legalNursingFrameworkBody: string;
    legalHumanOversightTitle: string;
    legalHumanOversightBody: string;
  };
  language: {
    label: string;
    fr: string;
    frDesc: string;
    ar: string;
    arDesc: string;
  };
  theme: {
    label: string;
    light: string;
    dark: string;
    system: string;
  };
  aiAssistant: {
    title: string;
    intro: string;
    connectedDescription: string;
    safetyToggleShow: string;
    safetyToggleHide: string;
    starterPromptsLabel: string;
    quickPromptsServicePrefix: string;
    starterPromptRagShort: string;
    starterPromptRag: string;
    starterPromptGeneralShort: string;
    starterPromptGeneral: string;
    starterPromptGuardrailShort: string;
    starterPromptGuardrail: string;
    voiceStartLabel: string;
    voiceStartShort: string;
    voiceStopLabel: string;
    voiceListeningHint: string;
    voiceErrorPermission: string;
    voiceErrorNoSpeech: string;
    voiceErrorNetwork: string;
    voiceErrorGeneric: string;
    privacyReminderTitle: string;
    privacyReminderBody: string;
    volatileHistoryNotice: string;
    clearHistoryButton: string;
    historyClearedStatus: string;
    copyAnswerButton: string;
    copiedAnswerButton: string;
    copyAnswerAriaLabel: string;
    copySuccessToast: string;
    copyErrorToast: string;
    backToLesson: string;
    connectedBadge: string;
    offlineBadge: string;
    offlineTitle: string;
    offlineDescription: string;
    fallbackSearchAction: string;
    fallbackLibraryAction: string;
    contextResourceLabel: string;
    clearContextAction: string;
    questionLabel: string;
    questionPlaceholder: string;
    submitButton: string;
    submittingButton: string;
    offlineFormDisabledHint: string;
    emptyExchangeHint: string;
    exchangeListLabel: string;
    yourQuestionLabel: string;
    assistantResponseLabel: string;
    redactedQuestionLabel: string;
    answerNonClinicalNote: string;
    citationsTitle: string;
    openCitationAction: string;
    openWatchCitationAction: string;
    citationVersionPrefix: string;
    statusAnsweredBadge: string;
    statusGeneralPedagogicalBadge: string;
    generalPedagogicalNoticeTitle: string;
    generalPedagogicalNoticeBody: string;
    statusRefusedClinicalBadge: string;
    refusedClinicalTitle: string;
    refusedClinicalBody: string;
    statusRefusedPatientDataBadge: string;
    refusedPatientDataClientTitle: string;
    refusedPatientDataServerTitle: string;
    refusedPatientDataBody: string;
    refusedPatientDataRulesLabel: string;
    statusNoVerifiedSourceBadge: string;
    noVerifiedSourceTitle: string;
    noVerifiedSourceBody: string;
    statusRateLimitedBadge: string;
    rateLimitedTitle: string;
    rateLimitedBody: string;
    authRequiredError: string;
    genericError: string;
    patientDataRules: {
      ALGERIAN_NIN_18_DIGITS: string;
      SOCIAL_SECURITY_OR_LONG_ID: string;
      EXPLICIT_PATIENT_IDENTITY_MARKER_FR: string;
      EXPLICIT_PATIENT_IDENTITY_MARKER_AR: string;
      PHONE_NUMBER: string;
      EMAIL_ADDRESS: string;
      PATIENT_BIRTHDATE_CONTEXT_COMBINATION: string;
      PATIENT_DATA_DETECTED: string;
      SERVER_PATIENT_DATA_DETECTED: string;
    };
  };
  assessments: {
    title: string;
    intro: string;
    nonCertifyingBanner: string;
    emptyTitle: string;
    emptyDescription: string;
    goToImport: string;
    filterAll: string;
    formats: {
      MCQ: string;
      CASE_VIGNETTE: string;
      FLASHCARD_SELF_CHECK: string;
      CLINICAL_REASONING_SCENARIO: string;
    };
    passingThresholdLabel: string;
    attemptsCountLabel: string;
    lastScoreLabel: string;
    startOrResume: string;
    backToList: string;
    fictionalCaseNotice: string;
    multipleChoiceHint: string;
    singleChoiceHint: string;
    submitButton: string;
    retryButton: string;
    selectAnswerPrompt: string;
    resultTitle: string;
    scoreLabel: string;
    thresholdMet: string;
    thresholdNotMet: string;
    nonCertifyingResultNote: string;
    savedAttemptStatus: string;
    rationaleLabel: string;
    correctAnswerLabel: string;
    yourAnswerLabel: string;
    flashcardProgress: string;
    revealAnswer: string;
    hideAnswer: string;
    previousCard: string;
    nextCard: string;
    selfCheckPrompt: string;
    scenarioProgress: string;
    previousStep: string;
    nextStep: string;
    historyTitle: string;
    emptyHistory: string;
    questionWord: string;
    questionsWord: string;
    questionProgressLabel: string;
    answeredProgressLabel: string;
    focusModeLabel: string;
    listModeLabel: string;
    viewModeGroupLabel: string;
    previousQuestion: string;
    nextQuestion: string;
    questionCorrect: string;
    questionToReview: string;
    flashcardFrontLabel: string;
    flashcardBackLabel: string;
    scoreSummaryLabel: string;
    expressBannerTitle: string;
    expressBannerDescription: string;
    expressBannerPinnedHint: string;
    expressStartButton: string;
    expressBadge: string;
    expressCheckAnswerButton: string;
    expressFinishButton: string;
    expressSummaryTitle: string;
    expressSummaryScore: string;
    expressNonCertifyingReminder: string;
    expressNewRoundButton: string;
    expressReturnButton: string;
    expressEmptyNotice: string;
  };
  recommendations: {
    title: string;
    subtitle: string;
    whyLabel: string;
    evidenceLabel: string;
    dismissButton: string;
    restoreButton: string;
    restoreAllButton: string;
    dismissedTitle: string;
    dismissedCount: string;
    allCompletedTitle: string;
    allCompletedDescription: string;
    allDismissedTitle: string;
    allDismissedDescription: string;
    openResourceAction: string;
    openAssessmentAction: string;
    reasons: {
      WEEKLY_PLAN_LINKED: string;
      CONTINUE_IN_PROGRESS_RESOURCE: string;
      ASSESSMENT_REINFORCEMENT: string;
      NEXT_REQUIRED_IN_ACTIVE_PATH: string;
      START_NEXT_PATH_REQUIRED: string;
      STANDALONE_UNCOMPLETED_RESOURCE: string;
    };
  };
  search: {
    shortAction: string;
    title: string;
    intro: string;
    privacyBanner: string;
    inputLabel: string;
    inputPlaceholder: string;
    clearButton: string;
    filters: {
      ALL: string;
      LEARNING_PATH: string;
      RESOURCE: string;
      ASSESSMENT: string;
      NOTE: string;
    };
    promptTitle: string;
    promptDescription: string;
    emptyCatalogTitle: string;
    emptyCatalogDescription: string;
    resultsCount: string;
    noResultsTitle: string;
    noResultsDescription: string;
    openAction: string;
    openAssessmentAction: string;
    matchedInLabel: string;
  };
  pwa: {
    onlineBadge: string;
    onlineHint: string;
    offlineBadge: string;
    offlineShortBadge: string;
    offlineHint: string;
    updateAvailableTitle: string;
    updateAvailableDescription: string;
    updateAction: string;
    updatingAction: string;
    laterAction: string;
    checkUpdatesTitle: string;
    checkUpdatesDescription: string;
    checkingUpdatesAction: string;
    upToDateToast: string;
    checkOfflineToast: string;
    checkErrorToast: string;
    offlineReadyTitle: string;
    offlineReadyDescription: string;
    dismissNotification: string;
    registrationErrorTitle: string;
    registrationErrorDescription: string;
    installTitle: string;
    installAndroidDescription: string;
    installAction: string;
    installSuccessToast: string;
    installIosDescription: string;
    installIosStep1: string;
    installIosStep2: string;
  };
  guide: {
    modalTitle: string;
    modalSubtitle: string;
    closeButton: string;
    openGuideSidebarLabel: string;
    formationsTitle: string;
    formationsBody: string;
    assessmentsTitle: string;
    assessmentsBody: string;
    watchTitle: string;
    watchBody: string;
    aiLegalTitle: string;
    aiLegalBody: string;
  };
  auth: {
    sectionTitle: string;
    sectionDescription: string;
    unconfiguredBadge: string;
    unconfiguredDescription: string;
    localWithoutAccountBadge: string;
    loadingStatus: string;
    connectedBadge: string;
    offlineWarning: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInButton: string;
    signingInButton: string;
    signOutButton: string;
    signingOutButton: string;
    signedInAsLabel: string;
    rolesLabel: string;
    syncNotice: string;
    genericAuthError: string;
    roles: {
      APPRENANT: string;
      AUTEUR: string;
      RELECTEUR_SCIENTIFIQUE: string;
      RELECTEUR_PEDAGOGIQUE: string;
      RESPONSABLE_EDITORIAL: string;
      ADMINISTRATEUR: string;
    };
  };
  sync: {
    sectionTitle: string;
    sectionDescription: string;
    badges: {
      LOCAL_ONLY: string;
      OFFLINE: string;
      SYNCING: string;
      UP_TO_DATE: string;
      PENDING: string;
      AUTH_REQUIRED: string;
      ACTION_REQUIRED: string;
      ERROR: string;
    };
    localOnlyNotice: string;
    offlineNotice: string;
    authRequiredNotice: string;
    pendingSummary: string;
    retryableSummary: string;
    deadLetterSummary: string;
    lastSyncedLabel: string;
    neverSynced: string;
    conflictCopiesNotice: string;
    syncNowButton: string;
    syncingButton: string;
    deadLetterTitle: string;
    retryItemButton: string;
    discardItemButton: string;
    genericSyncError: string;
  };
  editorial: {
    title: string;
    intro: string;
    connectedBadge: string;
    unconfiguredTitle: string;
    unconfiguredDescription: string;
    offlineTitle: string;
    offlineDescription: string;
    authRequiredTitle: string;
    authRequiredDescription: string;
    forbiddenTitle: string;
    forbiddenDescription: string;
    backToMoreAction: string;
    statusFilterLabel: string;
    allStatuses: string;
    serviceFilterLabel: string;
    allServices: string;
    refreshAction: string;
    newDraftAction: string;
    emptyResourcesTitle: string;
    emptyResourcesDescription: string;
    statuses: {
      DRAFT: string;
      IN_REVIEW: string;
      REVISION_REQUIRED: string;
      READY_FOR_PUBLICATION: string;
      PUBLISHED: string;
      UPDATE_NEEDED: string;
      SUSPENDED: string;
      ARCHIVED: string;
    };
    tracks: {
      SCIENTIFIC: string;
      PEDAGOGICAL: string;
    };
    outcomes: {
      APPROVED: string;
      REJECTED: string;
    };
    draftSectionTitle: string;
    editDraftTitle: string;
    createDraftTitle: string;
    slugLabel: string;
    slugPlaceholder: string;
    versionLabel: string;
    kindLabel: string;
    servicesLabel: string;
    servicesEmptyHint: string;
    servicesToggleLabel: string;
    servicesSearchPlaceholder: string;
    servicesSelectedCount: string;
    servicesNoMatch: string;
    removeServiceAction: string;
    titleFrLabel: string;
    titleArLabel: string;
    summaryFrLabel: string;
    summaryArLabel: string;
    bodyFrLabel: string;
    bodyArLabel: string;
    nonClinicalConfirmLabel: string;
    zeroPatientConfirmLabel: string;
    saveDraftButton: string;
    savingButton: string;
    submitReviewButton: string;
    draftSavedStatus: string;
    submittedForReviewStatus: string;
    patientDataBlockedTitle: string;
    immutableNotice: string;
    createNewVersionButton: string;
    newVersionCreatedStatus: string;
    reviewsSectionTitle: string;
    dualValidationReadyBadge: string;
    dualValidationPendingBadge: string;
    scientificStatusLabel: string;
    pedagogicalStatusLabel: string;
    approvedBadge: string;
    pendingBadge: string;
    rejectedBadge: string;
    selfValidationWarning: string;
    reviewTrackLabel: string;
    reviewOutcomeLabel: string;
    reviewReasonLabel: string;
    reviewReasonPlaceholder: string;
    rejectionTargetLabel: string;
    submitDecisionButton: string;
    reviewRecordedStatus: string;
    noReviewsYet: string;
    governanceSectionTitle: string;
    transitionReasonLabel: string;
    transitionReasonPlaceholder: string;
    noErrorVerifiedLabel: string;
    markReadyButton: string;
    publishButton: string;
    markUpdateNeededButton: string;
    suspendButton: string;
    archiveButton: string;
    republishFromSuspendedButton: string;
    transitionAppliedStatus: string;
    mediaSectionTitle: string;
    mediaSectionHint: string;
    mediaFileLabel: string;
    mediaTitleFrLabel: string;
    mediaTitleArLabel: string;
    mediaAltFrLabel: string;
    mediaAltArLabel: string;
    mediaZeroPatientConfirmLabel: string;
    uploadMediaButton: string;
    uploadingMediaButton: string;
    downloadMediaButton: string;
    deleteMediaButton: string;
    mediaEmpty: string;
    mediaUploadedStatus: string;
    mediaDeletedStatus: string;
    mediaSignedUrlReady: string;
    linkedAssessmentsSectionTitle: string;
    linkedAssessmentsEmpty: string;
    linkedAssessmentFormativeHint: string;
    assessmentPassingScoreLabel: string;
    assessmentQuestionsCountLabel: string;
    assessmentPreviewFrLabel: string;
    assessmentPreviewArLabel: string;
    assessmentCorrectOptionBadge: string;
    assessmentRationaleLabel: string;
    assessmentSubmitReviewButton: string;
    assessmentPublishButton: string;
    assessmentSuspendButton: string;
    assessmentEditButton: string;
    assessmentCancelEditButton: string;
    assessmentSaveButton: string;
    assessmentTitleFrLabel: string;
    assessmentTitleArLabel: string;
    assessmentInstructionsFrLabel: string;
    assessmentInstructionsArLabel: string;
    assessmentPassingScoreInputLabel: string;
    assessmentVersionLabel: string;
    assessmentStatusUpdated: string;
    assessmentUpdatedStatus: string;
    tabsLabel: string;
    tabDrafting: string;
    tabAssessments: string;
    tabValidation: string;
    tabMediaGovernance: string;
    searchFilterLabel: string;
    searchFilterPlaceholder: string;
    lifecycleStepperLabel: string;
    stepperDraft: string;
    stepperInReview: string;
    stepperReady: string;
    stepperPublished: string;
    editorModeGroupLabel: string;
    editorModeEdit: string;
    editorModePreview: string;
    previewLangFr: string;
    previewLangAr: string;
    previewEmptyHint: string;
    saveFirstHint: string;
    resourcesCountLabel: string;
    genericError: string;
  };
  admin: {
    title: string;
    intro: string;
    connectedBadge: string;
    unconfiguredTitle: string;
    unconfiguredDescription: string;
    offlineTitle: string;
    offlineDescription: string;
    authRequiredTitle: string;
    authRequiredDescription: string;
    forbiddenTitle: string;
    forbiddenDescription: string;
    rolesSectionTitle: string;
    rolesAdminOnlyTitle: string;
    rolesAdminOnlyDescription: string;
    emptyUsersTitle: string;
    targetUserLabel: string;
    roleToAssignLabel: string;
    assignReasonLabel: string;
    assignReasonPlaceholder: string;
    assignRoleButton: string;
    revokeRoleButton: string;
    roleAssignedStatus: string;
    roleRevokedStatus: string;
    auditSectionTitle: string;
    auditReadOnlyBadge: string;
    auditActionFilterLabel: string;
    allActionsOption: string;
    refreshAuditButton: string;
    emptyAuditTitle: string;
    emptyAuditDescription: string;
    auditColumns: {
      occurredAt: string;
      action: string;
      actor: string;
      target: string;
      reason: string;
    };
    auditActions: {
      AUTH_SIGN_IN: string;
      AUTH_SIGN_OUT: string;
      PROFILE_UPDATED: string;
      ROLE_ASSIGNED: string;
      ROLE_REVOKED: string;
      EDITORIAL_TRANSITION: string;
      VALIDATION_REVIEW_RECORDED: string;
      CONTENT_PUBLISHED: string;
      CONTENT_SUSPENDED: string;
      ADMIN_ACCESS: string;
      MEDIA_ASSET_ATTACHED: string;
      MEDIA_ASSET_REMOVED: string;
    };
    genericError: string;
  };
  toast: {
    dismiss: string;
    syncCompleted: string;
    resourcePublished: string;
    assessmentPublished: string;
    favoriteAdded: string;
    favoriteRemoved: string;
    noteDeleted: string;
    servicePinned: string;
    serviceUnpinned: string;
  };
};
