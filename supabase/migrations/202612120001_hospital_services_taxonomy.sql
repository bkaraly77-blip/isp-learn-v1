-- ============================================================================
-- ISP-Learn — Référentiel des 16 Services hospitaliers (editorial_taxonomy)
-- & Indexation GIN sur domain_ids (editorial_resources / editorial_learning_paths)
-- ============================================================================

-- 1. Index de performance pour le catalogue et le filtrage par service hospitalier
CREATE INDEX IF NOT EXISTS idx_editorial_taxonomy_kind_order
  ON public.editorial_taxonomy (kind, sort_order);

CREATE INDEX IF NOT EXISTS idx_editorial_resources_domain_ids
  ON public.editorial_resources USING GIN (domain_ids);

CREATE INDEX IF NOT EXISTS idx_editorial_learning_paths_domain_ids
  ON public.editorial_learning_paths USING GIN (domain_ids);

-- 2. Trigger de mise à jour automatique de updated_at sur editorial_taxonomy
DROP TRIGGER IF EXISTS trg_editorial_taxonomy_set_updated_at ON public.editorial_taxonomy;
CREATE TRIGGER trg_editorial_taxonomy_set_updated_at
  BEFORE UPDATE ON public.editorial_taxonomy
  FOR EACH ROW
  EXECUTE FUNCTION public.isp_set_updated_at();

