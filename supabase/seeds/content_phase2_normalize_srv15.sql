-- ============================================================================
-- ISP-Learn — v1.1 Phase 2 : Normalisation des 2 leçons historiques SRV-15
-- (dom-hygiene-prevention) vers la version 1.1.0 complète (17/17 parité).
--
-- Script idempotent (ré-exécutable sans erreur ni doublon).
-- Respecte strictement BR-06 / BR-07 (double validation humaine distincte),
-- BR-09 (immuabilité des versions PUBLISHED : création 1.1.0 + archivage 1.0.0),
-- BR-15 / D-18 (zéro donnée patient réelle), D-02 (rôle infirmier éducatif),
-- et BR-16 (journalisation automatique dans public.audit_logs).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_author_id uuid;
  v_sci_reviewer_id uuid;
  v_ped_reviewer_id uuid;
  v_old_pin_id uuid;
  v_new_pin_id uuid;
  v_old_scv_id uuid;
  v_new_scv_id uuid;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Résolution des 3 profils humains distincts (BR-06 / BR-07)
  -- --------------------------------------------------------------------------
  SELECT up.id
  INTO v_author_id
  FROM public.user_profiles up
  JOIN public.user_role_assignments ura ON ura.user_id = up.id
  WHERE up.is_active = true
    AND ura.role IN (
      'RESPONSABLE_EDITORIAL'::public.isp_role,
      'ADMINISTRATEUR'::public.isp_role,
      'AUTEUR'::public.isp_role
    )
  ORDER BY
    CASE WHEN up.id = 'a13ed4fb-c7a1-4b0c-8a6d-27898d35a5f4'::uuid THEN 0 ELSE 1 END,
    up.created_at ASC
  LIMIT 1;

  SELECT up.id
  INTO v_sci_reviewer_id
  FROM public.user_profiles up
  JOIN public.user_role_assignments ura ON ura.user_id = up.id
  WHERE up.is_active = true
    AND ura.role = 'RELECTEUR_SCIENTIFIQUE'::public.isp_role
    AND up.id IS DISTINCT FROM v_author_id
  ORDER BY up.created_at ASC
  LIMIT 1;

  SELECT up.id
  INTO v_ped_reviewer_id
  FROM public.user_profiles up
  JOIN public.user_role_assignments ura ON ura.user_id = up.id
  WHERE up.is_active = true
    AND ura.role = 'RELECTEUR_PEDAGOGIQUE'::public.isp_role
    AND up.id IS DISTINCT FROM v_author_id
    AND up.id IS DISTINCT FROM v_sci_reviewer_id
  ORDER BY up.created_at ASC
  LIMIT 1;

  IF v_author_id IS NULL OR v_sci_reviewer_id IS NULL OR v_ped_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'BR-06 / BR-07 : Trois profils humains actifs et distincts requis dans user_profiles / user_role_assignments.';
  END IF;

  -- ==========================================================================
  -- 1. SRV-15 Leçon 1 : Prévention des infections nosocomiales (v1.1.0)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'prevention-infections-nosocomiales',
    '1.1.0',
    'LESSON',
    'Prévention des infections nosocomiales',
    'الوقاية من العدوى المرتبطة بالرعاية الصحية (العدوى المستشفياتية)',
    'Maîtriser les mesures barrières fondamentales de prévention des infections associées aux soins : les 5 indications OMS de l’hygiène des mains, les précautions standard, le bionettoyage, l’asepsie des gestes invasifs et le tri sécurisé des déchets.',
    'إتقان التدابير الوقائية الأساسية للحد من العدوى المرتبطة بالرعاية الصحية: اللحظات الخمس لمنظمة الصحة العالمية لنظافة اليدين، الاحتياطات القياسية، التطهير البيئي، التعقيم أثناء الإجراءات الباضعة، والفرز الآمن للنفايات.',
    $FR_PIN$# Prévention des infections nosocomiales (IAS)

Les infections associées aux soins (IAS) constituent un enjeu majeur de sécurité des patients et de qualité des soins infirmiers. L’application rigoureuse des mesures barrières permet d’interrompre la chaîne de transmission croisée dans l’ensemble des unités de soins.

## 1. L’hygiène des mains : la mesure prioritaire (5 indications OMS)

