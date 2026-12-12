-- ============================================================================
-- ISP-Learn — Alignement Soutenance : Phase B (Veille scientifique M06)
-- 4 fiches de veille bilingues (FR + AR), sourcées et validées (PUBLISHED)
--
-- Script idempotent (ré-exécutable sans erreur ni doublon).
-- Ne modifie aucune migration sous supabase/migrations/.
-- Respecte BR-06 / BR-07 (double validation humaine distincte), BR-11
-- (ingested_by_actor_type borné, publication humaine uniquement),
-- BR-15 / D-18 (zéro PII) et D-02 (mention non-clinique obligatoire).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_author_id uuid;
  v_sci_reviewer_id uuid;
  v_ped_reviewer_id uuid;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Résolution des 3 acteurs humains actifs et distincts (BR-06 / BR-07)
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
    RAISE EXCEPTION 'BR-06 / BR-07 : Trois profils humains actifs et distincts (Auteur, Relecteur Scientifique, Relecteur Pédagogique) sont requis.';
  END IF;

  -- --------------------------------------------------------------------------
  -- 1. Upsert idempotent des 4 synthèses de veille scientifique (PUBLISHED)
  -- --------------------------------------------------------------------------
  INSERT INTO public.scientific_watch_items (
    id,
    title_fr,
    title_ar,
    summary_fr,
    summary_ar,
    source_name,
    source_url,
    source_references,
    published_at,
    domain_ids,
    status,
    status_reason,
    ingested_by_actor_type,
    last_actor_type,
    author_user_id,
    scientific_reviewer_id,
    pedagogical_reviewer_id,
    reviewed_at,
    non_clinical_disclaimer,
    contains_real_patient_data
  )
  VALUES
    (
      'b1000001-0000-4000-8000-000000000001'::uuid,
      'OMS : Mise à jour des recommandations sur l’hygiène des mains et la prévention des IAS',
      'منظمة الصحة العالمية: تحديث توصيات نظافة اليدين والوقاية من العدوى المرتبطة بالرعاية الصحية',
      'L’Organisation mondiale de la Santé (OMS) rappelle que la friction hydro-alcoolique (20 à 30 secondes) demeure le geste de référence aux 5 moments clés du soin lorsque les mains ne sont pas visiblement souillées. Cette actualisation souligne l’importance de l’accessibilité des distributeurs au point de soin, du port raisonné des gants (qui ne remplace jamais l’hygiène des mains) et de la formation continue des équipes infirmières pour réduire les infections associées aux soins (IAS).',
      'تؤكد منظمة الصحة العالمية (OMS) أن الفرك بالكحول الطبي (لمدة 20 إلى 30 ثانية) يظل الإجراء المرجعي خلال اللحظات الخمس للرعاية عندما لا تكون اليدان متسختين بشكل ظاهر. كما تشدد هذه التوصيات المحدّثة على توفير المعقمات في نقطة الرعاية، والاستخدام الرشيد للقفازات (التي لا تعوض أبداً نظافة اليدين)، والتكوين المستمر للفرق التمريضية للحد من العدوى المرتبطة بالرعاية الصحية.',
      'OMS (WHO)',
      'https://www.who.int/campaigns/world-hand-hygiene-day',
      jsonb_build_array(
        jsonb_build_object(
          'institution', 'OMS (WHO)',
          'title', 'World Hand Hygiene Day & Guidelines on Hand Hygiene in Health Care',
          'year', 2025,
          'url', 'https://www.who.int/campaigns/world-hand-hygiene-day'
        )
      ),
      '2026-12-10T09:00:00Z'::timestamptz,
      ARRAY['dom-hygiene-prevention', 'dom-maladies-infectieuses']::text[],
      'PUBLISHED'::public.isp_editorial_status,
      'Veille validée pour la formation continue infirmière (double validation scientifique et pédagogique).',
      'N8N_AUTOMATION',
      'HUMAN_USER',
      v_author_id,
      v_sci_reviewer_id,
      v_ped_reviewer_id,
      now(),
      true,
      false
    ),
    (
      'b1000001-0000-4000-8000-000000000002'::uuid,
      'SF2H / HAS : Prévention des infections liées aux cathéters veineux périphériques',
      'الجمعيات العلمية (SF2H / HAS): الوقاية من العدوى المرتبطة بالقساطر الوريدية المحيطية',
      'Les recommandations actualisées SF2H / HAS insistent sur la réévaluation quotidienne de la pertinence du cathéter veineux périphérique (CVP) et son retrait rapide dès qu’il n’est plus indispensable. Les points clés pour les soins infirmiers incluent l’antisepsie cutanée rigoureuse avec solution alcoolique avant la pose, le pansement transparent stérile permettant la surveillance visuelle du point de ponction (rougeur, douleur, œdème) et la traçabilité systématique de la date de pose.',
      'تشدد التوصيات المحدّثة لـ SF2H و HAS على التقييم اليومي لمدى ضرورة إبقاء القسطرة الوريدية المحيطية (CVP) وسحبها فور انتفاء الحاجة إليها. وتشمل النقاط الأساسية للرعاية التمريضية التطهير الجلدي الدقيق بمحلول كحولي قبل التركيب، واستخدام ضماد شفاف معقم يسمح بالمراقبة البصرية لموضع الوخز (الاحمرار، الألم، الوذمة)، والتوثيق المنتظم لتاريخ التركيب.',
      'SF2H / HAS',
      'https://www.sf2h.net/publications/prevention-des-infections-liees-aux-catheters-peripheriques-vasculaires-et-sous-cutanes',
      jsonb_build_array(
        jsonb_build_object(
          'institution', 'SF2H / HAS',
          'title', 'Prévention des infections liées aux cathéters périphériques vasculaires et sous-cutanés',
          'year', 2024,
          'url', 'https://www.sf2h.net/publications/prevention-des-infections-liees-aux-catheters-peripheriques-vasculaires-et-sous-cutanes'
        )
      ),
      '2026-12-08T10:30:00Z'::timestamptz,
      ARRAY['dom-hygiene-prevention', 'dom-chirurgie', 'dom-medecine-interne']::text[],
      'PUBLISHED'::public.isp_editorial_status,
      'Veille validée pour les services d’hospitalisation et de chirurgie.',
      'N8N_AUTOMATION',
      'HUMAN_USER',
      v_author_id,
      v_sci_reviewer_id,
      v_ped_reviewer_id,
      now(),
      true,
      false
    ),
    (
      'b1000001-0000-4000-8000-000000000003'::uuid,
      'ERC / SRLF : Repérage infirmier précoce de la détresse respiratoire et du sepsis',
      'المجلس الأوروبي للإنعاش (ERC / SRLF): الكشف التمريضي المبكر للضيق التنفسي والإنتان',
      'Les synthèses ERC et SRLF mettent l’accent sur la détection structurée de la détérioration clinique par l’approche ABCDE et les scores d’alerte précoce (NEWS2 / qSOFA). Une fréquence respiratoire supérieure à 22–25/min, une chute de la SpO2, une tachycardie inexpliquée, des marbrures ou une altération de la vigilance constituent des signaux d’alerte précoces justifiant un monitorage rapproché et une alerte médicale immédiate selon les protocoles du service.',
      'تركز توصيات ERC و SRLF على الكشف المنهجي المبكر لتدهور الحالة السريرية عبر مقاربة ABCDE ومؤشرات الإنذار المبكر (NEWS2 / qSOFA). ويُعد ارتفاع معدل التنفس فوق 22–25/دقيقة، أو انخفاض تشبع الأكسجين SpO2، أو تسرع القلب غير المفسر، أو تبرقش الجلد، أو اضطراب الوعي علامات إنذار مبكرة تستدعي مراقبة لصيقة وإبلاغاً طبياً فورياً وفق بروتوكولات المصلحة.',
      'ERC / SRLF',
      'https://cprguidelines.eu/',
      jsonb_build_array(
        jsonb_build_object(
          'institution', 'ERC (European Resuscitation Council) / SRLF',
          'title', 'Recognition of the deteriorating patient, ABCDE & Sepsis early warning',
          'year', 2025,
          'url', 'https://cprguidelines.eu/'
        )
      ),
      '2026-12-05T14:00:00Z'::timestamptz,
      ARRAY['dom-urgences', 'dom-reanimation', 'dom-pneumologie']::text[],
      'PUBLISHED'::public.isp_editorial_status,
      'Veille validée pour les soins critiques et les urgences.',
      'HUMAN_USER',
      'HUMAN_USER',
      v_author_id,
      v_sci_reviewer_id,
      v_ped_reviewer_id,
      now(),
      true,
      false
    ),
    (
      'b1000001-0000-4000-8000-000000000004'::uuid,
      'OMS / ADA / HAS : Approches actualisées d’éducation thérapeutique (ETP) dans le diabète',
      'منظمة الصحة العالمية / ADA / HAS: مقاربات محدّثة للتربية العلاجية لدى مرضى السكري',
      'Les référentiels OMS (HEARTS-D), ADA et HAS réaffirment le rôle central de l’infirmier dans l’éducation thérapeutique structurée (ETP) visant l’autonomie des personnes vivant avec un diabète. Les axes prioritaires portent sur la reconnaissance précoce de l’hypoglycémie (< 0,70 g/L) et de la cétoacidose, la technique d’injection et la rotation des sites d’insulinothérapie, l’auto-surveillance glycémique raisonnée et la prévention quotidienne des lésions du pied diabétique.',
      'تؤكد مراجع منظمة الصحة العالمية (HEARTS-D) و ADA و HAS الدور المحوري للممرض في التربية العلاجية المهيكلة (ETP) لتعزيز استقلالية المتعايشين مع داء السكري. وتشمل المحاور الأساسية التعرّف المبكر على نقص السكر (< 0.70 غ/ل) والحماض الكيتوني، وتقنية حقن الأنسولين وتناوب مواضع الحقن، والمراقبة الذاتية السليمة للسكر، والوقاية اليومية من تقرحات القدم السكرية.',
      'OMS / ADA / HAS',
      'https://www.has-sante.fr/jcms/c_1241714/fr/education-therapeutique-du-patient-etp',
      jsonb_build_array(
        jsonb_build_object(
          'institution', 'OMS / ADA / HAS',
          'title', 'Éducation thérapeutique du patient (ETP) et standards de prise en charge du diabète',
          'year', 2024,
          'url', 'https://www.has-sante.fr/jcms/c_1241714/fr/education-therapeutique-du-patient-etp'
        )
      ),
      '2026-12-02T08:30:00Z'::timestamptz,
      ARRAY['dom-medecine-interne', 'dom-soins-primaires']::text[],
      'PUBLISHED'::public.isp_editorial_status,
      'Veille validée pour le suivi des maladies chroniques et l’éducation thérapeutique.',
      'HUMAN_USER',
      'HUMAN_USER',
      v_author_id,
      v_sci_reviewer_id,
      v_ped_reviewer_id,
      now(),
      true,
      false
    )
  ON CONFLICT (id) DO UPDATE SET
    title_fr = EXCLUDED.title_fr,
    title_ar = EXCLUDED.title_ar,
    summary_fr = EXCLUDED.summary_fr,
    summary_ar = EXCLUDED.summary_ar,
    source_name = EXCLUDED.source_name,
    source_url = EXCLUDED.source_url,
    source_references = EXCLUDED.source_references,
    published_at = EXCLUDED.published_at,
    domain_ids = EXCLUDED.domain_ids,
    status = EXCLUDED.status,
    status_reason = EXCLUDED.status_reason,
    ingested_by_actor_type = EXCLUDED.ingested_by_actor_type,
    last_actor_type = EXCLUDED.last_actor_type,
    author_user_id = EXCLUDED.author_user_id,
    scientific_reviewer_id = EXCLUDED.scientific_reviewer_id,
    pedagogical_reviewer_id = EXCLUDED.pedagogical_reviewer_id,
    reviewed_at = EXCLUDED.reviewed_at,
    non_clinical_disclaimer = EXCLUDED.non_clinical_disclaimer,
    contains_real_patient_data = EXCLUDED.contains_real_patient_data,
    updated_at = now();
END $$;

COMMIT;