-- 3. Insertion / mise à jour idempotente des 16 Services hospitaliers (SRV-01 .. SRV-16)
--    Note : dom-hygiene-prevention passe au code SRV-15 (sort_order 15) pour éviter
--    tout conflit d'unicité sur editorial_taxonomy_code_key.
INSERT INTO public.editorial_taxonomy (
  id,
  kind,
  code,
  title_fr,
  title_ar,
  description_fr,
  description_ar,
  parent_id,
  sort_order,
  updated_at
)
VALUES
  (
    'dom-urgences',
    'DOMAIN',
    'SRV-01',
    'Urgences Médico-Chirurgicales (UMC)',
    'الاستعجالات الطبية الجراحية',
    'Accueil, triage pédagogique et surveillance des situations urgentes en formation continue.',
    'الاستقبال والفرز البيداغوجي ومراقبة الحالات الاستعجالية في التكوين المستمر.',
    NULL,
    1,
    now()
  ),
  (
    'dom-reanimation',
    'DOMAIN',
    'SRV-02',
    'Réanimation & Soins Intensifs',
    'الإنعاش والعناية المركزة',
    'Monitorage des fonctions vitales, dispositifs invasifs et vigilance infirmière en soins critiques.',
    'مراقبة العلامات الحيوية والأجهزة الغازية واليقظة التمريضية في العناية المركزة.',
    NULL,
    2,
    now()
  ),
  (
    'dom-bloc-operatoire',
    'DOMAIN',
    'SRV-03',
    'Bloc Opératoire & Anesthésie',
    'قاعة العمليات والتخدير',
    'Check-list périopératoire, asepsie chirurgicale et surveillance en salle de réveil.',
    'قائمة التحقق الجراحية والتعقيم والمراقبة في قاعة الإفاقة.',
    NULL,
    3,
    now()
  ),
  (
    'dom-medecine-interne',
    'DOMAIN',
    'SRV-04',
    'Médecine Interne',
    'الطب الباطني',
    'Démarche infirmière, pathologies chroniques et suivi éducatif multidisciplinaire.',
    'المسار التمريضي والأمراض المزمنة والمتابعة التثقيفية متعددة التخصصات.',
    NULL,
    4,
    now()
  ),
  (
    'dom-chirurgie',
    'DOMAIN',
    'SRV-05',
    'Chirurgie Générale',
    'الجراحة العامة',
    'Préparation préopératoire, soins postopératoires, pansements et prévention des complications.',
    'التحضير قبل الجراحة والرعاية بعد العمليات والضمادات والوقاية من المضاعفات.',
    NULL,
    5,
    now()
  ),
  (
    'dom-pediatrie',
    'DOMAIN',
    'SRV-06',
    'Pédiatrie & Néonatologie',
    'طب الأطفال وحديثي الولادة',
    'Repères de soins infirmiers pédiatriques, néonatals et accompagnement des familles.',
    'معالم الرعاية التمريضية للأطفال وحديثي الولادة ومرافقة العائلات.',
    NULL,
    6,
    now()
  ),
  (
    'dom-gyneco-obstetrique',
    'DOMAIN',
    'SRV-07',
    'Gynécologie-Obstétrique',
    'أمراض النساء والتوليد',
    'Santé maternelle, suivi périnatal et repères documentaires en gynécologie-obstétrique.',
    'صحة الأم والمتابعة حول الولادة والمعالم الوثائقية في طب النساء والتوليد.',
    NULL,
    7,
    now()
  ),
  (
    'dom-cardiologie',
    'DOMAIN',
    'SRV-08',
    'Cardiologie',
    'أمراض القلب',
    'Surveillance hémodynamique, ECG de référence et éducation thérapeutique cardiovasculaire.',
    'المراقبة الهيموديناميكية وتخطيط القلب والتربية العلاجية لأمراض القلب والأوعية.',
    NULL,
    8,
    now()
  ),
  (
    'dom-pneumologie',
    'DOMAIN',
    'SRV-09',
    'Pneumologie',
    'أمراض الصدر والرئة',
    'Soins respiratoires, oxygénothérapie, aérosolthérapie et prévention des infections respiratoires.',
    'الرعاية التنفسية والعلاج بالأكسجين والرذاذ والوقاية من العدوى التنفسية.',
    NULL,
    9,
    now()
  ),
  (
    'dom-orthopedie',
    'DOMAIN',
    'SRV-10',
    'Orthopédie & Traumatologie',
    'جراحة العظام والكسور',
    'Immobilisations, surveillance neurovasculaire, prévention thromboembolique et rééducation.',
    'التثبيت والمراقبة العصبية الوعائية والوقاية من الجلطات وإعادة التأهيل.',
    NULL,
    10,
    now()
  ),
  (
    'dom-maladies-infectieuses',
    'DOMAIN',
    'SRV-11',
    'Maladies Infectieuses',
    'الأمراض المعدية',
    'Isolement protecteur et septique, bon usage des prélèvements et prise en charge infectieuse.',
    'العزل الوقائي والإنتاني وحسن أخذ العينات والتكفل بالأمراض المعدية.',
    NULL,
    11,
    now()
  ),
  (
    'dom-nephrologie-hemodialyse',
    'DOMAIN',
    'SRV-12',
    'Néphrologie & Hémodialyse',
    'أمراض الكلى وتصفية الدم',
    'Abords vasculaires, déroulement de séance d’hémodialyse et surveillance hydro-électrolytique.',
    'المداخل الوعائية وسير جلسة تصفية الدم ومراقبة توازن السوائل والشوارد.',
    NULL,
    12,
    now()
  ),
  (
    'dom-oncologie',
    'DOMAIN',
    'SRV-13',
    'Oncologie',
    'طب الأورام',
    'Manipulation sécurisée des traitements, voies centrales, soins de support et accompagnement.',
    'التعامل الآمن مع العلاجات والقساطر المركزية والرعاية الداعمة والمرافقة.',
    NULL,
    13,
    now()
  ),
  (
    'dom-psychiatrie',
    'DOMAIN',
    'SRV-14',
    'Psychiatrie',
    'الطب النفسي',
    'Relation d’aide, communication thérapeutique, désescalade et suivi en santé mentale.',
    'العلاقة المساعدة والتواصل العلاجي وتهدئة التوتر والمتابعة في الصحة النفسية.',
    NULL,
    14,
    now()
  ),
  (
    'dom-hygiene-prevention',
    'DOMAIN',
    'SRV-15',
    'Hygiène Hospitalière & Prévention',
    'النظافة الاستشفائية والوقاية',
    'Précautions standard, asepsie, stérilisation et maîtrise du risque infectieux associé aux soins.',
    'الاحتياطات القياسية والتعقيم والوقاية من العدوى المرتبطة بالرعاية الصحية.',
    NULL,
    15,
    now()
  ),
  (
    'dom-soins-primaires',
    'DOMAIN',
    'SRV-16',
    'Soins de Santé Primaires (EPSP)',
    'العلاج القاعدي والصحة الجوارية',
    'Prévention communautaire, vaccination, dépistage et continuité des soins de proximité.',
    'الوقاية المجتمعية والتلقيح والكشف المبكر واستمرارية الرعاية الصحية الجوارية.',
    NULL,
    16,
    now()
  )
ON CONFLICT (id) DO UPDATE SET
  kind = EXCLUDED.kind,
  code = EXCLUDED.code,
  title_fr = EXCLUDED.title_fr,
  title_ar = EXCLUDED.title_ar,
  description_fr = EXCLUDED.description_fr,
  description_ar = EXCLUDED.description_ar,
  parent_id = EXCLUDED.parent_id,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();