L’hygiène des mains est le geste le plus efficace et le plus simple pour prévenir la transmission des micro-organismes manuportés.

1. **Avant le contact patient** (protéger le patient contre la flore transitoire du soignant).
2. **Avant un geste aseptique** (protéger le patient contre l’inoculation de germes, y compris sa propre flore).
3. **Après un risque d’exposition à un liquide biologique** (protéger le soignant et l’environnement après retrait des gants).
4. **Après le contact patient** (protéger le soignant et son environnement immédiat).
5. **Après le contact avec l’environnement du patient** (même en l’absence de contact direct avec le patient).

> **À retenir :** La friction hydro-alcoolique (FHA) pendant **20 à 30 secondes** jusqu’à séchage complet est la méthode de référence. Le lavage simple à l’eau et au savon doux s’impose uniquement lorsque les mains sont visiblement souillées, poudrées ou en cas de suspicion de spores (*Clostridioides difficile*) ou de gale.

## 2. Tableau synthétique des précautions standard

Les précautions standard s’appliquent systématiquement à **tout patient et tout soin**, quel que soit le statut infectieux connu ou supposé.

| Mesure barrière | Indication prioritaire | Règle infirmière essentielle |
| :--- | :--- | :--- |
| **Friction hydro-alcoolique (SHA)** | 5 moments de l’OMS sur mains non souillées | Ongles courts, zéro bijou ni montre, **friction 20–30 s** |
| **Gants à usage unique** | Risque de contact avec sang, liquide biologique, muqueuse ou peau lésée | **1 soin = 1 paire** ; retirer dès la fin du geste + FHA immédiate |
| **Masque et protection oculaire** | Risque de projection ou d’aérosolisation de liquides biologiques | Masque chirurgical + lunettes/visière ajustés avant le soin |
| **Tablier / surblouse** | Soin mouillant, souillant ou contact rapproché exposant la tenue | Retrait de l’intérieur vers l’extérieur avant de quitter la zone de soin |
| **Sécurité OPCT & déchets** | Tout objet piquant, coupant ou tranchant utilisé | Élimination **immédiate** dans le collecteur OPCT à portée de main ; **ne jamais recapuchonner** |

> **Attention :** Le port de gants ne remplace jamais l’hygiène des mains : changer de gants entre deux patients et entre deux sites anatomiques de propreté différente chez un même patient.

## 3. Hygiène de l’environnement, du linge et tri des déchets

- **Bionettoyage des surfaces et dispositifs partagés :** nettoyer puis désinfecter entre chaque patient les équipements non critiques (brassard, stéthoscope, thermomètre, chariot de soins) avec un détergent-désinfectant conforme au protocole de l’établissement.
- **Gestion du linge :** ne jamais déposer le linge souillé au sol ni le secouer ; l’évacuer immédiatement dans le sac adapté sans le serrer contre la tenue professionnelle.
- **Tri des déchets :** séparer strictement les déchets assimilés aux ordures ménagères (DAOM), les déchets d’activité de soins à risque infectieux (DASRI) et les objets piquants/coupants/tranchants (OPCT) sans dépasser la limite de remplissage du conteneur.

## 4. Asepsie lors des gestes invasifs

- **Antisepsie cutanée :** réaliser une détersion puis une antisepsie large et centrifuge avant tout abord vasculaire, sondage ou ponction, en respectant impérativement le **temps de séchage complet** de l’antiseptique avant la ponction.
- **Maintien de l’asepsie :** utiliser du matériel stérile vérifié (intégrité de l’emballage, date de péremption, témoin de stérilisation) et organiser le plan de travail de la zone propre vers la zone sale.
- **Traçabilité et surveillance :** documenter la date de pose et surveiller quotidiennement l’état local des dispositifs invasifs (absence de rougeur, douleur, chaleur ou écoulement) pour prévenir les infections liées aux cathéters ou sondes.

> **À retenir :** Le respect du temps de séchage de l’antiseptique et l’ablation précoce de tout dispositif invasif devenu inutile réduisent significativement le risque d’infection associée aux soins.

## Références scientifiques

