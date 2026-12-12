import type { IsoDateTimeString, LocalizedText, TaxonomyNode } from './entities';

export interface HospitalServiceDefinition {
  id: string;
  code: string;
  title: LocalizedText;
  description: LocalizedText;
  order: number;
}

export const HOSPITAL_SERVICES: readonly HospitalServiceDefinition[] = [
  {
    id: 'dom-urgences',
    code: 'SRV-01',
    title: {
      fr: 'Urgences Médico-Chirurgicales (UMC)',
      ar: 'الاستعجالات الطبية الجراحية',
    },
    description: {
      fr: 'Accueil, triage pédagogique et surveillance des situations urgentes en formation continue.',
      ar: 'الاستقبال والفرز البيداغوجي ومراقبة الحالات الاستعجالية في التكوين المستمر.',
    },
    order: 1,
  },
  {
    id: 'dom-reanimation',
    code: 'SRV-02',
    title: {
      fr: 'Réanimation & Soins Intensifs',
      ar: 'الإنعاش والعناية المركزة',
    },
    description: {
      fr: 'Monitorage des fonctions vitales, dispositifs invasifs et vigilance infirmière en soins critiques.',
      ar: 'مراقبة العلامات الحيوية والأجهزة الغازية واليقظة التمريضية في العناية المركزة.',
    },
    order: 2,
  },
  {
    id: 'dom-bloc-operatoire',
    code: 'SRV-03',
    title: {
      fr: 'Bloc Opératoire & Anesthésie',
      ar: 'قاعة العمليات والتخدير',
    },
    description: {
      fr: 'Check-list périopératoire, asepsie chirurgicale et surveillance en salle de réveil.',
      ar: 'قائمة التحقق الجراحية والتعقيم والمراقبة في قاعة الإفاقة.',
    },
    order: 3,
  },
  {
    id: 'dom-medecine-interne',
    code: 'SRV-04',
    title: {
      fr: 'Médecine Interne',
      ar: 'الطب الباطني',
    },
    description: {
      fr: 'Démarche infirmière, pathologies chroniques et suivi éducatif multidisciplinaire.',
      ar: 'المسار التمريضي والأمراض المزمنة والمتابعة التثقيفية متعددة التخصصات.',
    },
    order: 4,
  },
  {
    id: 'dom-chirurgie',
    code: 'SRV-05',
    title: {
      fr: 'Chirurgie Générale',
      ar: 'الجراحة العامة',
    },
    description: {
      fr: 'Préparation préopératoire, soins postopératoires, pansements et prévention des complications.',
      ar: 'التحضير قبل الجراحة والرعاية بعد العمليات والضمادات والوقاية من المضاعفات.',
    },
    order: 5,
  },
  {
    id: 'dom-pediatrie',
    code: 'SRV-06',
    title: {
      fr: 'Pédiatrie & Néonatologie',
      ar: 'طب الأطفال وحديثي الولادة',
    },
    description: {
      fr: 'Repères de soins infirmiers pédiatriques, néonatals et accompagnement des familles.',
      ar: 'معالم الرعاية التمريضية للأطفال وحديثي الولادة ومرافقة العائلات.',
    },
    order: 6,
  },
  {
    id: 'dom-gyneco-obstetrique',
    code: 'SRV-07',
    title: {
      fr: 'Gynécologie-Obstétrique',
      ar: 'أمراض النساء والتوليد',
    },
    description: {
      fr: 'Santé maternelle, suivi périnatal et repères documentaires en gynécologie-obstétrique.',
      ar: 'صحة الأم والمتابعة حول الولادة والمعالم الوثائقية في طب النساء والتوليد.',
    },
    order: 7,
  },
  {
    id: 'dom-cardiologie',
    code: 'SRV-08',
    title: {
      fr: 'Cardiologie',
      ar: 'أمراض القلب',
    },
    description: {
      fr: 'Surveillance hémodynamique, ECG de référence et éducation thérapeutique cardiovasculaire.',
      ar: 'المراقبة الهيموديناميكية وتخطيط القلب والتربية العلاجية لأمراض القلب والأوعية.',
    },
    order: 8,
  },
  {
    id: 'dom-pneumologie',
    code: 'SRV-09',
    title: {
      fr: 'Pneumologie',
      ar: 'أمراض الصدر والرئة',
    },
    description: {
      fr: 'Soins respiratoires, oxygénothérapie, aérosolthérapie et prévention des infections respiratoires.',
      ar: 'الرعاية التنفسية والعلاج بالأكسجين والرذاذ والوقاية من العدوى التنفسية.',
    },
    order: 9,
  },
  {
    id: 'dom-orthopedie',
    code: 'SRV-10',
    title: {
      fr: 'Orthopédie & Traumatologie',
      ar: 'جراحة العظام والكسور',
    },
    description: {
      fr: 'Immobilisations, surveillance neurovasculaire, prévention thromboembolique et rééducation.',
      ar: 'التثبيت والمراقبة العصبية الوعائية والوقاية من الجلطات وإعادة التأهيل.',
    },
    order: 10,
  },
  {
    id: 'dom-maladies-infectieuses',
    code: 'SRV-11',
    title: {
      fr: 'Maladies Infectieuses',
      ar: 'الأمراض المعدية',
    },
    description: {
      fr: 'Isolement protecteur et septique, bon usage des prélèvements et prise en charge infectieuse.',
      ar: 'العزل الوقائي والإنتاني وحسن أخذ العينات والتكفل بالأمراض المعدية.',
    },
    order: 11,
  },
  {
    id: 'dom-nephrologie-hemodialyse',
    code: 'SRV-12',
    title: {
      fr: 'Néphrologie & Hémodialyse',
      ar: 'أمراض الكلى وتصفية الدم',
    },
    description: {
      fr: 'Abords vasculaires, déroulement de séance d’hémodialyse et surveillance hydro-électrolytique.',
      ar: 'المداخل الوعائية وسير جلسة تصفية الدم ومراقبة توازن السوائل والشوارد.',
    },
    order: 12,
  },
  {
    id: 'dom-oncologie',
    code: 'SRV-13',
    title: {
      fr: 'Oncologie',
      ar: 'طب الأورام',
    },
    description: {
      fr: 'Manipulation sécurisée des traitements, voies centrales, soins de support et accompagnement.',
      ar: 'التعامل الآمن مع العلاجات والقساطر المركزية والرعاية الداعمة والمرافقة.',
    },
    order: 13,
  },
  {
    id: 'dom-psychiatrie',
    code: 'SRV-14',
    title: {
      fr: 'Psychiatrie',
      ar: 'الطب النفسي',
    },
    description: {
      fr: 'Relation d’aide, communication thérapeutique, désescalade et suivi en santé mentale.',
      ar: 'العلاقة المساعدة والتواصل العلاجي وتهدئة التوتر والمتابعة في الصحة النفسية.',
    },
    order: 14,
  },
  {
    id: 'dom-hygiene-prevention',
    code: 'SRV-15',
    title: {
      fr: 'Hygiène Hospitalière & Prévention',
      ar: 'النظافة الاستشفائية والوقاية',
    },
    description: {
      fr: 'Précautions standard, asepsie, stérilisation et maîtrise du risque infectieux associé aux soins.',
      ar: 'الاحتياطات القياسية والتعقيم والوقاية من العدوى المرتبطة بالرعاية الصحية.',
    },
    order: 15,
  },
  {
    id: 'dom-soins-primaires',
    code: 'SRV-16',
    title: {
      fr: 'Soins de Santé Primaires (EPSP)',
      ar: 'العلاج القاعدي والصحة الجوارية',
    },
    description: {
      fr: 'Prévention communautaire, vaccination, dépistage et continuité des soins de proximité.',
      ar: 'الوقاية المجتمعية والتلقيح والكشف المبكر واستمرارية الرعاية الصحية الجوارية.',
    },
    order: 16,
  },
] as const;

