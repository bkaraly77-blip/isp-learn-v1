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
    phase2ReadyBadge: 'Socle local prêt',
  },
  nonClinical: {
    title: 'Usage exclusivement éducatif et documentaire',
    body: "ISP-Learn est une plateforme de formation continue pour les infirmiers. Elle ne fournit aucune aide à la décision clinique, aucun diagnostic, aucune prescription ni recommandation thérapeutique personnalisée. Aucune donnée patient réelle ne doit être saisie.",
    compactBody:
      'Plateforme de formation continue uniquement : aucune aide à la décision clinique ni donnée patient réelle.',
  },
  home: {
    title: 'Accueil',
    intro:
      'Bienvenue sur ISP-Learn, votre espace de formation continue conçu pour un usage fiable même hors connexion.',
    stateTitle: 'Socle d’interface prêt pour les modules locaux',
    stateDescription:
      'La navigation officielle, le bilinguisme français/arabe et le thème unifié sont actifs. Le catalogue de formations, la bibliothèque hors ligne et le suivi réel de progression seront branchés en Phase 2.',
    quickLinksTitle: 'Accès rapides',
    openCatalog: 'Voir les formations',
    openLibrary: 'Ouvrir la bibliothèque',
    openSettings: 'Langue et thème',
  },
  catalog: {
    title: 'Formations',
    intro: 'Parcours structurés par domaines cliniques et compétences infirmières.',
    emptyTitle: 'Catalogue local en préparation (Phase 2)',
    emptyDescription:
      'Aucun parcours ni progression simulée n’est affiché. Les domaines, modules et évaluations stockés localement dans IndexedDB seront intégrés lors de la prochaine phase.',
  },
  library: {
    title: 'Bibliothèque',
    intro: 'Vos ressources documentaires, fiches pratiques et favoris consultables hors ligne.',
    emptyTitle: 'Bibliothèque locale vide pour le moment (Phase 2)',
    emptyDescription:
      'Vos documents enregistrés et favoris locaux apparaîtront ici dès l’activation du stockage local en Phase 2.',
  },
  scientificWatch: {
    title: 'Veille scientifique',
    intro: 'Synthèses documentaires et actualités des bonnes pratiques en soins infirmiers.',
    connectedDescription:
      'La veille scientifique synchronisée relève du Jalon 2 (version connectée). Aucun flux distant n’est actif dans cette version locale autonome.',
  },
  more: {
    title: 'Plus',
    intro: 'Préférences d’affichage, langue de l’interface et outils complémentaires.',
    languageSection: 'Langue de l’interface',
    themeSection: 'Apparence',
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
  };
  nonClinical: {
    title: string;
    body: string;
    compactBody: string;
  };
  home: {
    title: string;
    intro: string;
    stateTitle: string;
    stateDescription: string;
    quickLinksTitle: string;
    openCatalog: string;
    openLibrary: string;
    openSettings: string;
  };
  catalog: {
    title: string;
    intro: string;
    emptyTitle: string;
    emptyDescription: string;
  };
  library: {
    title: string;
    intro: string;
    emptyTitle: string;
    emptyDescription: string;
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