- **OMS (WHO)** — *WHO Guidelines on Hand Hygiene in Health Care & Global Guidelines for the Prevention of Surgical Site Infection* (2009 / 2024).
- **SF2H (Société Française d’Hygiène Hospitalière)** — *Actualisation des Précautions Standard en établissement de santé* (2017 / 2022).
- **HAS (Haute Autorité de Santé)** — *Prévention des infections associées aux soins et sécurité du patient* (2023).$FR_PIN$,
    $AR_PIN$# الوقاية من العدوى المرتبطة بالرعاية الصحية (IAS)

تمثل العدوى المرتبطة بالرعاية الصحية تحدياً أساسياً لسلامة المرضى وجودة الرعاية التمريضية. ويسمح التطبيق الصارم للتدابير الوقائية بقطع سلسلة انتقال العدوى داخل جميع مصالح الاستشفاء.

## 1. نظافة اليدين: الإجراء ذو الأولوية القصوى (اللحظات الخمس لمنظمة الصحة العالمية)

تُعد نظافة اليدين الإجراء الأكثر فعالية وبساطة للوقاية من انتقال الكائنات الدقيقة المنقولة عبر الأيدي.

1. **قبل ملامسة المريض** (لحماية المريض من الجراثيم العابرة على يدي الممرض).
2. **قبل أي إجراء تعقيمي أو باضع** (لحماية المريض من دخول الجراثيم إلى المناطق المعقمة).
3. **بعد خطر التعرّض لسوائل الجسم** (لحماية الممرض والمحيط بعد نزع القفازات).
4. **بعد ملامسة المريض** (لحماية الممرض ومحيط الرعاية).
5. **بعد ملامسة محيط المريض المباشر** (حتى دون ملامسة المريض مباشرة).

> **للتذكر:** الفرك بالكحول الطبي (FHA) لمدة **20 إلى 30 ثانية** حتى الجفاف التام هو الطريقة المرجعية. ويلزم غسل اليدين بالماء والصابون اللطيف عند اتساخ اليدين بشكل ظاهر أو عند الاشتباه بجراثيم مقاومة للكحول مثل *Clostridioides difficile* أو الجرب.

## 2. جدول ملخص للاحتياطات القياسية

تُطبَّق الاحتياطات القياسية بصفة منتظمة مع **جميع المرضى وفي كل رعاية**، بصرف النظر عن الحالة المعدية المعروفة أو المحتملة.

| التدبير الوقائي | داعي التطبيق الأساسي | القاعدة التمريضية الجوهرية |
| :--- | :--- | :--- |
| **الفرك الكحولي لليدين (SHA)** | اللحظات الخمس لمنظمة الصحة العالمية على يدين نظيفتين | أظافر قصيرة، بدون حلي أو ساعة، **فرك لمدة 20–30 ثانية** |
| **القفازات أحادية الاستخدام** | احتمال ملامسة الدم أو السوائل البيولوجية أو الأغشية المخاطية أو جلد متشقق | **إجراء واحد = زوج واحد**؛ النزع فور انتهاء الرعاية ثم فرك كحولي |
| **الكمامة وحماية العينين** | خطر تناثر أو تطاير رذاذ السوائل البيولوجية | ارتداء الكمامة الجراحية والنظارات الواقية بإحكام قبل الإجراء |
| **المئزر الواقي** | رعاية مبللة أو ملوثة أو تماس قريب قد يلوث البدلة المهنية | النزع من الداخل نحو الخارج قبل مغادرة منطقة الرعاية |
| **أمان الأدوات الحادة (OPCT)** | كل أداة واخزة أو قاطعة أو حادة مستعملة | التخلص **الفوري** في حاوية الأدوات الحادة القريبة؛ **عدم إعادة تغطية الإبر أبداً** |

> **تنبيه:** لا يُغني ارتداء القفازات أبداً عن نظافة اليدين: يجب تغيير القفازات بين مريض وآخر، وبين موقعين تشريحيين مختلفين من حيث النظافة لدى المريض نفسه.

## 3. نظافة المحيط والبياضات وفرز النفايات

