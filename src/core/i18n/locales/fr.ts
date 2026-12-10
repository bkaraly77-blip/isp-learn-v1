export const fr = {
  app: {
    name: 'ISP-Learn',
    subtitle: 'Formation continue infirmière',
    milestoneBadge: 'Jalon 1 · Local',
  },
  a11y: {
    skipToContent: 'Aller au contenu principal',
    navSidebar: 'Navigation principale',
    navBottom: 'Navigation mobile',
    collapseSidebar: 'Réduire le menu latéral',
    expandSidebar: 'Développer le menu latéral',
    backToMore: 'Retour à Plus',
  },
  nav: {
    home: 'Accueil',
    catalog: 'Formations',
    library: 'Bibliothèque',
    scientificWatch: 'Veille scientifique',
    more: 'Plus',
  },
  status: {
    connectedOnlyBadge: 'Version connectée',
    connectedOnlyTitle: 'Disponible en version connectée',
    phase2ReadyBadge: 'Base locale active',
    localActiveBadge: 'Stockage local IndexedDB',
    loading: 'Chargement des données locales…',
    updateNeededBadge: 'Mise à jour prévue',
  },
  errors: {
    genericRead: 'Impossible de lire les données locales depuis IndexedDB.',
    genericWrite: 'Impossible d’enregistrer les modifications dans IndexedDB.',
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
      'Votre base IndexedDB est volontairement vierge : aucune donnée fictive ni progression simulée n’est affichée. Importez un pack JSON validé par Zod dans la Bibliothèque ou planifiez un objectif optionnel pour cette semaine.',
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
  },
  catalog: {
    title: 'Formations',
    intro: 'Parcours structurés et ressources canoniques disponibles localement sur votre appareil.',
    emptyTitle: 'Catalogue local vide',
    emptyDescription:
      'Aucun parcours ni ressource n’est encore importé dans IndexedDB. Importez une sauvegarde ou un pack JSON ISP-Learn v1 validé par Zod depuis la Bibliothèque.',
    goToImport: 'Aller à l’import JSON',
    filterLabel: 'Filtrer les formations locales',
    filterPlaceholder: 'Rechercher par titre ou résumé…',
    allDomains: 'Tous les domaines',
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
  },
  reader: {
    exitReader: 'Quitter le lecteur',
    notFoundTitle: 'Ressource introuvable ou retirée',
    notFoundDescription:
      'Cette ressource n’est pas disponible localement ou a été retirée de la vue apprenant.',
    backToCatalog: 'Retour aux formations',
    versionLabel: 'Version',
    progressSectionTitle: 'Progression pédagogique',
    progressSeparateHint:
      'La validation pédagogique est distincte de la position de lecture (BR-04).',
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
      'Le texte détaillé de cette ressource n’est pas présent dans le store local resource_contents.',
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
  },
  library: {
    title: 'Bibliothèque',
    intro: 'Vos favoris, notes personnelles locales et outils de sauvegarde JSON validée par Zod.',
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
    backupTitle: 'Sauvegarde & Import JSON local (Zod)',
    backupDescription:
      'Exportez l’intégralité des 14 tables locales IndexedDB ou importez un fichier JSON conforme au schéma ISP-Learn v1.',
    countsSummary: 'État actuel de la base locale',
    pathsCount: 'parcours',
    resourcesCount: 'ressources',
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
    importSuccess: 'Importation validée et enregistrée dans IndexedDB.',
    importRecordsCount: 'enregistrements importés.',
    importEmptyInput: 'Veuillez fournir un contenu JSON avant d’importer.',
  },
  progress: {
    title: 'Progression locale',
    intro: 'Suivi formatif calculé uniquement à partir de vos événements d’apprentissage enregistrés.',
    nonCertifyingNotice:
      'Suivi strictement formatif : les quiz et parcours complétés ne certifient pas la maîtrise clinique (BR-13 / BR-14).',
    emptyTitle: 'Aucune progression locale enregistrée',
    emptyDescription:
      'Aucune donnée fictive n’est affichée. Importez des formations et validez des ressources pour suivre votre avancement réel.',
    summaryPaths: 'Parcours terminés',
    summaryResources: 'Ressources terminées',
    summaryEvents: 'Événements enregistrés',
    pathsSectionTitle: 'Avancement par parcours',
    resourcesSectionTitle: 'Avancement par ressource',
    readingPositionsTitle: 'Positions de lecture enregistrées (séparées)',
    readingPositionsHint:
      'Conformément à BR-04, la position de lecture permet seulement de reprendre votre lecture sans valider la progression.',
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
      'Programme 100 % facultatif, modifiable et ignorable à tout moment sans pénalité ni retard (BR-05).',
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
    intro: 'Synthèses documentaires et actualités des bonnes pratiques en soins infirmiers.',
    connectedDescription:
      'La veille scientifique synchronisée relève du Jalon 2 (version connectée). Aucun flux distant n’est actif dans cette version locale autonome.',
  },
  more: {
    title: 'Plus',
    intro: 'Préférences d’affichage, langue de l’interface, suivi local et outils complémentaires.',
    languageSection: 'Langue de l’interface',
    themeSection: 'Apparence',
    localTrackingSection: 'Suivi local',
    progressCardTitle: 'Progression locale',
    progressCardDescription: 'Parcours, ressources terminées et positions de lecture.',
    weeklyPlanCardTitle: 'Plan hebdomadaire',
    weeklyPlanCardDescription: 'Objectifs hebdomadaires souples et sans pénalité.',
    toolsSection: 'Outils complémentaires',
    aiCardTitle: 'Assistant IA',
    aiCardDescription: 'Aide à la révision documentaire (Jalon 2).',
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
    intro: 'Compagnon pédagogique basé sur les contenus validés de la plateforme.',
    connectedDescription:
      'L’Assistant IA nécessite une connexion au service dédié prévu au Jalon 2. Conformément aux règles de gouvernance, l’IA ne valide ni ne publie jamais de contenu scientifique ou pédagogique seule.',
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
  };
  nav: {
    home: string;
    catalog: string;
    library: string;
    scientificWatch: string;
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
  };
  reader: {
    exitReader: string;
    notFoundTitle: string;
    notFoundDescription: string;
    backToCatalog: string;
    versionLabel: string;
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
  };
  library: {
    title: string;
    intro: string;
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
  };
  more: {
    title: string;
    intro: string;
    languageSection: string;
    themeSection: string;
    localTrackingSection: string;
    progressCardTitle: string;
    progressCardDescription: string;
    weeklyPlanCardTitle: string;
    weeklyPlanCardDescription: string;
    toolsSection: string;
    aiCardTitle: string;
    aiCardDescription: string;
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
  };
};
