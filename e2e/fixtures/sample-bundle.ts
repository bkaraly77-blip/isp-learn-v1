const NOW = '2026-12-10T11:00:00.000Z';

/**
 * Jeu de données pédagogiques fictif et anonymisé conforme au schéma ISP-Learn v1
 * (zéro donnée patient réelle, D-18 / BR-15).
 */
export function buildE2eSampleBundle() {
  return {
    schemaVersion: 1,
    appName: 'ISP-Learn',
    milestone: 'J1',
    exportedAt: NOW,
    nonClinicalNotice:
      'ISP-Learn est exclusivement une plateforme de formation continue et documentaire.',
    data: {
      app_metadata: [],
      user_preferences: [],
      taxonomy_catalog: [
        {
          id: 'dom-hygiene',
          kind: 'DOMAIN',
          code: 'DOM-01',
          title: { fr: 'Hygiène et asepsie', ar: 'النظافة والتعقيم' },
          order: 1,
          updatedAt: NOW,
        },
      ],
      learning_paths: [
        {
          id: 'path-hygiene',
          slug: 'parcours-hygiene',
          title: { fr: 'Parcours Hygiène Hospitalière', ar: 'مسار النظافة الاستشفائية' },
          summary: {
            fr: 'Fondamentaux de prévention des infections associées aux soins.',
            ar: 'أساسيات الوقاية من العدوى المرتبطة بالرعاية الصحية.',
          },
          learningObjectives: [
            {
              fr: 'Maîtriser les précautions standard.',
              ar: 'إتقان الاحتياطات القياسية.',
            },
          ],
          completionCriteria: { minRequiredResourceRatio: 1 },
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          items: [{ resourceId: 'res-hands', order: 1, requirement: 'REQUIRED' }],
          estimatedMinutes: 20,
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
      ],
      resources_catalog: [
        {
          id: 'res-hands',
          slug: 'hygiene-des-mains',
          kind: 'LESSON',
          title: {
            fr: 'Précautions standard et hygiène des mains',
            ar: 'الاحتياطات القياسية ونظافة اليدين',
          },
          summary: {
            fr: 'Les 5 indications OMS de la friction hydro-alcoolique.',
            ar: 'الدواعي الخمس لمنظمة الصحة العالمية لفرك اليدين.',
          },
          learningObjectives: [
            {
              fr: 'Identifier les 5 indications OMS de friction.',
              ar: 'التعرف على الدواعي الخمس لفرك اليدين.',
            },
          ],
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          estimatedMinutes: 20,
          status: 'PUBLISHED',
          version: '1.0.0',
          publishedAt: NOW,
          updatedAt: NOW,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
        },
        {
          id: 'res-suspended',
          slug: 'contenu-retire',
          kind: 'LESSON',
          title: { fr: 'Ressource suspendue masquée', ar: 'مورد معلق مخفي' },
          summary: { fr: 'Doit rester invisible pour l’apprenant.' },
          learningObjectives: [{ fr: 'Invisible.' }],
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          estimatedMinutes: 10,
          status: 'SUSPENDED',
          version: '1.0.0',
          updatedAt: NOW,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
        },
      ],
      resource_contents: [
        {
          resourceId: 'res-hands',
          version: '1.0.0',
          locale: 'fr',
          sections: [
            {
              id: 'sec-indications',
              heading: 'Les 5 indications',
              bodyMarkdown:
                'Avant tout geste aseptique et après exposition à un liquide biologique, réaliser une friction hydro-alcoolique.',
              order: 1,
            },
          ],
          references: [{ id: 'ref-oms', citation: 'OMS Hygiène des mains', year: 2009 }],
          keyTakeaways: ['Friction hydro-alcoolique 20 à 30 secondes.'],
          updatedAt: NOW,
        },
      ],
      assessments_catalog: [],
      reading_positions: [],
      learning_events: [],
      progress_projections: [],
      assessment_attempts: [],
      favorites_and_plans: [],
      watch_items_cache: [],
      sync_outbox_meta: [],
    },
  };
}