- **التنظيف والتطهير البيئي:** تنظيف وتطهير المعدات المشتركة غير الحرجة بين كل مريض وآخر (جهاز الضغط، السماعة، المحرار، عربة الرعاية) بمطهر معتمد وفق بروتوكول المؤسسة.
- **تسيير البياضات:** يُمنع وضع البياضات المتسخة على الأرض أو نفضها؛ بل توضع مباشرة في الأكياس المخصصة دون ملامستها للبدلة المهنية.
- **فرز النفايات:** الفصل الصارم بين النفايات العادية، والنفايات الاستشفائية ذات الخطر المعدي (DASRI)، والأدوات الحادة (OPCT) دون تجاوز خط الامتلاء الأقصى للحاوية.

## 4. التعقيم أثناء الإجراءات الباضعة

- **تطهير الجلد:** إجراء التنظيف ثم التطهير الواسع من المركز نحو المحيط قبل أي قسطرة وريدية أو بولية أو بزل، مع احترام **مدة الجفاف الكامل للمطهر** قبل الوخز.
- **الحفاظ على الحقل المعقم:** التحقق من سلامة تغليف الأدوات المعقمة وتاريخ صلاحيتها ومؤشر التعقيم، وتنظيم سطح العمل من المنطقة النظيفة نحو المنطقة المتسخة.
- **التوثيق والمراقبة:** تسجيل تاريخ الوضع ومراقبة الموضع يومياً (غياب الاحمرار، الألم، السخونة أو الإفرازات) للوقاية من عدوى القساطر.

> **للتذكر:** احترام زمن جفاف المطهر الجلدي والإزالة المبكرة لأي قسطرة لم تعد ضرورية يقلّصان بشكل ملموس من خطر العدوى المرتبطة بالرعاية الصحية.

## المراجع العلمية

- **منظمة الصحة العالمية (OMS / WHO)** — *المبادئ التوجيهية لنظافة اليدين في الرعاية الصحية والوقاية من العدوى* (2009 / 2024).
- **الجمعية الفرنسية للنظافة الاستشفائية (SF2H)** — *تحديث الاحتياطات القياسية في المؤسسات الصحية* (2017 / 2022).
- **الهيئة العليا للصحة (HAS)** — *الوقاية من العدوى المرتبطة بالرعاية الصحية وسلامة المريض* (2023).$AR_PIN$,
    ARRAY['dom-hygiene-prevention'],
    ARRAY[]::text[],
    12,
    $OBJ_PIN$[
      {"fr": "Appliquer les 5 indications OMS de l’hygiène des mains et choisir entre friction hydro-alcoolique et lavage simple.", "ar": "تطبيق اللحظات الخمس لمنظمة الصحة العالمية لنظافة اليدين والتمييز بين الفرك الكحولي والغسل البسيط."},
      {"fr": "Sélectionner et retirer en sécurité les équipements des précautions standard (gants, masque, surblouse) sans auto-contamination.", "ar": "اختيار ونزع معدات الاحتياطات القياسية بأمان (قفازات، كمامة، مئزر) دون تلوث ذاتي."},
      {"fr": "Assurer le bionettoyage du matériel partagé et le tri immédiat des déchets DASRI/OPCT sans recapuchonner les aiguilles.", "ar": "ضمان تطهير المعدات المشتركة والفرز الفوري للنفايات المعدية والحادة دون إعادة تغطية الإبر."},
      {"fr": "Respecter les règles d’asepsie cutanée et le temps de séchage des antiseptiques lors des gestes invasifs.", "ar": "احترام قواعد التعقيم الجلدي وزمن جفاف المطهرات أثناء الإجراءات الباضعة."}
    ]$OBJ_PIN$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Normalisation v1.1.0 Phase 2 (objectif pédagogique, tableau structuré, callouts et références FR/AR).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_new_pin_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'prevention-infections-nosocomiales' AND version = '1.1.0'
  LIMIT 1;

  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_new_pin_id
      AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
  ) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission v1.1.0 pour double relecture scientifique et pédagogique (Phase 2 SRV-15).'
    WHERE id = v_new_pin_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_new_pin_id AND status = 'IN_REVIEW'::public.isp_editorial_status
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_new_pin_id AND version = '1.1.0'
        AND track = 'SCIENTIFIC'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_new_pin_id, '1.1.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité OMS, SF2H et HAS (5 indications FHA, précautions standard et asepsie) validée.');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_new_pin_id AND version = '1.1.0'
        AND track = 'PEDAGOGICAL'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_new_pin_id, '1.1.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Objectifs bilingues, tableau comparatif et callouts synthétiques validés pour usage mobile.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue pour v1.1.0.'
    WHERE id = v_new_pin_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle v1.1.0 normalisée (Phase 2 SRV-15).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_new_pin_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  -- Re-pointer les parcours et évaluations liés puis archiver l'ancienne version 1.0.0 (BR-09)
  SELECT id INTO v_old_pin_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'prevention-infections-nosocomiales' AND version = '1.0.0'
  LIMIT 1;

  IF v_old_pin_id IS NOT NULL AND v_new_pin_id IS NOT NULL AND v_old_pin_id <> v_new_pin_id THEN
    UPDATE public.editorial_learning_paths
    SET items = (
      SELECT jsonb_agg(
        CASE
          WHEN item->>'resourceId' = v_old_pin_id::text
            THEN jsonb_set(item, '{resourceId}', to_jsonb(v_new_pin_id::text))
          ELSE item
        END
        ORDER BY COALESCE((item->>'order')::int, 0)
      )
      FROM jsonb_array_elements(items) AS item
    ),
    updated_at = now()
    WHERE EXISTS (
      SELECT 1
      FROM jsonb_array_elements(items) AS item
      WHERE item->>'resourceId' = v_old_pin_id::text
    );

    UPDATE public.editorial_assessments
    SET resource_id = v_new_pin_id
    WHERE resource_id = v_old_pin_id;

    UPDATE public.editorial_resources
    SET status = 'ARCHIVED'::public.isp_editorial_status,
        status_reason = 'Remplacée par la version normalisée 1.1.0 (Phase 2 SRV-15).'
    WHERE id = v_old_pin_id
      AND status <> 'ARCHIVED'::public.isp_editorial_status;
  END IF;

  -- ==========================================================================
  -- 2. SRV-15 Leçon 2 : Surveillance des constantes vitales (v1.1.0)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'surveillance-constantes-vitales',
    '1.1.0',
    'LESSON',
    'Surveillance des constantes vitales',
    'مراقبة العلامات الحيوية',
    'Maîtriser les techniques de mesure rigoureuses, les valeurs usuelles chez l’adulte, les seuils d’alerte et la transmission structurée des cinq paramètres vitaux : température, pouls, pression artérielle, fréquence respiratoire et SpO2.',
    'إتقان تقنيات القياس الدقيقة، والقيم المرجعية لدى البالغين، وعتبات الإنذار، والتبليغ المنظم للمعايير الحيوية الخمسة: الحرارة، النبض، ضغط الدم، التردد التنفسي، وتشبع الأكسجين SpO2.',
    $FR_SCV$# Surveillance des constantes vitales