export const HOSPITAL_SERVICE_IDS: readonly string[] = HOSPITAL_SERVICES.map(
  (service) => service.id,
);

const DEFAULT_FALLBACK_UPDATED_AT = '2026-12-12T00:00:00.000Z';

/**
 * Builds TaxonomyNode entries for the 16 canonical Hospital Services.
 */
export function buildDefaultHospitalServiceTaxonomyNodes(
  updatedAt: IsoDateTimeString = DEFAULT_FALLBACK_UPDATED_AT,
): TaxonomyNode[] {
  return HOSPITAL_SERVICES.map((service) => ({
    id: service.id,
    kind: 'DOMAIN',
    code: service.code,
    title: { ...service.title },
    description: { ...service.description },
    order: service.order,
    updatedAt,
  }));
}

/**
 * Merges remote/local domain TaxonomyNodes with the 16 canonical Hospital Services,
 * preserving synced overrides and any custom domains from local JSON bundles.
 */
export function mergeHospitalServiceDomains(
  existingDomains: readonly TaxonomyNode[],
  fallbackUpdatedAt: IsoDateTimeString = DEFAULT_FALLBACK_UPDATED_AT,
): TaxonomyNode[] {
  const existingById = new Map<string, TaxonomyNode>();
  for (const node of existingDomains) {
    if (node.kind === 'DOMAIN') {
      existingById.set(node.id, node);
    }
  }

  const canonicalIds = new Set<string>(HOSPITAL_SERVICE_IDS);
  const mergedCanonical: TaxonomyNode[] = HOSPITAL_SERVICES.map((service) => {
    const existing = existingById.get(service.id);
    if (!existing) {
      return {
        id: service.id,
        kind: 'DOMAIN',
        code: service.code,
        title: { ...service.title },
        description: { ...service.description },
        order: service.order,
        updatedAt: fallbackUpdatedAt,
      };
    }

    return {
      ...existing,
      kind: 'DOMAIN',
      code: existing.code || service.code,
      title: {
        fr: existing.title.fr.trim().length > 0 ? existing.title.fr : service.title.fr,
        ar:
          existing.title.ar && existing.title.ar.trim().length > 0
            ? existing.title.ar
            : service.title.ar,
      },
      description: existing.description ?? { ...service.description },
      order: existing.order > 0 ? existing.order : service.order,
    };
  });

  const customDomains = existingDomains.filter(
    (node) => node.kind === 'DOMAIN' && !canonicalIds.has(node.id),
  );

  return [...mergedCanonical, ...customDomains].sort((a, b) => a.order - b.order);
}
