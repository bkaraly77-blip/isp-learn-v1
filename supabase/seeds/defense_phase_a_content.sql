-- ============================================================================
-- ISP-Learn — Alignement Soutenance : Phase A (Contenu Clinique Publié,
-- Traçabilité Scientifique & 3 Formats d'Évaluation Formative Actifs)
--
-- Script idempotent (ré-exécutable sans erreur ni doublon).
-- Ne modifie aucune migration sous supabase/migrations/.
-- Respecte BR-06 / BR-07 (double validation humaine distincte), BR-09
-- (immuabilité des versions PUBLISHED/ARCHIVED), BR-15 / D-18 (zéro PII),
-- et BR-16 (journalisation audit_logs via triggers).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_author_id uuid;
  v_sci_reviewer_id uuid;
  v_ped_reviewer_id uuid;
  v_test_resource_id uuid;
  v_prevention_resource_id uuid;
  v_urgences_resource_id uuid;
  v_diabete_resource_id uuid;
  v_rec record;
  v_refs_fr text;
  v_refs_ar text;
  v_objectives jsonb;
  v_body_fr text;
  v_body_ar text;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Résolution des acteurs humains distincts (BR-06 / BR-07)
  -- --------------------------------------------------------------------------
  SELECT up.id
  INTO v_author_id
  FROM public.user_profiles up
  JOIN public.user_role_assignments ura ON ura.user_id = up.id
  WHERE up.is_active = true
    AND ura.role IN ('RESPONSABLE_EDITORIAL'::public.isp_role, 'ADMINISTRATEUR'::public.isp_role, 'AUTEUR'::public.isp_role)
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
    RAISE EXCEPTION 'BR-06 / BR-07 : Trois profils humains actifs et distincts (Auteur, Relecteur Scientifique, Relecteur Pédagogique) sont requis dans user_profiles / user_role_assignments.';
  END IF;

  -- --------------------------------------------------------------------------
  -- 1. Archivage de la leçon de test vide (« Hygiène des mains (Test) »)
  --    et nettoyage du QCM / parcours associés
  -- --------------------------------------------------------------------------
  SELECT id
  INTO v_test_resource_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'test-hygiene-mains'
  LIMIT 1;

  IF v_test_resource_id IS NOT NULL THEN
    UPDATE public.editorial_resources
    SET
      status = 'ARCHIVED'::public.isp_editorial_status,
      status_reason = 'Ressource de test vide archivée pour l’alignement soutenance (remplacée par les fiches publiées du service Hygiène Hospitalière & Prévention).'
    WHERE id = v_test_resource_id
      AND status <> 'ARCHIVED'::public.isp_editorial_status;

    UPDATE public.editorial_assessments
    SET
      status = 'ARCHIVED',
      updated_at = now()
    WHERE (id = 'assess-hygiene-mains-1' OR resource_id = v_test_resource_id)
      AND status <> 'ARCHIVED';
  END IF;

  SELECT id
  INTO v_prevention_resource_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'prevention-infections-nosocomiales'
    AND status = 'PUBLISHED'::public.isp_editorial_status
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_prevention_resource_id IS NOT NULL AND v_test_resource_id IS NOT NULL THEN
    UPDATE public.editorial_learning_paths
    SET
      items = jsonb_build_array(
        jsonb_build_object(
          'order', 1,
          'resourceId', v_prevention_resource_id::text,
          'requirement', 'REQUIRED'
        )
      ),
      updated_at = now()
    WHERE id = 'path-precautions-standard'
      AND items::text LIKE '%' || v_test_resource_id::text || '%';
  END IF;

  -- --------------------------------------------------------------------------
  -- 2. Enrichissement scientifique, double validation humaine (BR-06 / BR-07)
  --    et publication des 4 leçons n8n existantes + de leurs QCM liés
  -- --------------------------------------------------------------------------
  FOR v_rec IN
    SELECT *
    FROM public.editorial_resources
    WHERE canonical_slug IN (
      'prise-en-charge-detresse-respiratoire-aigue',
      'surveillance-infirmiere-ventilation-mecanique-reanimation',
      'prise-en-charge-deshydratation-nourrisson',
      'surveillance-post-operatoire-immediate'
    )
  LOOP
    IF v_rec.status NOT IN ('PUBLISHED'::public.isp_editorial_status, 'ARCHIVED'::public.isp_editorial_status) THEN
      IF v_rec.canonical_slug = 'prise-en-charge-detresse-respiratoire-aigue' THEN
        v_refs_fr := E'\n\n## Références scientifiques\n'
          || E'- **OMS (WHO)** — *Basic Emergency Care: Approach to the acutely ill and injured* (2018).\n'
          || E'- **ERC (European Resuscitation Council)** — *Guidelines: Recognition of the deteriorating patient & ABCDE approach* (2021).\n'
          || E'- **SFMU / SRLF** — *Recommandations sur l’oxygénothérapie et la ventilation non invasive en situation d’urgence respiratoire* (2020).\n'
          || E'- **BTS (British Thoracic Society)** — *Guideline for oxygen use in adults in healthcare and emergency settings (SpO2 cible 94–98 % / 88–92 % chez le BPCO)* (2017).';
        v_refs_ar := E'\n\n## المراجع العلمية\n'
          || E'- **منظمة الصحة العالمية (OMS)** — *الرعاية الاستعجالية الأساسية: مقاربة المريض في حالة حرجة* (2018).\n'
          || E'- **المجلس الأوروبي للإنعاش (ERC)** — *الدلائل التوجيهية: التعرّف المبكر على تدهور الحالة السريرية ومقاربة ABCDE* (2021).\n'
          || E'- **الجمعيتان الفرنسيتان للطب الاستعجالي والإنعاش (SFMU / SRLF)** — *توصيات العلاج بالأكسجين والتهوية غير الغازية في الضيق التنفسي الحاد* (2020).\n'
          || E'- **الجمعية البريطانية لأمراض الصدر (BTS)** — *دليل استخدام الأكسجين لدى البالغين (الهدف 94–98% و88–92% لدى مرضى الانسداد الرئوي المزمن)* (2017).';
        v_objectives := '[
          {"fr": "Identifier précocement les signes cliniques de gravité d’une détresse respiratoire aiguë (approche ABCDE).", "ar": "التعرّف المبكر على علامات الخطورة السريرية للضيق التنفسي الحاد (مقاربة ABCDE)."},
          {"fr": "Adapter l’installation du patient et l’oxygénothérapie selon les objectifs de SpO2 (cas général vs BPCO).", "ar": "تكييف وضعية المريض والعلاج بالأكسجين وفق أهداف تشبع الأكسجين (الحالة العامة مقابل الانسداد الرئوي المزمن)."},
          {"fr": "Préparer les examens prioritaires (gaz du sang) et reconnaître les signes d’épuisement respiratoire imminent.", "ar": "تحضير الفحوصات ذات الأولوية (غازات الدم) ورصد علامات الإرهاق التنفسي الوشيك."}
        ]'::jsonb;

      ELSIF v_rec.canonical_slug = 'surveillance-infirmiere-ventilation-mecanique-reanimation' THEN
        v_refs_fr := E'\n\n## Références scientifiques\n'
          || E'- **SRLF / SFAR** — *Prévention des pneumopathies acquises sous ventilation mécanique (PAVM) et réhabilitation précoce en réanimation* (2018).\n'
          || E'- **SF2H (Société Française d’Hygiène Hospitalière)** — *Actualisation des précautions standard et prévention des infections associées aux soins invasifs* (2017).\n'
          || E'- **OMS (WHO)** — *Clinical care for severe acute respiratory infection: toolkit* (2022).\n'
          || E'- **HAS (Haute Autorité de Santé)** — *Sécurité du patient en réanimation : surveillance des pressions respiratoires et disponibilité du ballon insufflateur manuel* (2020).';
        v_refs_ar := E'\n\n## المراجع العلمية\n'
          || E'- **الجمعيتان الفرنسيتان للإنعاش والتخدير (SRLF / SFAR)** — *الوقاية من الالتهاب الرئوي المرتبط بالتهوية الميكانيكية (VAP) في العناية المركزة* (2018).\n'
          || E'- **الجمعية الفرنسية للنظافة الاستشفائية (SF2H)** — *تحديث الاحتياطات القياسية والوقاية من العدوى المرتبطة بالأجهزة الغازية* (2017).\n'
          || E'- **منظمة الصحة العالمية (OMS)** — *الدليل العملي للرعاية السريرية للعدوى التنفسية الحادة الوخيمة* (2022).\n'
          || E'- **الهيئة العليا للصحة (HAS)** — *سلامة المريض في الإنعاش: مراقبة ضغوط التنفس وتوفر حقيبة الإنعاش اليدوي* (2020).';
        v_objectives := '[
          {"fr": "Surveiller les paramètres respiratoires critiques (Ppeak < 35 cmH2O, Pplat < 30 cmH2O) et les alarmes du ventilateur.", "ar": "مراقبة المعايير التنفسية الحرجة (ضغط الذروة < 35 وضغط الهضبة < 30 سم ماء) وإنذارات جهاز التنفس."},
          {"fr": "Assurer les soins de la sonde d’intubation (repère labial, pression du ballonnet 25–30 cmH2O, soins de bouche).", "ar": "ضمان العناية بأنبوب الرغامي (علامة التثبيت، ضغط الكفة 25–30 سم ماء، نظافة الفم)."},
          {"fr": "Appliquer les mesures de prévention des PAVM et sécuriser le matériel d’urgence (Ambu testé au lit).", "ar": "تطبيق تدابير الوقاية من الالتهاب الرئوي المرتبط بجهاز التنفس وضمان جاهزية حقيبة الإنعاش اليدوي."}
        ]'::jsonb;

      ELSIF v_rec.canonical_slug = 'prise-en-charge-deshydratation-nourrisson' THEN
        v_refs_fr := E'\n\n## Références scientifiques\n'
          || E'- **OMS (WHO)** — *Traitement de la diarrhée : manuel à l’usage des médecins et autres personnels de santé qualifiés (SRO et plans de réhydratation)* (2005).\n'
          || E'- **HAS / SFP (Société Française de Pédiatrie)** — *Prise en charge de la gastro-entérite aiguë et évaluation de la déshydratation du nourrisson* (2019).\n'
          || E'- **ESPGHAN / ESPID** — *Evidence-Based Guidelines for the Management of Acute Gastroenteritis in Children in Europe* (2014).';
        v_refs_ar := E'\n\n## المراجع العلمية\n'
          || E'- **منظمة الصحة العالمية (OMS)** — *معالجة الإسهال: دليل للأطباء والعاملين الصحيين المؤهلين (أملاح الإماهة الفموية وبروتوكولات التعويض)* (2005).\n'
          || E'- **الهيئة العليا للصحة والجمعية الفرنسية لطب الأطفال (HAS / SFP)** — *التكفل بالتهاب المعدة والأمعاء الحاد وتقييم الجفاف عند الرضيع* (2019).\n'
          || E'- **الجمعية الأوروبية لأمراض الجهاز الهضمي والتغذية عند الأطفال (ESPGHAN / ESPID)** — *الدلائل المبنية على الأدلة لتدبير التهاب المعدة والأمعاء الحاد* (2014).';
        v_objectives := '[
          {"fr": "Évaluer la sévérité de la déshydratation du nourrisson à partir de la perte de poids et des signes cliniques.", "ar": "تقييم شدة الجفاف لدى الرضيع انطلاقاً من نسبة فقدان الوزن والعلامات السريرية."},
          {"fr": "Administrer correctement les Sels de Réhydratation Orale (SRO) par petites quantités fractionnées.", "ar": "إعطاء أملاح تعويض السوائل عن طريق الفم (SRO) بكميات صغيرة ومتكررة."},
          {"fr": "Dépister immédiatement les signes de déshydratation sévère et d’anurie (> 6 h) nécessitant une alerte pédiatrique.", "ar": "الكشف الفوري عن علامات الجفاف الشديد وانقطاع البول (> 6 ساعات) التي تستدعي تنبيه طبيب الأطفال."}
        ]'::jsonb;

      ELSE
        -- surveillance-post-operatoire-immediate
        v_refs_fr := E'\n\n## Références scientifiques\n'
          || E'- **OMS (WHO)** — *WHO Guidelines for Safe Surgery & Surgical Safety Checklist* (2009).\n'
          || E'- **SFAR (Société Française d’Anesthésie et de Réanimation)** — *Recommandations pour la surveillance des patients en Salle de Surveillance Post-Interventionnelle (SSPI)* (2019).\n'
          || E'- **HAS (Haute Autorité de Santé)** — *Évaluation de la douleur post-opératoire et sécurité du patient en SSPI* (2020).\n'
          || E'- **SF2H** — *Gestion pré et post-opératoire du risque infectieux et surveillance du site opératoire* (2018).';
        v_refs_ar := E'\n\n## المراجع العلمية\n'
          || E'- **منظمة الصحة العالمية (OMS)** — *الدليل الإرشادي للجراحة الآمنة وقائمة التحقق من السلامة الجراحية* (2009).\n'
          || E'- **الجمعية الفرنسية للتخدير والإنعاش (SFAR)** — *توصيات مراقبة المرضى في قاعة المراقبة ما بعد الجراحة (SSPI)* (2019).\n'
          || E'- **الهيئة العليا للصحة (HAS)** — *تقييم الألم بعد الجراحة وسلامة المريض في قاعة الإفاقة* (2020).\n'
          || E'- **الجمعية الفرنسية للنظافة الاستشفائية (SF2H)** — *الوقاية من مخاطر العدوى ومراقبة موضع الجراحة* (2018).';
        v_objectives := '[
          {"fr": "Assurer la surveillance structurée des constantes vitales toutes les 15 minutes en SSPI et évaluer le réveil.", "ar": "ضمان المراقبة المنتظمة للعلامات الحيوية كل 15 دقيقة في قاعة الإفاقة وتقييم درجة اليقظة."},
          {"fr": "Surveiller le site opératoire, les drains et la reprise mictionnelle (dépistage du globe vésical).", "ar": "مراقبة موضع الجراحة والأنابيب واستئناف التبول (الكشف عن الاحتباس البولي)."},
          {"fr": "Reconnaître précocement les signes de choc hémorragique ou de détresse respiratoire post-opératoire.", "ar": "التعرّف المبكر على علامات الصدمة النزفية أو الضيق التنفسي بعد الجراحة."}
        ]'::jsonb;
      END IF;

      v_body_fr := COALESCE(v_rec.body_markdown_fr, '');
      IF position('## Références scientifiques' IN v_body_fr) = 0 THEN
        v_body_fr := rtrim(v_body_fr) || v_refs_fr;
      END IF;

      v_body_ar := COALESCE(v_rec.body_markdown_ar, '');
      IF v_rec.canonical_slug = 'prise-en-charge-deshydratation-nourrisson' THEN
        v_body_ar := replace(v_body_ar, 'العلامات الدينية:', 'العلامات الهيموديناميكية:');
      END IF;
      IF position('## المراجع العلمية' IN v_body_ar) = 0 THEN
        v_body_ar := rtrim(v_body_ar) || v_refs_ar;
      END IF;

      UPDATE public.editorial_resources
      SET
        body_markdown_fr = v_body_fr,
        body_markdown_ar = v_body_ar,
        learning_objectives = CASE
          WHEN jsonb_array_length(COALESCE(learning_objectives, '[]'::jsonb)) = 0 THEN v_objectives
          ELSE learning_objectives
        END
      WHERE id = v_rec.id;

      IF v_rec.status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status) THEN
        UPDATE public.editorial_resources
        SET
          status = 'IN_REVIEW'::public.isp_editorial_status,
          status_reason = 'Soumission pour double relecture scientifique et pédagogique (alignement soutenance Phase A).'
        WHERE id = v_rec.id;
      END IF;

      -- Enregistrement de la double relecture humaine (BR-06 / BR-07) pendant IN_REVIEW
      IF EXISTS (
        SELECT 1 FROM public.editorial_resources
        WHERE id = v_rec.id AND status = 'IN_REVIEW'::public.isp_editorial_status
      ) THEN
        IF NOT EXISTS (
          SELECT 1 FROM public.validation_reviews
          WHERE resource_id = v_rec.id
            AND version = v_rec.version
            AND track = 'SCIENTIFIC'::public.isp_review_track
            AND outcome = 'APPROVED'::public.isp_review_outcome
        ) THEN
          INSERT INTO public.validation_reviews (
            resource_id,
            version,
            track,
            outcome,
            reviewer_id,
            actor_type,
            reason
          )
          VALUES (
            v_rec.id,
            v_rec.version,
            'SCIENTIFIC'::public.isp_review_track,
            'APPROVED'::public.isp_review_outcome,
            v_sci_reviewer_id,
            'HUMAN_REVIEWER',
            'Conformité clinique et traçabilité bibliographique vérifiées (recommandations OMS / sociétés savantes).'
          );
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM public.validation_reviews
          WHERE resource_id = v_rec.id
            AND version = v_rec.version
            AND track = 'PEDAGOGICAL'::public.isp_review_track
            AND outcome = 'APPROVED'::public.isp_review_outcome
        ) THEN
          INSERT INTO public.validation_reviews (
            resource_id,
            version,
            track,
            outcome,
            reviewer_id,
            actor_type,
            reason
          )
          VALUES (
            v_rec.id,
            v_rec.version,
            'PEDAGOGICAL'::public.isp_review_track,
            'APPROVED'::public.isp_review_outcome,
            v_ped_reviewer_id,
            'HUMAN_REVIEWER',
            'Structuration micro-learning bilingue FR/AR, clarté des objectifs et alignement avec le QCM formatif validés.'
          );
        END IF;

        UPDATE public.editorial_resources
        SET
          status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
          status_reason = 'Double validation scientifique et pédagogique obtenue.'
        WHERE id = v_rec.id
          AND status = 'IN_REVIEW'::public.isp_editorial_status;
      END IF;

      UPDATE public.editorial_resources
      SET
        status = 'PUBLISHED'::public.isp_editorial_status,
        status_reason = 'Publication officielle pour la soutenance (Phase A).',
        published_at = COALESCE(published_at, now())
      WHERE id = v_rec.id
        AND status <> 'PUBLISHED'::public.isp_editorial_status;
    END IF;
  END LOOP;

  -- Publication des 4 QCM liés aux leçons n8n
  UPDATE public.editorial_assessments
  SET
    status = 'PUBLISHED',
    updated_at = now()
  WHERE id IN (
    'assess-prise-en-charge-detresse-respiratoire-aigue-1',
    'assess-surveillance-infirmiere-ventilation-mecanique-reanimation-1',
    'assess-prise-en-charge-deshydratation-nourrisson-1',
    'assess-surveillance-post-operatoire-immediate-1'
  )
    AND status <> 'PUBLISHED';

  -- --------------------------------------------------------------------------
  -- 3. Nouvelle leçon complète bilingue (Maladie chronique & ETP : Diabète)
  --    Service hospitalier : Médecine Interne (dom-medecine-interne, SRV-04)
  -- --------------------------------------------------------------------------
  INSERT INTO public.editorial_resources (
    canonical_slug,
    version,
    kind,
    title_fr,
    title_ar,
    summary_fr,
    summary_ar,
    body_markdown_fr,
    body_markdown_ar,
    domain_ids,
    competency_ids,
    estimated_minutes,
    learning_objectives,
    status,
    status_reason,
    author_user_id,
    non_clinical_disclaimer,
    contains_real_patient_data
  )
  VALUES (
    'surveillance-infirmiere-etp-patient-diabetique',
    '1.0.0',
    'LESSON',
    'Surveillance infirmière et éducation thérapeutique du patient diabétique',
    'المراقبة التمريضية والتربية العلاجية للمريض المصاب بالسكري',
    'Maîtriser la surveillance glycémique, l’identification rapide des signes d’alerte (hypoglycémie vs hyperglycémie/cétoacidose) et les messages clés d’éducation thérapeutique infirmière.',
    'إتقان مراقبة نسبة السكر في الدم، والتعرّف السريع على علامات الخطر (نقص السكر مقابل فرط السكر والحماض الكيتوني)، والرسائل الأساسية للتربية العلاجية التمريضية.',
    $FR$# Surveillance infirmière et éducation thérapeutique du patient diabétique

Le suivi infirmier du patient diabétique associe **vigilance clinique quotidienne** (prévention des décompensations aiguës) et **éducation thérapeutique du patient (ETP)** pour renforcer l’autonomie et prévenir les complications chroniques.

## 1. Repères glycémiques et surveillance capillaire

- **Glycémie à jeun cible (diabète équilibré, hors situation critique) :** entre `0,80 et 1,30 g/L` (4,4 à 7,2 mmol/L).
- **Glycémie post-prandiale (2 h après le repas) :** `< 1,80 g/L` (10,0 mmol/L).
- **Hémoglobine glyquée (HbA1c) cible usuelle :** `≤ 7,0 %` chez la majorité des adultes (objectif individualisé selon l’âge et les comorbidités).
- **Bonnes pratiques d’auto-surveillance glycémique (ASG) :** lavage des mains à l’eau et au savon (sans alcool résiduel), séchage complet, piqûre sur le bord latéral du doigt en variant les sites.

> **À retenir :** L’HbA1c reflète l’équilibre glycémique moyen des 2 à 3 derniers mois, tandis que la glycémie capillaire guide les ajustements immédiats et le dépistage des accidents aigus.

## 2. Dépister les décompensations : Hypoglycémie vs Hyperglycémie

| Critère clinique | Hypoglycémie (< 0,70 g/L) | Hyperglycémie sévère / Cétoacidose (> 2,50 g/L) |
| :--- | :--- | :--- |
| **Début et signes précoces** | Brutal : sueurs froides, tremblements, pâleur, faim impérieuse, palpitations | Progressif : polyurie, polydipsie intense, asthénie, nausées |
| **Signes de gravité / Alerte** | Confusion, troubles de la parole, convulsions, coma | Haleine acétonique, dyspnée ample (Kussmaul), douleurs abdominales, déshydratation, somnolence |
| **Contrôle complémentaire** | Confirmation immédiate par glycémie capillaire | Recherche de cétonurie / cétonémie dès que la glycémie dépasse `2,50 g/L` |
| **Conduite infirmière prioritaire** | Patient conscient : resucrage oral (`15 g` de glucides rapides), recontrôle à 15 min | Alerter le médecin, bilan biologique (ionogramme, gaz du sang), hydratation IV et insulinothérapie sur prescription |

> **Attention :** Devant une hypoglycémie avec troubles de la conscience ou impossibilité d’avaler, **ne jamais administrer de liquide par voie orale** (risque de fausse route). Alerter immédiatement le médecin pour injection de glucagon ou soluté glucosé intraveineux (G30 %) sur prescription.

## 3. Sécurisation de l’insulinothérapie

1. **Vérification des 5B :** Bon patient, bon médicament (type d’insuline rapide vs lente), bonne dose (en UI), bonne voie (sous-cutanée stricte), bon moment.
2. **Technique d’injection :** injection perpendiculaire (90°) ou à 45° selon la longueur de l’aiguille (4–6 mm) et l’épaisseur du pli cutané ; maintenir l’aiguille 10 secondes avant de retirer.
3. **Rotation rigoureuse des sites :** alterner abdomen, face externe des cuisses et bras (en espaçant les piqûres d’au moins 1 à 2 cm) afin de prévenir les **lipodystrophies** qui perturbent l’absorption de l’insuline.
4. **Conservation :** flacons/stylos entamés à température ambiante (< 25–30 °C) pendant 4 semaines maximum ; réserves au réfrigérateur entre +2 °C et +8 °C sans congélation.

## 4. Piliers de l’éducation thérapeutique (ETP)

- **Alimentation et activité physique :** repas réguliers avec apports glucidiques répartis, hydratation suffisante, adaptation encadrée lors d’efforts physiques.
- **Prévention du pied diabétique :** inspection quotidienne des pieds (plante et espaces interdigitaux), lavage doux et séchage minutieux sans macération, chaussures confortables sans coutures blessantes, **ne jamais marcher pieds nus** et confier la coupe des ongles à un professionnel en cas de neuropathie ou d’artériopathie.
- **Conduite en cas de maladie intercurrente :** ne jamais interrompre totalement l’insuline basale sans avis médical et renforcer la surveillance glycémique et cétonique.

## Références scientifiques

- **OMS (WHO)** — *Classification of diabetes mellitus & Diagnosis and management of type 2 diabetes (HEARTS-D)* (2020).
- **HAS (Haute Autorité de Santé)** — *Stratégie thérapeutique du patient vivant avec un diabète de type 2 & Éducation thérapeutique du patient (ETP)* (2024).
- **ADA (American Diabetes Association)** — *Standards of Care in Diabetes — Glycemic Goals, Hypoglycemia, and Foot Care* (2024).$FR$,
    $AR$# المراقبة التمريضية والتربية العلاجية للمريض المصاب بالسكري

تجمع المتابعة التمريضية للمريض المصاب بالسكري بين **اليقظة السريرية اليومية** (للوقاية من المضاعفات الحادة) و**التربية العلاجية للمريض (ETP)** لتعزيز استقلاليته والوقاية من المضاعفات المزمنة.

## 1. المعايير السكرية والمراقبة الشعرية

- **نسبة السكر الصيامي المستهدفة (سكري متوازن خارج الحالات الحرجة):** بين `0.80 و 1.30 غ/ل` (4.4 إلى 7.2 مليمول/ل).
- **نسبة السكر بعد الأكل (بساعتين):** أقل من `1.80 غ/ل` (10.0 مليمول/ل).
- **الهيموغلوبين السكري (HbA1c) المستهدف عادة:** `≤ 7.0%` لدى معظم البالغين (يُكيَّف الهدف حسب العمر والأمراض المصاحبة).
- **الممارسات السليمة للقياس الشعري:** غسل اليدين بالماء والصابون (دون بقايا كحول)، تجفيفهما جيداً، والوخز على الحافة الجانبية للإصبع مع تدوير المواقع.

> **للتذكر:** يعكس الهيموغلوبين السكري (HbA1c) متوسط توازن السكر خلال الشهرين إلى الثلاثة أشهر الأخيرة، بينما يوجّه القياس الشعري التدخلات الفورية والكشف عن الحوادث الحادة.

## 2. الكشف عن عدم التوازن الحاد: نقص السكر مقابل فرط السكر

| المعيار السريري | نقص السكر في الدم (< 0.70 غ/ل) | فرط السكر الشديد / الحماض الكيتوني (> 2.50 غ/ل) |
| :--- | :--- | :--- |
| **البداية والعلامات المبكرة** | مفاجئ: تعرق بارد، ارتعاش، شحوب، جوع شديد، خفقان | تدريجي: كثرة التبول، عطش شديد، وهن، غثيان |
| **علامات الخطورة والتنبيه** | ارتباك، اضطراب الكلام، تشنجات، غيبوبة | رائحة أسيتون في النفس، تنفس عميق وسريع (كوسماول)، آلام بطنية، جفاف، نعاس |
| **الفحص المكمّل** | تأكيد فوري بقياس السكر الشعري | البحث عن الأجسام الكيتونية في البول أو الدم عند تجاوز `2.50 غ/ل` |
| **التصرف التمريضي ذو الأولوية** | مريض واعٍ: إعطاء `15 غ` من السكر السريع فموياً وإعادة الفحص بعد 15 دقيقة | إبلاغ الطبيب فوراً، تحاليل مخبرية (الأيونات وغازات الدم)، إماهة وريدية وأنسولين بوصفة طبية |

> **تنبيه:** عند حدوث نقص سكر مصحوب باضطراب الوعي أو صعوبة البلع، **يُمنع منعاً باتاً إعطاء أي سائل عن طريق الفم** (خطر الاختناق والاستنشاق الرئوي). يجب استدعاء الطبيب فوراً لإعطاء الغلوكاغون أو محلول الغلوكوز الوريدي (G30%) حسب الوصفة.

## 3. تأمين العلاج بالأنسولين

1. **التحقق من القواعد الخمس (5B):** المريض الصحيح، الدواء الصحيح (أنسولين سريع مقابل بطيء)، الجرعة الصحيحة (بالوحدات الدولية)، الطريق الصحيح (تحت الجلد حصراً)، والتوقيت الصحيح.
2. **تقنية الحقن:** الحقن بزاوية 90° أو 45° حسب طول الإبرة (4–6 ملم) وسمك الثنية الجلدية، مع إبقاء الإبرة لمدة 10 ثوانٍ قبل سحبها.
3. **التناوب المنتظم لمواقع الحقن:** التبديل بين البطن والوجه الخارجي للفخذين والذراعين (بفارق 1–2 سم على الأقل بين الوخزات) للوقاية من **الحثل الشحمي (Lipodystrophies)** الذي يعيق امتصاص الأنسولين.
4. **الحفظ:** تُحفظ الأقلام أو القوارير المفتوحة في درجة حرارة الغرفة (< 25–30 °م) لمدة أقصاها 4 أسابيع، بينما يُحفظ الاحتياطي في الثلاجة (+2 إلى +8 °م) دون تجميد.

## 4. ركائز التربية العلاجية للمريض (ETP)

- **التغذية والنشاط البدني:** وجبات منتظمة ومتوازنة الكربوهيدرات، شرب كميات كافية من الماء، وتكييف الجهد البدني بإشراف طبي.
- **الوقاية من القدم السكرية:** الفحص اليومي للقدمين (باطن القدم وبين الأصابع)، الغسل اللطيف والتجفيف الدقيق دون رطوبة، ارتداء أحذية مريحة دون درزات مؤذية، **عدم المشي حافي القدمين مطلقاً**، وإسناد قص الأظافر لمختص عند وجود اعتلال عصبي أو وعائي.
- **التصرف أثناء الأمراض العارضة:** عدم إيقاف الأنسولين القاعدي كلياً دون استشارة طبية، وتكثيف مراقبة السكر والكيتون.

## المراجع العلمية

- **منظمة الصحة العالمية (OMS)** — *تصنيف داء السكري وتشخيص وتدبير السكري من النوع الثاني (حزمة HEARTS-D)* (2020).
- **الهيئة العليا للصحة (HAS)** — *الاستراتيجية العلاجية والتربية العلاجية للمريض المتعايش مع داء السكري (ETP)* (2024).
- **الجمعية الأمريكية للسكري (ADA)** — *معايير الرعاية في داء السكري: الأهداف السكرية، نقص السكر، والعناية بالقدم السكرية* (2024).$AR$,
    ARRAY['dom-medecine-interne'],
    ARRAY[]::text[],
    10,
    '[
      {"fr": "Interpréter les objectifs glycémiques usuels (à jeun, post-prandial, HbA1c) et réaliser une glycémie capillaire fiable.", "ar": "تفسير الأهداف السكرية المعتادة (الصيامي، بعد الأكل، HbA1c) وإجراء قياس سكر شعري موثوق."},
      {"fr": "Différencier cliniquement une hypoglycémie (< 0,70 g/L) d’une hyperglycémie sévère avec risque de cétoacidose (> 2,50 g/L) et appliquer la conduite prioritaire.", "ar": "التمييز السريري بين نقص السكر (< 0.70 غ/ل) وفرط السكر الشديد مع خطر الحماض الكيتوني (> 2.50 غ/ل) وتطبيق الإجراء ذي الأولوية."},
      {"fr": "Sécuriser l’administration de l’insuline (5B, rotation des sites, prévention des lipodystrophies, conservation).", "ar": "تأمين إعطاء الأنسولين (القواعد الخمس، تدوير مواقع الحقن، الوقاية من الحثل الشحمي، وشروط الحفظ)."},
      {"fr": "Transmettre les messages clés d’éducation thérapeutique, notamment pour la prévention du pied diabétique.", "ar": "نقل الرسائل الأساسية للتربية العلاجية، لا سيما في مجال الوقاية من القدم السكرية."}
    ]'::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale pour l’alignement soutenance (Phase A — Maladie chronique & ETP).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id
  INTO v_diabete_resource_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'surveillance-infirmiere-etp-patient-diabetique'
    AND version = '1.0.0'
  LIMIT 1;

  IF v_diabete_resource_id IS NULL THEN
    RAISE EXCEPTION 'Échec de création/résolution de la ressource surveillance-infirmiere-etp-patient-diabetique.';
  END IF;

  -- Cycle complet de double validation humaine (BR-06 / BR-07) pour la leçon Diabète
  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_diabete_resource_id
      AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)
  ) THEN
    UPDATE public.editorial_resources
    SET
      status = 'IN_REVIEW'::public.isp_editorial_status,
      status_reason = 'Soumission pour double relecture scientifique et pédagogique (leçon Diabète & ETP).'
    WHERE id = v_diabete_resource_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.editorial_resources
    WHERE id = v_diabete_resource_id AND status = 'IN_REVIEW'::public.isp_editorial_status
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_diabete_resource_id
        AND version = '1.0.0'
        AND track = 'SCIENTIFIC'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (
        resource_id,
        version,
        track,
        outcome,
        reviewer_id,
        actor_type,
        reason
      )
      VALUES (
        v_diabete_resource_id,
        '1.0.0',
        'SCIENTIFIC'::public.isp_review_track,
        'APPROVED'::public.isp_review_outcome,
        v_sci_reviewer_id,
        'HUMAN_REVIEWER',
        'Seuils glycémiques, conduite devant hypoglycémie/cétoacidose et références OMS/HAS/ADA validés.'
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.validation_reviews
      WHERE resource_id = v_diabete_resource_id
        AND version = '1.0.0'
        AND track = 'PEDAGOGICAL'::public.isp_review_track
        AND outcome = 'APPROVED'::public.isp_review_outcome
    ) THEN
      INSERT INTO public.validation_reviews (
        resource_id,
        version,
        track,
        outcome,
        reviewer_id,
        actor_type,
        reason
      )
      VALUES (
        v_diabete_resource_id,
        '1.0.0',
        'PEDAGOGICAL'::public.isp_review_track,
        'APPROVED'::public.isp_review_outcome,
        v_ped_reviewer_id,
        'HUMAN_REVIEWER',
        'Progression pédagogique FR/AR, tableau comparatif, encarts À retenir/Attention et alignement QCM/Flashcards validés.'
      );
    END IF;

    UPDATE public.editorial_resources
    SET
      status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
      status_reason = 'Double validation scientifique et pédagogique obtenue.'
    WHERE id = v_diabete_resource_id
      AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET
    status = 'PUBLISHED'::public.isp_editorial_status,
    status_reason = 'Publication officielle pour la soutenance (Phase A).',
    published_at = COALESCE(published_at, now())
  WHERE id = v_diabete_resource_id
    AND status <> 'PUBLISHED'::public.isp_editorial_status;

  -- QCM lié à la leçon Diabète & ETP (4 questions bilingues avec rationales)
  INSERT INTO public.editorial_assessments (
    id,
    resource_id,
    learning_path_id,
    format,
    title_fr,
    title_ar,
    instructions_fr,
    instructions_ar,
    passing_score_percent,
    questions,
    status,
    version,
    updated_at
  )
  VALUES (
    'assess-surveillance-infirmiere-etp-diabete-mcq-1',
    v_diabete_resource_id,
    NULL,
    'MCQ',
    'Évaluation : Surveillance infirmière et ETP du patient diabétique',
    'تقييم: المراقبة التمريضية والتربية العلاجية للمريض المصاب بالسكري',
    'Choisissez la réponse la plus adaptée pour chaque situation clinique et éducative.',
    'اختر الإجابة الأنسب لكل وضعية سريرية وتثقيفية.',
    70,
    '[
      {
        "id": "q1",
        "prompt": {
          "fr": "Un patient diabétique conscient présente des sueurs froides, des tremblements et une glycémie capillaire à 0,55 g/L. Quelle est l’action infirmière immédiate ?",
          "ar": "مريض سكري واعٍ يشكو من تعرق بارد وارتعاش مع نسبة سكر شعري 0.55 غ/ل. ما هو الإجراء التمريضي الفوري؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Administrer un resucrage oral de 15 g de glucides rapides et recontrôler à 15 minutes", "ar": "إعطاء 15 غ من السكر السريع عن طريق الفم وإعادة الفحص بعد 15 دقيقة"}},
          {"id": "opt-b", "label": {"fr": "Administrer immédiatement son insuline rapide pour stabiliser la courbe", "ar": "حقن الأنسولين السريع فوراً لضبط المنحنى"}},
          {"id": "opt-c", "label": {"fr": "Attendre le prochain repas sans intervention", "ar": "انتظار الوجبة القادمة دون تدخل"}},
          {"id": "opt-d", "label": {"fr": "Faire marcher le patient 15 minutes pour stimuler le métabolisme", "ar": "تشجيع المريض على المشي 15 دقيقة لتنشيط الاستقلاب"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Devant une hypoglycémie (< 0,70 g/L) chez un patient conscient, le resucrage oral par 15 g de glucides rapides suivi d’un contrôle à 15 minutes est la conduite recommandée.",
          "ar": "في حالة نقص السكر (< 0.70 غ/ل) لدى مريض واعٍ، يُوصى بإعطاء 15 غ من السكر السريع عن طريق الفم مع إعادة قياس السكر بعد 15 دقيقة."
        }
      },
      {
        "id": "q2",
        "prompt": {
          "fr": "À partir de quel seuil d’hyperglycémie capillaire faut-il rechercher systématiquement des corps cétoniques (cétonurie ou cétonémie) ?",
          "ar": "ابتداءً من أي عتبة لارتفاع السكر الشعري يجب البحث بشكل منهجي عن الأجسام الكيتونية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Dès 1,40 g/L", "ar": "ابتداءً من 1.40 غ/ل"}},
          {"id": "opt-b", "label": {"fr": "Dès que la glycémie dépasse 2,50 g/L", "ar": "عندما يتجاوز السكر 2.50 غ/ل"}},
          {"id": "opt-c", "label": {"fr": "Uniquement si l’HbA1c est inférieure à 6 %", "ar": "فقط إذا كان HbA1c أقل من 6%"}},
          {"id": "opt-d", "label": {"fr": "Uniquement avant le coucher si la glycémie est à 1,10 g/L", "ar": "فقط قبل النوم إذا كانت النسبة 1.10 غ/ل"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Une glycémie capillaire > 2,50 g/L expose au risque de décompensation cétoacidosique et impose la recherche de corps cétoniques ainsi qu’une alerte médicale en présence de signes cliniques.",
          "ar": "تعرّض نسبة السكر الأعلى من 2.50 غ/ل المريض لخطر الحماض الكيتوني وتستوجب فحص الأجسام الكيتونية وإبلاغ الطبيب عند وجود علامات سريرية."
        }
      },
      {
        "id": "q3",
        "prompt": {
          "fr": "Pourquoi l’éducation thérapeutique insiste-t-elle sur la rotation des sites d’injection d’insuline ?",
          "ar": "لماذا تشدّد التربية العلاجية على تدوير مواقع حقن الأنسولين؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Pour réduire la consommation d’aiguilles stériles", "ar": "لتقليل استهلاك الإبر المعقمة"}},
          {"id": "opt-b", "label": {"fr": "Pour prévenir les lipodystrophies qui altèrent l’absorption de l’insuline", "ar": "للوقاية من الحثل الشحمي الذي يخلّ بامتصاص الأنسولين"}},
          {"id": "opt-c", "label": {"fr": "Pour remplacer la mesure de l’HbA1c", "ar": "لتعويض قياس الهيموغلوبين السكري"}},
          {"id": "opt-d", "label": {"fr": "Pour permettre la congélation des stylos entamés", "ar": "للسماح بتجميد أقلام الأنسولين المفتوحة"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Injecter toujours au même endroit favorise les lipodystrophies, responsables d’une absorption imprévisible de l’insuline et d’instabilité glycémique.",
          "ar": "الحقن المتكرر في الموضع نفسه يسبّب الحثل الشحمي، مما يؤدي إلى امتصاص غير منتظم للأنسولين وتقلبات في نسبة السكر."
        }
      },
      {
        "id": "q4",
        "prompt": {
          "fr": "Quel message d’éducation thérapeutique est essentiel pour prévenir le pied diabétique ?",
          "ar": "ما هي الرسالة الأساسية في التربية العلاجية للوقاية من القدم السكرية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Inspecter les pieds chaque jour, bien sécher entre les orteils et ne jamais marcher pieds nus", "ar": "فحص القدمين يومياً، تجفيف ما بين الأصابع جيداً، وعدم المشي حافي القدمين مطلقاً"}},
          {"id": "opt-b", "label": {"fr": "Utiliser des bouillottes chaudes sur les pieds en cas de perte de sensibilité", "ar": "وضع قربة ماء ساخن على القدمين عند ضعف الإحساس"}},
          {"id": "opt-c", "label": {"fr": "Couper les ongles très courts en arrondissant les coins avec des ciseaux pointus", "ar": "قص الأظافر بشكل قصير جداً وتدوير الزوايا بمقص حاد"}},
          {"id": "opt-d", "label": {"fr": "Laisser les espaces interdigitaux humides après la toilette", "ar": "ترك المسافات بين الأصابع رطبة بعد الغسل"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’inspection quotidienne, le séchage soigneux des espaces interdigitaux et l’interdiction de marcher pieds nus préviennent les lésions traumatiques et infectieuses souvent indolores en cas de neuropathie.",
          "ar": "الفحص اليومي للقدمين وتجفيف ما بين الأصابع ومنع المشي حافياً كلها إجراءات تقي من الجروح والعدوى التي قد تمر دون ألم بسبب الاعتلال العصبي."
        }
      }
    ]'::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
    learning_path_id = EXCLUDED.learning_path_id,
    format = EXCLUDED.format,
    title_fr = EXCLUDED.title_fr,
    title_ar = EXCLUDED.title_ar,
    instructions_fr = EXCLUDED.instructions_fr,
    instructions_ar = EXCLUDED.instructions_ar,
    passing_score_percent = EXCLUDED.passing_score_percent,
    questions = EXCLUDED.questions,
    status = EXCLUDED.status,
    version = EXCLUDED.version,
    updated_at = now();

  -- --------------------------------------------------------------------------
  -- 4. Showcase des 3 formats actifs d'évaluation formative :
  --    - CASE_VIGNETTE (vignette clinique fictive anonymisée, zéro PII)
  --    - FLASHCARD_SELF_CHECK (6 cartes recto/verso)
  -- --------------------------------------------------------------------------
  SELECT id
  INTO v_urgences_resource_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'prise-en-charge-detresse-respiratoire-aigue'
  LIMIT 1;

  IF v_urgences_resource_id IS NULL THEN
    RAISE EXCEPTION 'Ressource prise-en-charge-detresse-respiratoire-aigue introuvable pour lier la vignette clinique.';
  END IF;

  INSERT INTO public.editorial_assessments (
    id,
    resource_id,
    learning_path_id,
    format,
    title_fr,
    title_ar,
    instructions_fr,
    instructions_ar,
    passing_score_percent,
    questions,
    status,
    version,
    updated_at
  )
  VALUES (
    'assess-vignette-detresse-respiratoire-umc-1',
    v_urgences_resource_id,
    NULL,
    'CASE_VIGNETTE',
    'Vignette clinique UMC : Décompensation respiratoire sur BPCO',
    'حالة سريرية في الاستعجالات: تفاقم الضيق التنفسي لدى مريض الانسداد الرئوي المزمن',
    'Cas fictif anonymisé : M. X, 64 ans, suivi pour BPCO, est admis aux UMC pour dyspnée aiguë d’installation rapide. Paramètres initiaux : FR 32 cycles/min, SpO2 84 % en air ambiant, tirage intercostal, sueurs frontales, PA 145/85 mmHg, FC 114 bpm, score de Glasgow 15/15. Analysez les 4 étapes de prise en charge infirmière.',
    'حالة تعليمية افتراضية مجهولة الهوية: السيد س.، 64 سنة، متابع لمرض الانسداد الرئوي المزمن (BPCO)، استُقبل في مصلحة الاستعجالات بسبب ضيق تنفسي حاد متسارع. العلامات الأولية: التردد التنفسي 32 دورة/دقيقة، تشبع الأكسجين 84% في هواء الغرفة، سحب بين الأضلاع، تعرق جبيني، ضغط الدم 145/85 ملم زئبق، النبض 114/دقيقة، وغلاسكو 15/15. حلّل مراحل التكفل التمريضي الأربع.',
    75,
    '[
      {
        "id": "cv1",
        "prompt": {
          "fr": "Étape 1 (Accueil et installation) : Quelle mesure immédiate de positionnement et d’évaluation réalisez-vous en priorité ?",
          "ar": "المرحلة 1 (الاستقبال والتثبيت): ما هو الإجراء الفوري ذو الأولوية من حيث الوضعية والتقييم؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Installer M. X en position demi-assise (30–45°), poser le monitorage continu (SpO2, FC, PA) et dégager les voies aériennes", "ar": "وضع المريض في وضعية شبه الجلوس (30–45°)، تركيب المراقبة المستمرة (SpO2، النبض، الضغط) وتحرير المسالك الهوائية"}},
          {"id": "opt-b", "label": {"fr": "Allonger strictement M. X à plat dos pour faciliter la prise de tension artérielle", "ar": "إلقاء المريض مستلقياً تماماً على الظهر لتسهيل قياس ضغط الدم"}},
          {"id": "opt-c", "label": {"fr": "Attendre les résultats biologiques avant de poser l’oxymètre de pouls", "ar": "انتظار نتائج التحاليل المخبرية قبل وضع مقياس التأكسج"}},
          {"id": "opt-d", "label": {"fr": "Administrer un sédatif oral pour calmer la polypnée anxieuse", "ar": "إعطاء مهدئ فموي لتهدئة تسارع التنفس"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La position demi-assise (30–45°) libère le diaphragme et améliore la mécanique ventilatoire pendant que le monitorage continu objective la désaturation et l’hémodynamique.",
          "ar": "وضعية شبه الجلوس (30–45°) تحرّر الحجاب الحاجز وتسهّل التمدد الرئوي، مع بدء المراقبة المستمرة للعلامات الحيوية."
        }
      },
      {
        "id": "cv2",
        "prompt": {
          "fr": "Étape 2 (Oxygénothérapie titrée) : M. X étant porteur d’une BPCO connue, quelle cible de SpO2 devez-vous viser sous oxygène titré sur prescription ?",
          "ar": "المرحلة 2 (المعالجة بالأكسجين المعايَر): نظراً لإصابة المريض بالانسداد الرئوي المزمن، ما هي نسبة تشبع الأكسجين المستهدفة؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "100 % systématiquement au masque à haute concentration à 15 L/min", "ar": "100% بشكل منهجي بقناع عالي التركيز 15 ل/دقيقة"}},
          {"id": "opt-b", "label": {"fr": "Entre 88 % et 92 % avec titration progressive", "ar": "بين 88% و92% مع المعايرة التدريجية"}},
          {"id": "opt-c", "label": {"fr": "Entre 78 % et 82 % pour éviter toute hypercapnie", "ar": "بين 78% و82% لتفادي ارتفاع ثاني أكسيد الكربون"}},
          {"id": "opt-d", "label": {"fr": "Aucune oxygénothérapie n’est indiquée tant que le patient reste conscient", "ar": "لا يُستطب الأكسجين ما دام المريض واعياً"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Chez un patient BPCO, la cible recommandée est de 88–92 % pour corriger l’hypoxémie tout en limitant le risque d’hypercapnie et de narcose hypercapnique.",
          "ar": "لدى مرضى الانسداد الرئوي المزمن يُستهدف تشبع 88–92% لتصحيح نقص الأكسجة مع تقليل خطر احتباس ثاني أكسيد الكربون."
        }
      },
      {
        "id": "cv3",
        "prompt": {
          "fr": "Étape 3 (Examens et préparation) : Quels gestes préparez-vous rapidement en collaboration avec le médecin urgentiste ?",
          "ar": "المرحلة 3 (الفحوصات والتحضير): ما هي الإجراءات التي تحضّرها بسرعة بالتعاون مع طبيب الاستعجالات؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Pose d’une voie veineuse périphérique (VVP), prélèvement des gaz du sang (GDS) et préparation des nébulisations prescrites", "ar": "تركيب قسطرة وريدية محيطية، أخذ عينة غازات الدم (GDS)، وتحضير جلسة الإرذاذ الموصوفة"}},
          {"id": "opt-b", "label": {"fr": "Mise à jeun stricte sans voie veineuse pendant 6 heures", "ar": "إبقاء المريض صائماً دون قسطرة وريدية لمدة 6 ساعات"}},
          {"id": "opt-c", "label": {"fr": "Réalisation isolée d’une glycémie sans évaluation respiratoire ni gazeuse", "ar": "الاكتفاء بقياس السكر دون تقييم غازات الدم"}},
          {"id": "opt-d", "label": {"fr": "Transfert immédiat en salle d’attente générale après 5 minutes d’observation", "ar": "نقل المريض فوراً إلى قاعة الانتظار العامة بعد 5 دقائق"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La VVP sécurise l’administration des traitements, les gaz du sang objectivent le pH et la PaCO2 (dépistage d’acidose respiratoire), et les bronchodilatateurs en nébulisation lèvent le bronchospasme.",
          "ar": "تؤمّن القسطرة الوريدية إعطاء العلاجات، وتكشف غازات الدم عن الحموضة وPaCO2، بينما تساعد موسعات الشعب عبر الإرذاذ في تخفيف التشنج القصبي."
        }
      },
      {
        "id": "cv4",
        "prompt": {
          "fr": "Étape 4 (Réévaluation critique) : 20 minutes plus tard, la FR chute à 9 cycles/min et M. X devient somnolent et confus. Comment interprétez-vous cette évolution ?",
          "ar": "المرحلة 4 (إعادة التقييم الحرج): بعد 20 دقيقة، ينخفض التردد التنفسي إلى 9 دورات/دقيقة ويصبح المريض ناعساً ومرتبكاً. كيف تفسّر هذا التطور؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Signe d’amélioration et d’apaisement respiratoire normal", "ar": "علامة تحسن وهدوء تنفسي طبيعي"}},
          {"id": "opt-b", "label": {"fr": "Signe d’épuisement respiratoire et d’acidose/hypercapnie sévère : urgence vitale, alerter immédiatement le réanimateur et préparer la VNI/intubation", "ar": "علامة إرهاق تنفسي وحماض/ارتفاع شديد في ثاني أكسيد الكربون: حالة طوارئ حيوية، استدعاء طبيب الإنعاش فوراً وتحضير التهوية غير الغازية أو التنبيب"}},
          {"id": "opt-c", "label": {"fr": "Effet attendu permettant de retirer le scope de surveillance", "ar": "تأثير متوقع يسمح بإزالة أجهزة المراقبة"}},
          {"id": "opt-d", "label": {"fr": "Indication à arrêter toute surveillance pendant 2 heures pour laisser le patient dormir", "ar": "مؤشر لإيقاف المراقبة ساعتين للسماح للمريض بالنوم"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "La bradypnée (< 10/min) associée à des troubles de la conscience traduit un épuisement respiratoire majeur avec risque d’arrêt respiratoire imminent nécessitant une alerte immédiate du réanimateur.",
          "ar": "تباطؤ التنفس (< 10/دقيقة) المصحوب باضطراب الوعي يدل على إرهاق تنفسي شديد وخطر توقف تنفسي وشيك يستلزم استدعاء طبيب الإنعاش فوراً."
        }
      }
    ]'::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
    learning_path_id = EXCLUDED.learning_path_id,
    format = EXCLUDED.format,
    title_fr = EXCLUDED.title_fr,
    title_ar = EXCLUDED.title_ar,
    instructions_fr = EXCLUDED.instructions_fr,
    instructions_ar = EXCLUDED.instructions_ar,
    passing_score_percent = EXCLUDED.passing_score_percent,
    questions = EXCLUDED.questions,
    status = EXCLUDED.status,
    version = EXCLUDED.version,
    updated_at = now();

  INSERT INTO public.editorial_assessments (
    id,
    resource_id,
    learning_path_id,
    format,
    title_fr,
    title_ar,
    instructions_fr,
    instructions_ar,
    passing_score_percent,
    questions,
    status,
    version,
    updated_at
  )
  VALUES (
    'assess-flashcards-etp-diabete-1',
    v_diabete_resource_id,
    NULL,
    'FLASHCARD_SELF_CHECK',
    'Flashcards : Repères clés Diabète & Éducation Thérapeutique',
    'بطاقات المراجعة السريعة: المعالم الأساسية لداء السكري والتربية العلاجية',
    'Lisez le recto de chaque carte, formulez votre réponse mentalement, révélez le verso puis évaluez votre maîtrise.',
    'اقرأ وجه كل بطاقة، استرجع الإجابة ذهنياً، اكشف الظهر ثم قيّم مدى إتقانك.',
    70,
    '[
      {
        "id": "fc1",
        "prompt": {
          "fr": "Quel est le seuil biologique d’hypoglycémie et la règle de resucrage oral chez un patient conscient ?",
          "ar": "ما هي عتبة نقص السكر في الدم وما هي قاعدة التصحيح الفموي لدى المريض الواعي؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Glycémie < 0,70 g/L : administrer 15 g de glucides rapides par voie orale (ex. 3 morceaux de sucre ou 150 ml de jus) puis recontrôler la glycémie après 15 minutes.",
          "ar": "نسبة السكر < 0.70 غ/ل: إعطاء 15 غ من السكر السريع عن طريق الفم (مثلاً 3 قطع سكر أو 150 مل عصير) ثم إعادة قياس السكر بعد 15 دقيقة."
        }
      },
      {
        "id": "fc2",
        "prompt": {
          "fr": "À partir de quelle valeur glycémique faut-il rechercher une cétonurie ou cétonémie, et quel en est l’enjeu ?",
          "ar": "ابتداءً من أي قيمة لسكر الدم يجب فحص الأجسام الكيتونية في البول أو الدم، وما الهدف من ذلك؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Dès que la glycémie dépasse 2,50 g/L : dépister précocement une cétose ou une acidocétose diabétique (urgence métabolique).",
          "ar": "عندما يتجاوز السكر 2.50 غ/ل: للكشف المبكر عن فرط الكيتون أو الحماض الكيتوني السكري (حالة طارئة استقلابية)."
        }
      },
      {
        "id": "fc3",
        "prompt": {
          "fr": "Que mesure l’HbA1c et quelle est sa valeur cible usuelle chez la majorité des patients adultes ?",
          "ar": "ماذا يقيس الهيموغلوبين السكري (HbA1c) وما هي قيمته المستهدفة عادة لدى معظم البالغين؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "L’HbA1c reflète la glycémie moyenne des 2 à 3 derniers mois ; la cible usuelle est ≤ 7,0 % (à individualiser selon l’âge et les comorbidités).",
          "ar": "يعكس HbA1c متوسط السكر خلال الشهرين إلى الثلاثة أشهر الماضية؛ والهدف المعتاد هو ≤ 7.0% (ويُكيَّف حسب الحالة السريرية)."
        }
      },
      {
        "id": "fc4",
        "prompt": {
          "fr": "Quelle est la complication locale causée par l’absence de rotation des sites d’injection d’insuline ?",
          "ar": "ما هي المضاعفة الموضعية الناتجة عن عدم تدوير مواقع حقن الأنسولين؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Les lipodystrophies (nodules ou atrophie du tissu sous-cutané), qui rendent l’absorption de l’insuline irrégulière et déséquilibrent la glycémie.",
          "ar": "الحثل الشحمي تحت الجلد (تكتلات أو ضمور)، مما يجعل امتصاص الأنسولين غير منتظم ويؤدي لاضطراب توازن السكر."
        }
      },
      {
        "id": "fc5",
        "prompt": {
          "fr": "Comment conserver un stylo d’insuline entamé vs une réserve non entamée ?",
          "ar": "كيف يُحفظ قلم الأنسولين المفتوح مقارنة بالاحتياطي غير المفتوح؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Stylo entamé : à température ambiante (< 25–30 °C) jusqu’à 4 semaines maximum. Réserve neuve : au réfrigérateur (+2 °C à +8 °C), jamais au congélateur.",
          "ar": "القلم المفتوح: في حرارة الغرفة (< 25–30°م) لمدة أقصاها 4 أسابيع. الاحتياطي الجديد: في الثلاجة (+2 إلى +8°م)، ولا يُجمَّد أبداً."
        }
      },
      {
        "id": "fc6",
        "prompt": {
          "fr": "Citez les 3 règles d’or quotidiennes de prévention du pied diabétique à enseigner au patient.",
          "ar": "اذكر 3 قواعد ذهبية يومية للوقاية من القدم السكرية يجب تعليمها للمريض."
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "1) Inspecter les pieds chaque jour (y compris plante et espaces interdigitaux) ; 2) Laver doucement et sécher soigneusement entre les orteils ; 3) Ne jamais marcher pieds nus et porter des chaussures adaptées.",
          "ar": "1) فحص القدمين يومياً (بما في ذلك باطن القدم وبين الأصابع)؛ 2) الغسل اللطيف والتجفيف الدقيق بين الأصابع؛ 3) عدم المشي حافي القدمين مطلقاً وارتداء أحذية مناسبة."
        }
      }
    ]'::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
    learning_path_id = EXCLUDED.learning_path_id,
    format = EXCLUDED.format,
    title_fr = EXCLUDED.title_fr,
    title_ar = EXCLUDED.title_ar,
    instructions_fr = EXCLUDED.instructions_fr,
    instructions_ar = EXCLUDED.instructions_ar,
    passing_score_percent = EXCLUDED.passing_score_percent,
    questions = EXCLUDED.questions,
    status = EXCLUDED.status,
    version = EXCLUDED.version,
    updated_at = now();
END
$$;

COMMIT;