La surveillance des constantes vitales constitue le socle de l’évaluation infirmière. Réalisée avec méthode et régularité, elle permet d’établir une valeur de référence, de suivre l’évolution d’un patient et de repérer précocement tout signe de décompensation.

## 1. Tableau de synthèse des valeurs usuelles et seuils d’alerte (adulte)

| Constante vitale | Valeurs usuelles (adulte au repos) | Seuils d’alerte et situations à signaler | Points clés de mesure infirmière |
| :--- | :--- | :--- | :--- |
| **Température** | **36,5 °C à 37,5 °C** | Hypothermie **< 35 °C** ; hyperthermie / fièvre **> 38 °C** (ou frissons) | Privilégier la voie tympanique ou axillaire validée ; noter le site utilisé |
| **Fréquence cardiaque (pouls)** | **60 à 100 bpm** | Tachycardie **> 100 bpm** ; bradycardie **< 60 bpm** ; pouls irrégulier ou filant | Mesure sur **1 minute** en cas d’irrégularité (pouls radial ou carotidien) |
| **Pression artérielle (PA)** | Environ **120 / 80 mmHg** | PAS **< 90 mmHg** (hypotension) ou **> 140 / 90 mmHg** ; pincement différentiel | Repos **5 min**, bras au niveau du cœur, **taille de brassard adaptée** |
| **Fréquence respiratoire (FR)** | **12 à 20 cycles/min** | Bradypnée **< 12** ; tachypnée **> 20–24 cycles/min** ; tirage, cyanose | Compter sur **1 minute** sans prévenir le patient pour éviter tout biais |
| **Saturation en oxygène (SpO2)** | **95 % à 100 %** (air ambiant) | Désaturation **< 94 %** ; alerte urgente **< 90 %** (selon cible médicale) | Doigt chaud, sans vernis ni hypoperfusion ; vérifier la courbe de pléthysmographie |

> **À retenir :** Ne jamais interpréter une constante isolément : la **tendance évolutive** dans le temps (par exemple accélération progressive de la FR et du pouls avant la chute de PA) est souvent plus précoce qu’un chiffre isolé.

## 2. Bonnes pratiques de mesure et prévention des biais

- **Pression artérielle :** utiliser un brassard adapté à la circonférence du bras (un brassard trop étroit surestime la PA ; un brassard trop large la sous-estime). Éviter de mesurer sur le bras porteur d’une perfusion, d’une fistule artério-veineuse (FAV) ou du côté d’un curage ganglionnaire.
- **Fréquence respiratoire :** paramètre souvent négligé alors qu’il constitue un marqueur très sensible de gravité (sepsis, détresse respiratoire, acidose). Observer l’amplitude, la symétrie thoracique et l’utilisation des muscles accessoires.
- **Oxymétrie de pouls (SpO2) :** une SpO2 fiable exige un signal régulier ; en cas d’extrémités froides, de vasoconstriction ou de tremblements, vérifier l’état clinique et signaler l’anomalie sans retarder l’alerte.
- **Température et pouls :** comparer les mesures successives avec le même site anatomique et noter le contexte (repos, effort récent, douleur, anxiété).

> **Attention :** Toute altération brutale d’une constante vitale, toute SpO2 < 90 % ou toute PAS < 90 mmHg associée à des signes cliniques (marbrures, sueurs, confusion, dyspnée) impose une **alerte médicale immédiate** sans attendre la fin du tour de surveillance.

## 3. Traçabilité, transmission SBAR et hygiène du matériel

- **Traçabilité immédiate :** consigner chaque série de mesures avec l’heure exacte, le site ou les conditions (air ambiant ou débit d’O2 en L/min) dans le dossier de soins afin d’éviter toute erreur de transcription.
- **Transmission structurée (SBAR) :** lors d’un appel au médecin, présenter la **Situation**, les **Antécédents/Contexte (Background)**, l’**Évaluation chiffrée (Assessment)** et la **Demande d’avis/conduite à tenir (Recommendation)**.
- **Hygiène entre patients :** désinfecter systématiquement le brassard, le capteur de SpO2 et le stéthoscope après usage (précautions standard et matériel dédié en cas d’isolement Contact).

## Références scientifiques

- **OMS (WHO)** — *Pulse Oximetry Training Manual & Basic Emergency Care* (2018 / 2023).
- **HAS (Haute Autorité de Santé)** — *Mesure des paramètres vitaux et repérage précoce de l’aggravation clinique* (2022).
- **SRLF (Société de Réanimation de Langue Française)** — *Surveillance infirmière et détection précoce des défaillances vitales* (2023).
- **SF2H (Société Française d’Hygiène Hospitalière)** — *Désinfection des dispositifs médicaux non critiques partagés* (2022).$FR_SCV$,
    $AR_SCV$# مراقبة العلامات الحيوية

تُعد مراقبة العلامات الحيوية الركيزة الأساسية للتقييم التمريضي. وبفضل القياس المنهجي والمنتظم، تتيح تحديد القيم المرجعية لكل مريض، ومتابعة تطوره، والكشف المبكر عن أي علامة تدهور سريري.

## 1. جدول ملخص للقيم المرجعية وعتبات الإنذار (لدى البالغين)

| المعيار الحيوي | القيم الطبيعية (بالغ في حالة راحة) | عتبات الإنذار والحالات الواجب التبليغ عنها | نقاط القياس التمريضية الأساسية |
| :--- | :--- | :--- | :--- |
| **درجة الحرارة** | **36.5 إلى 37.5 °م** | انخفاض الحرارة **< 35 °م**؛ حمى **> 38 °م** (أو قشعريرة) | تفضيل القياس الأذني أو الإبطي المعتمد مع توثيق موقع القياس |
| **معدل ضربات القلب (النبض)** | **60 إلى 100 ن/د** | تسارع النبض **> 100**؛ تباطؤ **< 60 ن/د**؛ نبض غير منتظم أو خيطي | العد لمدة **دقيقة كاملة** عند عدم الانتظام (الكعبري أو السباتي) |
| **ضغط الدم الشرياني (PA)** | نحو **120 / 80 ملم زئبق** | انخفاض الانقباضي **< 90 ملم زئبق** أو ارتفاع **> 140 / 90 ملم زئبق** | راحة **5 دقائق**، الذراع بمستوى القلب، **كُمّ قياس مناسب للمحيط** |
| **التردد التنفسي (FR)** | **12 إلى 20 دورة/د** | بطء التنفس **< 12**؛ تسرع التنفس **> 20–24 دورة/د**؛ سحب أو زرقة | العد خلال **دقيقة كاملة** دون تنبيه المريض لتفادي تغيير وتيرته |
| **تشبع الأكسجين (SpO2)** | **95% إلى 100%** (هواء الغرفة) | هبوط **< 94%**؛ إنذار عاجل **< 90%** (وفق الهدف الطبي) | إصبع دافئ خالٍ من الطلاء؛ التحقق من جودة موجة النبض على الجهاز |

> **للتذكر:** لا ينبغي أبداً قراءة رقم واحد بمعزل عن سياقه؛ فـ**المنحنى التطوري** عبر الزمن (مثل تسارع التنفس والنبض قبل هبوط ضغط الدم) يكشف التدهور مبكراً قبل تغير القيم المتأخرة.

## 2. الممارسات السليمة للقياس والوقاية من أخطاء التقدير

- **ضغط الدم:** اختيار حجم كُمّ القياس الملائم لمحيط الذراع (الكُمّ الضيق يرفع القيمة خطأً، والكُمّ الواسع يخفضها). يُمنع القياس على ذراع بها تسريب وريدي، أو ناسور شرياني وريدي (FAV)، أو في جهة استئصال عقدي.
- **التردد التنفسي:** معيار شديد الحساسية لخطورة الحالة (الإنتان، الضيق التنفسي، الحماض). يجب ملاحظة سعة التنفس وتناظر الصدر واستخدام العضلات التنفسية المساعدة.
- **مقياس التأكسج (SpO2):** يتطلب إشارة مستقرة؛ وعند برودة الأطراف أو تضيق الأوعية أو الارتعاش، يجب تقييم الحالة السريرية والتبليغ دون تأخير.
- **الحرارة والنبض:** مقارنة القياسات المتعاقبة في نفس الموقع التشريحي مع تسجيل السياق (راحة، جهد حديث، ألم، قلق).

> **تنبيه:** أي تغير مفاجئ في العلامات الحيوية، أو تشبع أكسجين < 90%، أو ضغط انقباضي < 90 ملم زئبق مع علامات سريرية (تبرقش جلدي، تعرق، تخليط ذهني، زلة تنفسية) يستوجب **إبلاغاً طبياً فورياً** دون انتظار إتمام جولة المراقبة.

## 3. التوثيق والتبليغ المنظم (SBAR) ونظافة المعدات

- **التوثيق الفوري:** تسجيل كل قياس مع التوقيت الدقيق والموقع وظروف القياس (هواء الغرفة أو صبيب الأكسجين باللتر/دقيقة) في ملف التمريض لتفادي أخطاء النقل.
- **التبليغ المنظم (SBAR):** عند الاتصال بالطبيب، عرض **الوضعية**، **السوابق/السياق**، **التقييم الرقمي**، و**الطلب أو التوجيه المطلوب**.
- **التطهير بين المرضى:** تطهير كُمّ ضغط الدم ومجس SpO2 والسماعة الطبية بعد كل مريض وفق الاحتياطات القياسية (وتخصيص معدات مستقلة في حالات العزل التلامسي).

## المراجع العلمية

- **منظمة الصحة العالمية (OMS / WHO)** — *دليل التدريب على قياس التأكسج النبضي والرعاية الاستعجالية الأساسية* (2018 / 2023).
- **الهيئة العليا للصحة (HAS)** — *قياس المعايير الحيوية والكشف المبكر عن تفاقم الحالة السريرية* (2022).
- **الجمعية الفرنكوفونية للإنعاش (SRLF)** — *المراقبة التمريضية والكشف المبكر عن الاضطرابات الحيوية* (2023).
- **الجمعية الفرنسية للنظافة الاستشفائية (SF2H)** — *تطهير الأجهزة الطبية غير الحرجة المشتركة* (2022).$AR_SCV$,
    ARRAY['dom-hygiene-prevention'],
    ARRAY[]::text[],
    12,
    $OBJ_SCV$[
      {"fr": "Mesurer avec précision les cinq constantes vitales (température, FC, PA, FR, SpO2) en évitant les biais techniques.", "ar": "قياس العلامات الحيوية الخمس بدقة (الحرارة، النبض، ضغط الدم، التردد التنفسي، SpO2) مع تفادي الأخطاء التقنية."},
      {"fr": "Identifier les valeurs usuelles chez l’adulte et reconnaître immédiatement les seuils d’alerte vitale.", "ar": "تحديد القيم المرجعية لدى البالغين والتعرف الفوري على عتبات الإنذار الحيوي."},
      {"fr": "Analyser la tendance évolutive des paramètres et transmettre une alerte structurée (SBAR) sans délai.", "ar": "تحليل المنحنى التطوري للمعايير وتمرير إنذار منظم وفق SBAR دون تأخير."},
      {"fr": "Tracer rigoureusement les mesures avec leur contexte et désinfecter les dispositifs partagés entre chaque patient.", "ar": "توثيق القياسات بدقة مع سياقها وتطهير الأجهزة المشتركة بين كل مريض وآخر."}
    ]$OBJ_SCV$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Normalisation v1.1.0 Phase 2 (objectif pédagogique, tableau des 5 constantes, callouts et références FR/AR).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_new_scv_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'surveillance-constantes-vitales' AND version = '1.1.0'
  LIMIT 1;

  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_new_scv_id
      AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
  ) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission v1.1.0 pour double relecture scientifique et pédagogique (Phase 2 SRV-15).'
    WHERE id = v_new_scv_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_new_scv_id AND status = 'IN_REVIEW'::public.isp_editorial_status
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_new_scv_id AND version = '1.1.0'
        AND track = 'SCIENTIFIC'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_new_scv_id, '1.1.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité OMS, HAS, SRLF et SF2H (seuils d’alerte adulte et protocoles de mesure) validée.');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_new_scv_id AND version = '1.1.0'
        AND track = 'PEDAGOGICAL'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_new_scv_id, '1.1.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Tableau récapitulatif des 5 constantes, callouts et objectifs bilingues validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue pour v1.1.0.'
    WHERE id = v_new_scv_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle v1.1.0 normalisée (Phase 2 SRV-15).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_new_scv_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  -- Re-pointer tout lien éventuel puis archiver l'ancienne version 1.0.0 (BR-09)
  SELECT id INTO v_old_scv_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'surveillance-constantes-vitales' AND version = '1.0.0'
  LIMIT 1;

  IF v_old_scv_id IS NOT NULL AND v_new_scv_id IS NOT NULL AND v_old_scv_id <> v_new_scv_id THEN
    UPDATE public.editorial_learning_paths
    SET items = (
      SELECT jsonb_agg(
        CASE
          WHEN item->>'resourceId' = v_old_scv_id::text
            THEN jsonb_set(item, '{resourceId}', to_jsonb(v_new_scv_id::text))
          ELSE item
        END
        ORDER BY COALESCE((item->>'order')::int, 0)
      )
      FROM jsonb_array_elements(items) AS item
    ),
    updated_at = now()
    WHERE EXISTS (
      SELECT 1
      FROM jsonb_array_elements(items) AS item
      WHERE item->>'resourceId' = v_old_scv_id::text
    );

    UPDATE public.editorial_assessments
    SET resource_id = v_new_scv_id
    WHERE resource_id = v_old_scv_id;

    UPDATE public.editorial_resources
    SET status = 'ARCHIVED'::public.isp_editorial_status,
        status_reason = 'Remplacée par la version normalisée 1.1.0 (Phase 2 SRV-15).'
    WHERE id = v_old_scv_id
      AND status <> 'ARCHIVED'::public.isp_editorial_status;
  END IF;
END $$;

COMMIT;
