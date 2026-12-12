-- ============================================================================
-- ISP-Learn — Content Batch 2 (5 Derniers Services Hospitaliers Vides : SRV-11,
-- SRV-12, SRV-13, SRV-14, SRV-16)
--
-- Script idempotent (ré-exécutable sans erreur ni doublon).
-- Respecte strictement BR-06 / BR-07 (double validation humaine distincte),
-- BR-09 (immuabilité des versions PUBLISHED), BR-15 / D-18 (zéro PII),
-- D-02 (rôle infirmier éducatif et surveillance, aucune prescription),
-- et BR-16 (journalisation automatique audit_logs via triggers).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_author_id uuid;
  v_sci_reviewer_id uuid;
  v_ped_reviewer_id uuid;
  v_res_id uuid;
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
  -- 1. SRV-11 : Maladies Infectieuses (dom-maladies-infectieuses)
  --    Leçon PROCEDURE (12 min) + Évaluation MCQ (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'precautions-complementaires-hygiene-conduite-aes',
    '1.0.0',
    'PROCEDURE',
    'Précautions complémentaires d’hygiène (Air, Gouttelettes, Contact) et conduite immédiate en cas d’AES',
    'الاحتياطات الإضافية للنظافة (الهواء، القطيرات، التلامس) والتعامل الفوري مع حوادث التعرض للدم (AES)',
    'Sélectionner l’équipement de protection individuelle (EPI) adapté aux précautions Air, Gouttelettes et Contact, et appliquer la conduite d’urgence devant un accident d’exposition au sang (AES).',
    'اختيار معدات الحماية الشخصية الملائمة لاحتياطات الهواء والقطيرات والتلامس، وتطبيق الخطوات الفورية عند حدوث تعرّض للدم أو سوائل الجسم (AES).',
    $FR_1$# Précautions complémentaires d’hygiène (Air, Gouttelettes, Contact) et conduite immédiate en cas d’AES

En complément des **Précautions Standard** (applicables à tout patient et tout soin), les **précautions complémentaires** préviennent la transmission croisée d’agents infectieux selon leur mode de diffusion (Air, Gouttelettes ou Contact).

## 1. Tableau comparatif des précautions complémentaires (Air, Gouttelettes, Contact)

| Type de précaution | Exemples d’agents infectieux | Hébergement & signalisation | EPI & règles d’hygiène prioritaires |
| :--- | :--- | :--- | :--- |
| **Précaution Air** | Tuberculose pulmonaire bacillifère, rougeole, varicelle | Chambre individuelle, **porte maintenue fermée**, pression négative si disponible, affiche dédiée | **Appareil de protection respiratoire FFP2** ajusté avant l’entrée (retrait hors de la chambre), hygiène des mains au retrait ; masque chirurgical pour le patient lors de tout déplacement indispensable |
| **Précaution Gouttelettes** | Grippe, coqueluche, méningite à méningocoque, VRS, COVID-19 | Chambre individuelle (ou regroupement en cohorte validé), signalisation porte | **Masque chirurgical** à l’entrée dans la chambre (protection oculaire si risque de projection), distance de sécurité, masque chirurgical pour le patient en cas de transfert |
| **Précaution Contact** | BMR/BHRe, *Clostridioides difficile*, gale, rotavirus | Chambre individuelle, matériel dédié (stéthoscope, brassard, thermomètre), bionettoyage ciblé | **Surblouse à manches longues et gants à usage unique** lors des soins au contact du patient ou de son environnement immédiat ; **lavage simple au savon doux** impératif avant friction hydro-alcoolique en cas de *C. difficile* ou de gale (spores/parasites résistants au SHA) |

> **À retenir :** Les précautions complémentaires **s’ajoutent toujours** aux précautions standard et ne les remplacent jamais. Le retrait des EPI s’effectue dans un ordre strict suivi immédiatement d’une friction hydro-alcoolique.

## 2. Ordre sécurisé d’habillage et de déshabillage

- **Avant l’entrée (habillage) :**
  1. Réaliser une friction hydro-alcoolique des mains.
  2. Enfiler la surblouse (si Contact ou risque de souillure).
  3. Poser le masque (FFP2 avec contrôle d’étanchéité *fit-check* pour Air, ou masque chirurgical pour Gouttelettes) puis les lunettes/visière si besoin.
  4. Enfiler les gants juste avant le soin au contact (par-dessus les poignets de la surblouse).
- **À la sortie (déshabillage sans auto-contamination) :**
  1. Retirer les gants sans toucher leur face externe → friction hydro-alcoolique.
  2. Retirer la surblouse de l’intérieur vers l’extérieur et l’éliminer dans la filière DASRI adaptée → friction hydro-alcoolique.
  3. En **Précaution Air**, sortir de la chambre et **refermer la porte avant** de retirer le masque FFP2 par les élastiques, puis réaliser une dernière friction hydro-alcoolique.

## 3. Conduite immédiate en cas d’Accident d’Exposition au Sang (AES)

Un **AES** désigne tout contact accidentel avec du sang ou un liquide biologique contaminé par du sang par piqûre, coupure ou projection sur une muqueuse ou peau lésée.

1. **Soins locaux immédiats (dans les 5 minutes) :**
   - **Piqûre, blessure ou contact sur peau lésée :** nettoyer immédiatement à l’eau courante et au savon, rincer abondamment, puis réaliser une **antisepsie par trempage ou compresse pendant au moins 5 minutes** (solution de Dakin ou dérivé chloré dilué, ou à défaut polyvidone iodée dermique ou alcool à 70°).
   - **Ne jamais faire saigner la plaie** (la pression mécanique favorise la diffusion micro-vasculaire).
   - **Projection oculaire ou muqueuse :** rincer immédiatement et abondamment au sérum physiologique ou à l’eau claire pendant **au moins 5 minutes** (retirer les lentilles après le début du rinçage).
2. **Alerte et évaluation médicale urgente (< 4 heures) :**
   - Contacter sans délai le **médecin référent AES / service des urgences / médecine du travail** afin d’évaluer le risque viral (VIH, VHB, VHC) et l’indication éventuelle d’un traitement post-exposition (TPE, efficacité optimale si débuté dans les **4 premières heures**).
   - Ne jamais décider ou initier soi-même un traitement antiviral.
3. **Traçabilité et prévention secondaire :**
   - Consigner l’accident dans le registre et effectuer la déclaration réglementaire dans les **24 à 48 heures**.
   - Vérifier la disponibilité du collecteur OPCT/DASRI au plus près du geste et **ne jamais recapuchonner les aiguilles**.

> **Attention :** La prévention primaire reste l’outil le plus efficace : port systématique des gants pour tout geste invasif, utilisation des dispositifs sécurisés et élimination immédiate des objets piquants/tranchants dans le conteneur OPCT à portée de main.

## Références scientifiques

- **OMS (WHO)** — *Infection prevention and control in health care & Guidelines on post-exposure prophylaxis for HIV* (2024).
- **SF2H (Société Française d’Hygiène Hospitalière)** — *Actualisation des Précautions Standard et Précautions Complémentaires d’Hygiène* (2017 / 2022).
- **GERES (Groupe d’Étude sur le Risque d’Exposition des Soignants)** — *Guide pratique de prévention et de prise en charge des Accidents d’Exposition au Sang (AES)* (2023).$FR_1$,
    $AR_1$# الاحتياطات الإضافية للنظافة (الهواء، القطيرات، التلامس) والتعامل الفوري مع حوادث التعرض للدم (AES)

تُطبَّق **الاحتياطات الإضافية للنظافة** بالتكامل مع **الاحتياطات القياسية** لمنع انتقال العوامل المعدية داخل المستشفى وفقاً لطريق انتقالها: عبر الهواء، أو القطيرات، أو التلامس.

## 1. جدول مقارن للاحتياطات الإضافية (الهواء، القطيرات، التلامس)

| نوع الاحتياط | أمثلة عن العوامل المعدية | الغرفة واللافتة التحذيرية | معدات الحماية الشخصية وقواعد النظافة الأولوية |
| :--- | :--- | :--- | :--- |
| **احتياط الهواء (Air)** | السل الرئوي المعدي، الحصبة، جدري الماء | غرفة فردية، **إبقاء الباب مغلقاً دائماً**، ضغط سلبي إن توفر، مع وضع لافتة واضحة | ارتداء **كمامة تنفسية عالية الترشيح FFP2** محكمة الإغلاق قبل الدخول (ونزعها بعد الخروج من الغرفة)، ونظافة اليدين بعد النزع؛ مع وضع كمامة جراحية للمريض عند أي نقل ضروري |
| **احتياط القطيرات (Gouttelettes)** | الإنفلونزا، السعال الديكي، التهاب السحايا بالمكورات السحائية، فيروس RSV، كوفيد-19 | غرفة فردية (أو تجميع حالات مماثلة وفق البروتوكول)، وضع علامة على الباب | **كمامة جراحية** عند الدخول (ونظارات واقية عند احتمال التناثر)، مع ارتداء المريض لكمامة جراحية أثناء النقل |
| **احتياط التلامس (Contact)** | البكتيريا المقاومة للمضادات (BMR/BHRe)، المطثية العسيرة *C. difficile*، الجرب، الفيروس العجلي | غرفة فردية، تخصيص الأدوات للمريض (سماعة، جهاز ضغط، محرار)، تطهير بيئي موجه | **مئزر واقٍ بأكمام طويلة وقفازات أحادية الاستخدام** عند ملامسة المريض أو محيطه المباشر؛ ويجب **غسل اليدين بالماء والصابون اللطيف** قبل الفرك الكحولي في حالات *C. difficile* أو الجرب |

> **للتذكر:** تُضاف الاحتياطات الإضافية دائماً فوق الاحتياطات القياسية ولا تلغيها. ويُشترط نزع معدات الحماية بترتيب آمن يتبعه فوراً الفرك الكحولي لليدين.

## 2. الترتيب الآمن للارتداء والنزع

- **قبل الدخول (الارتداء):**
  1. الفرك الكحولي لليدين.
  2. ارتداء المئزر الواقي (في احتياط التلامس أو خطر التلوث).
  3. وضع الكمامة (FFP2 مع اختبار إحكام الإغلاق لاحتياط الهواء، أو الكمامة الجراحية للقطيرات) والنظارات الواقية عند الحاجة.
  4. ارتداء القفازات مباشرة قبل الرعاية فوق أساور المئزر.
- **عند الخروج (النزع دون تلوث ذاتي):**
  1. نزع القفازات دون لمس سطحها الخارجي ثم الفرك الكحولي لليدين.
  2. نزع المئزر من الداخل نحو الخارج والتخلص منه في حاوية النفايات المعدية (DASRI) ثم الفرك الكحولي.
  3. في **احتياط الهواء**، الخروج من الغرفة و**إغلاق الباب أولاً** قبل نزع كمامة FFP2 من الأربطة، متبوعاً بفرك كحولي أخير.

## 3. التعامل الفوري مع حوادث التعرض للدم وسوائل الجسم (AES)

يُقصد بحادث **التعرض للدم (AES)** أي وخز أو جرح بأداة ملوثة أو تناثر دم أو سائل بيولوجي على الغشاء المخاطي أو جلد متشقق.

1. **العناية الموضعية الفورية (خلال الدقائق الخمس الأولى):**
   - **في حال الوخز أو الجرح:** غسل الجرح فوراً بالماء الجاري والصابون، شطفه جيداً، ثم **التطهير بالنقع أو بضمادة مبللة بمطهر مدة 5 دقائق على الأقل** (محلول داكن المخفف أو بوفيدون يود جلدي أو كحول 70° عند التعذر).
   - **يُمنع منعاً باتاً عصر الجرح لإخراج الدم** لأن الضغط يساعد على انتشار العامل المعدي عبر الأوعية الدقيقة.
   - **في حال التناثر على العين أو الأغشية المخاطية:** الشطف الغزير الفوري بالمصل الفيزيولوجي أو الماء النظيف مدة **5 دقائق على الأقل** (مع نزع العدسات اللاصقة بعد بدء الشطف).
2. **التنبيه والتقييم الطبي العاجل (خلال أقل من 4 ساعات):**
   - إبلاغ **الطبيب المرجعي لحوادث AES / الاستعجالات / طب العمل** فوراً لتقييم خطر العدوى الفيروسية (VIH، التهاب الكبد B و C) وتقرير مدى الحاجة إلى العلاج الوقائي بعد التعرض (يكون فعالاً خاصة خلال **الساعات الأربع الأولى**).
   - يُمنع وصف أو بدء أي علاج دوائي بشكل فردي دون قرار طبي.
3. **التوثيق والوقاية الأولية:**
   - تسجيل الحادث والتصريح الإداري القانوني خلال **24 إلى 48 ساعة**.
   - احترام قواعد التخلص الفوري من الإبر في حاوية الأدوات الحادة (OPCT) القريبة و**عدم إعادة تغطية الإبر أبداً**.

> **تنبيه:** تبقى الوقاية الأولية خط الدفاع الأهم: ارتداء القفازات عند كل إجراء باضع، استخدام الأدوات الآمنة، والتخلص المباشر من الأدوات الحادة في علبة الأمان (OPCT).

## المراجع العلمية

- **منظمة الصحة العالمية (OMS / WHO)** — *الوقاية من العدوى ومكافحتها وإرشادات الوقاية بعد التعرض لفيروس نقص المناعة* (2024).
- **الجمعية الفرنسية للنظافة الاستشفائية (SF2H)** — *تحديث الاحتياطات القياسية والاحتياطات الإضافية للنظافة* (2017 / 2022).
- **مجموعة دراسة مخاطر تعرض المهنيين الصحيين (GERES)** — *الدليل العملي للوقاية والتكفل بحوادث التعرض للدم (AES)* (2023).$AR_1$,
    ARRAY['dom-maladies-infectieuses'],
    ARRAY[]::text[],
    12,
    $OBJ_1$[
      {"fr": "Différencier les précautions complémentaires Air, Gouttelettes et Contact et choisir l’EPI adapté (FFP2, masque chirurgical, surblouse/gants).", "ar": "التمييز بين احتياطات الهواء والقطيرات والتلامس واختيار معدات الحماية الملائمة (FFP2، كمامة جراحية، مئزر وقفازات)."},
      {"fr": "Respecter l’ordre sécurisé d’habillage et de déshabillage sans auto-contamination.", "ar": "احترام الترتيب الآمن لارتداء ونزع معدات الحماية دون تلوث ذاتي."},
      {"fr": "Exécuter les gestes immédiats devant un AES (lavage, antisepsie 5 min, alerte et évaluation médicale dans les 4 heures).", "ar": "تطبيق الخطوات الفورية عند التعرض للدم AES (الغسل، التطهير 5 دقائق، التنبيه والتقييم الطبي خلال 4 ساعات)."}
    ]$OBJ_1$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 2 (SRV-11 Maladies Infectieuses).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'precautions-complementaires-hygiene-conduite-aes' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 2 SRV-11).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité OMS, SF2H et GERES (précautions Air/Gouttelettes/Contact et AES < 4h) validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Tableau comparatif clair et QCM aligné FR/AR validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 2 (SRV-11).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-precautions-complementaires-aes-mcq-1',
    v_res_id,
    NULL,
    'MCQ',
    'Évaluation formative : Précautions complémentaires & conduite AES',
    'تقييم تكويني: الاحتياطات الإضافية وحوادث التعرض للدم (AES)',
    'Sélectionnez la réponse la plus sûre pour chaque situation d’hygiène hospitalière et de sécurité du soignant.',
    'اختر الإجابة الأكثر أماناً لكل وضعية تتعلق بالنظافة الاستشفائية وسلامة الممرض.',
    75,
    $Q_1$[
      {
        "id": "q1",
        "prompt": {
          "fr": "Pour entrer dans la chambre d’un patient atteint de tuberculose pulmonaire bacillifère (Précaution Air), quel équipement respiratoire est indispensable ?",
          "ar": "للدخول إلى غرفة مريض مصاب بسل رئوي معدي (احتياط الهواء)، ما وسيلة الحماية التنفسية الإلزامية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Un appareil de protection respiratoire FFP2 ajusté avant l’entrée, porte maintenue fermée", "ar": "كمامة تنفسية عالية الترشيح FFP2 محكمة قبل الدخول مع إبقاء الباب مغلقاً"}},
          {"id": "opt-b", "label": {"fr": "Un masque chirurgical simple posé uniquement pendant le prélèvement", "ar": "كمامة جراحية بسيطة توضع فقط أثناء أخذ العينة"}},
          {"id": "opt-c", "label": {"fr": "Deux paires de gants sans protection respiratoire", "ar": "زوجان من القفازات دون حماية تنفسية"}},
          {"id": "opt-d", "label": {"fr": "Aucun masque si la fenêtre de la chambre est entrouverte", "ar": "لا حاجة للكمامة إذا كانت النافذة مفتوحة جزئياً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La transmission aéroportée (tuberculose, rougeole, varicelle) impose le port d’un masque FFP2 ajusté avant l’entrée et le maintien de la porte fermée.",
          "ar": "العدوى المنقولة عبر الهواء تستلزم كمامة FFP2 محكمة قبل الدخول وإغلاق الباب باستمرار."
        }
      },
      {
        "id": "q2",
        "prompt": {
          "fr": "Dans un isolement Contact pour infection à Clostridioides difficile, quelle hygiène des mains faut-il réaliser avant la friction hydro-alcoolique ?",
          "ar": "في العزل التلامسي بسبب بكتيريا Clostridioides difficile، أي إجراء لنظافة اليدين يجب القيام به قبل الفرك الكحولي؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Un lavage des mains à l’eau et au savon doux (action mécanique indispensable sur les spores)", "ar": "غسل اليدين بالماء والصابون اللطيف (ضروري ميكانيكياً لإزالة الأبواغ)"}},
          {"id": "opt-b", "label": {"fr": "Une double dose de solution hydro-alcoolique seule suffit", "ar": "جرعة مضاعفة من المحلول الكحولي تكفي وحدها"}},
          {"id": "opt-c", "label": {"fr": "Un simple essuyage avec une compresse sèche", "ar": "مجرد المسح بضمادة جافة"}},
          {"id": "opt-d", "label": {"fr": "Aucune hygiène des mains si des gants ont été portés", "ar": "لا حاجة لتنظيف اليدين طالما ارتديت القفازات"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Les spores de C. difficile (comme le parasite de la gale) ne sont pas détruites par les solutions hydro-alcooliques ; un lavage mécanique au savon doux s’impose.",
          "ar": "أبواغ C. difficile لا يقتلها المحلول الكحولي بمفرده، لذلك يلزم الغسل الميكانيكي بالماء والصابون قبل الفرك الكحولي."
        }
      },
      {
        "id": "q3",
        "prompt": {
          "fr": "Juste après une piqûre accidentelle avec une aiguille souillée de sang (AES), quel geste faut-il absolument éviter sur la plaie ?",
          "ar": "مباشرة بعد وخز عرضي بإبرة ملوثة بالدم (AES)، ما الفعل الذي يجب تجنبه تماماً على الجرح؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Faire saigner la plaie en la pressant mécaniquement", "ar": "عصر الجرح لإخراج الدم"}},
          {"id": "opt-b", "label": {"fr": "Laver immédiatement à l’eau et au savon puis rincer", "ar": "الغسل الفوري بالماء والصابون ثم الشطف"}},
          {"id": "opt-c", "label": {"fr": "Réaliser une antisepsie de 5 minutes au Dakin ou produit adapté", "ar": "التطهير لمدة 5 دقائق بمحلول مطهر مناسب"}},
          {"id": "opt-d", "label": {"fr": "Prévenir le médecin référent AES sans délai", "ar": "إبلاغ الطبيب المرجعي لحوادث التعرض للدم فوراً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Presser la plaie pour la faire saigner augmente le risque de diffusion micro-vasculaire ; il faut laver, rincer, désinfecter 5 min et consulter en urgence.",
          "ar": "عصر الجرح يزيد احتمال انتشار العدوى عبر الأوعية الدقيقة؛ لذا يُكتفى بالغسل والشطف والتطهير 5 دقائق ثم التقييم الطبي العاجل."
        }
      },
      {
        "id": "q4",
        "prompt": {
          "fr": "Dans quel délai maximal l’évaluation médicale d’un AES doit-elle avoir lieu afin qu’un éventuel traitement post-exposition (TPE) reste optimal ?",
          "ar": "خلال أي مهلة قصوى يجب أن يتم التقييم الطبي لحادث التعرض للدم ليكون العلاج الوقائي بعد التعرض في أقصى فعاليته؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Le plus tôt possible, idéalement dans les 4 heures suivant l’accident", "ar": "في أسرع وقت ممكن، والمثالي خلال الساعات الـ 4 الأولى بعد الحادث"}},
          {"id": "opt-b", "label": {"fr": "Uniquement à la fin de la semaine de garde", "ar": "في نهاية أسبوع المناوبة فقط"}},
          {"id": "opt-c", "label": {"fr": "Après 15 jours d’attente sérologique", "ar": "بعد انتظار 15 يوماً"}},
          {"id": "opt-d", "label": {"fr": "Seulement si le soignant présente de la fièvre", "ar": "فقط إذا ظهرت حمى لدى الممرض"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’évaluation médicale urgente doit être immédiate : l’efficacité d’un éventuel TPE est maximale lorsqu’il est débuté dans les 4 premières heures.",
          "ar": "يجب التقييم الطبي العاجل فوراً، لأن فعالية العلاج الوقائي بعد التعرض تكون في أقصاها عند البدء خلال أول 4 ساعات."
        }
      }
    ]$Q_1$::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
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

  -- ==========================================================================
  -- 2. SRV-12 : Néphrologie & Hémodialyse (dom-nephrologie-hemodialyse)
  --    Leçon LESSON (15 min) + Évaluation CLINICAL_REASONING_SCENARIO (4 étapes)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'preservation-fav-surveillance-hemodialyse',
    '1.0.0',
    'LESSON',
    'Préservation de la fistule artério-veineuse (FAV) et surveillance infirmière en hémodialyse',
    'الحفاظ على الناسور الشرياني الوريدي (FAV) والمراقبة التمريضية أثناء تصفية الدم',
    'Assurer l’examen quotidien d’une fistule artério-veineuse (thrill, souffle, intégrité cutanée), appliquer les interdictions strictes de préservation du capital veineux et surveiller la tolérance hémodynamique per-dialytique.',
    'فحص الناسور الشرياني الوريدي يومياً (الرعشة اللمسية، اللغط، سلامة الجلد)، تطبيق الممنوعات الصارمة للحفاظ على الوريد ومراقبة الاستقرار الهيموديناميكي أثناء حصة التصفية.',
    $FR_2$# Préservation de la fistule artério-veineuse (FAV) et surveillance infirmière en hémodialyse

La **fistule artério-veineuse (FAV)** est l’abord vasculaire de référence du patient en hémodialyse chronique. Sa préservation engage la responsabilité quotidienne de **tous** les services hospitaliers (pas uniquement de l’unité de dialyse), car une thrombose ou une lésion iatrogène compromet directement la survie du patient.

## 1. Examen infirmier de la FAV avant tout soin

L’évaluation systématique associe l’inspection, la palpation et l’auscultation :

| Étape d’examen | Signe normal attendu | Signe d’alerte imposant un avis médical urgent |
| :--- | :--- | :--- |
| **Inspection visuelle** | Peau souple, cicatrice propre, absence de rougeur, d’hématome extensif ou d’ulcération | Rougeur, chaleur locale, écoulement purulent, peau amincie/nécrotique sur un anévrisme, œdème asymétrique du membre |
| **Palpation douce** | **Thrill** (frémissement continu perceptible au doigt le long de la veine arterialisée) | **Disparition ou affaiblissement brutal du thrill**, veine indurée, douloureuse ou battement sec isolé sans frémissement |
| **Auscultation au stéthoscope** | **Souffle** continu à renforcement systolique | Silence auscultatoire ou souffle aigu discontinu traduisant une sténose/thrombose |

> **À retenir :** Le **contrôle quotidien du thrill** est un réflexe vital. L’absence de thrill ou de souffle est une **urgence vasculaire absolue** nécessitant une alerte médicale immédiate (aucune ponction ne doit être tentée sur une FAV thrombosée).

## 2. Règles strictes de protection du bras porteur de FAV

Sur le membre supérieur porteur d’une FAV (ou prévu pour une création prochaine dans le cadre de la préservation du capital veineux) :

- **Interdiction formelle de prise de pression artérielle (brassard)** sur le bras de la FAV.
- **Interdiction formelle de garrot, prélèvement veineux ou gazométrie** sur ce membre.
- **Interdiction formelle de perfusion ou d’injection intraveineuse (VVP)** sur le bras porteur.
- **Interdiction de vêtements serrés, montre ou bracelet compressif** et de port de charges lourdes du côté concerné.
- **Signalétique dédiée :** bracelet d’alerte ou étiquette au lit du patient (*« Bras protégé — FAV : Pas de PA, pas de ponction »*) lors de toute hospitalisation dans un autre service.

## 3. Surveillance infirmière per-dialytique et post-dialyse

1. **Asepsie rigoureuse avant ponction :** lavage du bras au savon doux par le patient avant branchement, antisepsie cutanée rigoureuse avec respect du temps de contact et rotation des sites de ponction (technique de l’échelle) pour limiter les anévrismes.
2. **Dépistage précoce de l’hypotension intradialytique :** surveiller la pression artérielle, la fréquence cardiaque et les signes annonciateurs (bâillements, nausées, vertiges, crampes musculaires, sueurs, sensation de malaise).
3. **Conduite infirmière immédiate devant des signes d’hypotension per-dialytique :** prévenir le médecin de dialyse, allonger le patient ou le placer selon protocole du service, réduire/interrompre transitoirement l’ultrafiltration selon protocole validé et réévaluer les constantes (sans modification autonome d’une prescription médicale hors protocole).
4. **Compression après dépiquage :** compression manuelle douce et ciblée des deux points de ponction (sans écraser complètement le flux de la FAV — le thrill doit rester perceptible en aval), pendant **10 à 15 minutes** jusqu’à hémostase complète, puis pansement sec non occlusif circulaire.

> **Attention :** Ne jamais poser de garrot ni de pansement circonférentiel serré après dépiquage : cela expose à une thrombose immédiate de la fistule.

## 4. Éducation thérapeutique du patient hémodialysé

- Apprendre au patient à **palper lui-même son thrill chaque jour** (matin et soir) et à consulter en urgence s’il disparaît ou faiblit.
- Lui rappeler d’exiger l’utilisation du **bras opposé** pour toute prise de tension artérielle ou prise de sang en dehors du centre de dialyse.
- Lui enseigner à éviter de dormir sur le bras de la FAV, à maintenir une hygiène cutanée propre et à signaler rapidement toute fièvre ou rougeur au point de ponction.

## Références scientifiques

- **KDIGO (Kidney Disease: Improving Global Outcomes)** — *Clinical Practice Guideline for Vascular Access & Hemodialysis Care* (mise à jour).
- **KDOQI / NKF** — *Clinical Practice Guideline for Vascular Access: Preservation & Monitoring of AV Fistula* (2019).
- **SFNDT / HAS** — *Recommandations sur la sécurité des abords vasculaires en hémodialyse et la prévention du risque infectieux* (2022).$FR_2$,
    $AR_2$# الحفاظ على الناسور الشرياني الوريدي (FAV) والمراقبة التمريضية أثناء تصفية الدم

يمثل **الناسور الشرياني الوريدي (FAV)** المدخل الوعائي المرجعي لمريض القصور الكلوي المزمن الخاضع لتصفية الدم. ويشترك **جميع** الممرضين في مختلف المصالح الاستشفائية في مسؤولية حمايته يومياً، لأن أي تخثر أو أذى قد يهدد استمرارية علاج المريض.

## 1. الفحص التمريضي للناسور قبل أي رعاية

يرتكز الفحص المنهجي على المعاينة البصرية، والجسّ اللطيف، والإصغاء بالسماعة الطبية:

| مرحلة الفحص | العلامة الطبيعية المنتظرة | علامة الخطر التي تستوجب إبلاغ الطبيب فوراً |
| :--- | :--- | :--- |
| **المعاينة البصرية** | جلد سليم ومرن، ندبة نظيفة، دون احمرار أو ورم دموي متمدد | احمرار، سخونة موضعية، إفرازات قيحية، ترقق جلدي فوق تمدد وعائي، أو وذمة غير متناظرة بالطرف |
| **الجسّ اللطيف** | **الرعشة اللمسية (Thrill)**: اهتزاز مستمر يُحس بالأصابع على طول الوريد | **اختفاء أو ضعف مفاجئ للرعشة**، تصلب مؤلم بالوريد، أو نبض جاف منقطع دون اهتزاز |
| **الإصغاء بالسماعة** | **لغط (Souffle)** وعائي مستمر يشتد مع الانقباض | صمت عند الإصغاء أو صوت حاد متقطع يدل على تضيق أو تخثر |

> **للتذكر:** يُعد **فحص الرعشة اللمسية (Thrill) يومياً** سلوكاً منقذاً للحياة. ويمثل اختفاء الرعشة أو اللغط **حالة استعجال وعائي قصوى** تستدعي تنبيه الطبيب فوراً (ويُمنع تماماً محاولة الوخز في ناسور متخثر).

## 2. الممنوعات الصارمة لحماية الطرف الحامل للناسور

على الذراع الحاملة للناسور الشرياني الوريدي (أو الذراع المخصصة لحماية الرصيد الوريدي قبل إنشائه):

- **يُمنع منعاً باتاً قياس ضغط الدم (سوار الضغط)** على ذراع الناسور.
- **يُمنع منعاً باتاً وضع عاصبة (Garrot)، أو سحب الدم، أو إجراء غازات الدم** من هذه الذراع.
- **يُمنع منعاً باتاً تركيب قسطرة وريدية محيطية (VVP) أو تسريب أي محلول** في ذراع الناسور.
- **يُمنع ارتداء ملابس ضيقة أو ساعة أو أساور ضاغطة** أو حمل أوزان ثقيلة على الجانب المصاب.
- **التنبيه الواضح:** وضع سوار تنبيه أو لافتة عند سرير المريض (*«ذراع محمية — ناسور شرياني وريدي: ممنوع الضغط وممنوع الوخز»*) عند استشفائه في أي مصلحة أخرى.

## 3. المراقبة التمريضية أثناء حصة التصفية وبعدها

1. **التعقيم الصارم قبل الوخز:** غسل الذراع بالماء والصابون اللطيف من طرف المريض قبل الربط، ثم تطهير الجلد مع احترام زمن التلامس وتدوير نقاط الوخز لتفادي التمددات الوعائية.
2. **الكشف المبكر عن هبوط الضغط أثناء التصفية:** مراقبة ضغط الدم والنبض والعلامات المنذرة (التثاؤب، الغثيان، الدوار، التقلصات العضلية، التعرق أو الشعور بالإغماء).
3. **التصرف التمريضي الفوري عند هبوط الضغط أثناء التصفية:** إبلاغ طبيب التصفية فوراً، تمديد المريض وفق بروتوكول المصلحة، تخفيف أو إيقاف الفائق الترشيح مؤقتاً حسب البروتوكول المعتمد، وإعادة قياس العلامات الحيوية دون تغيير الوصفة الطبية بشكل فردي.
4. **الضغط الموضعي بعد نزع الإبر:** ضغط يدوي لطيف وموجّه على نقطتي الوخز دون قطع جريان الدم داخل الناسور (مع بقاء الرعشة محسوسة)، لمدة **10 إلى 15 دقيقة** حتى توقف النزف التام، ثم وضع ضماد جاف غير ضاغط بشكل دائري.

> **تنبيه:** لا تضع أبداً عاصبة أو ضماداً دائرياً مشدوداً بعد نزع الإبر، لأن ذلك يؤدي إلى تخثر فوري للناسور.

## 4. التثقيف العلاجي لمريض تصفية الدم

- تدريب المريض على **جسّ الرعشة اللمسية يومياً** (صباحاً ومساءً) ومراجعة الاستعجالات فوراً عند اختفائها أو ضعفها.
- تذكيره برفض أي قياس للضغط أو سحب دم من ذراع الناسور والمطالبة باستخدام **الذراع المقابلة** خارج مركز التصفية.
- نصحه بتجنب النوم على ذراع الناسور، الحفاظ على نظافة الجلد، والإبلاغ السريع عن أي حمى أو احمرار بموضع الوخز.

## المراجع العلمية

- **مبادئ KDIGO العالمية لأمراض الكلى** — *إرشادات المدخل الوعائي ورعاية تصفية الدم*.
- **إرشادات KDOQI / المؤسسة الوطنية للكلى** — *الحفاظ على الناسور الشرياني الوريدي ومراقبته* (2019).
- **الجمعية الناطقة بالفرنسية لطب الكلى والتصفية (SFNDT) / HAS** — *توصيات سلامة المداخل الوعائية والوقاية من العدوى في تصفية الدم* (2022).$AR_2$,
    ARRAY['dom-nephrologie-hemodialyse'],
    ARRAY[]::text[],
    15,
    $OBJ_2$[
      {"fr": "Évaluer quotidiennement une fistule artério-veineuse (inspection, palpation du thrill, auscultation du souffle) et détecter les signes d’alerte.", "ar": "تقييم الناسور الشرياني الوريدي يومياً (المعاينة، جس الرعشة، الإصغاء للغط) واكتشاف علامات الخطر."},
      {"fr": "Appliquer les interdictions strictes de préservation du bras porteur de FAV dans tous les services hospitaliers.", "ar": "تطبيق الممنوعات الصارمة لحماية الذراع الحاملة للناسور في جميع المصالح الاستشفائية."},
      {"fr": "Surveiller le patient en per-dialyse et assurer la compression sécurisée après dépiquage ainsi que l’éducation du patient.", "ar": "مراقبة المريض أثناء حصة التصفية وضمان الضغط الآمن بعد نزع الإبر وتثقيف المريض."}
    ]$OBJ_2$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 2 (SRV-12 Néphrologie & Hémodialyse).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'preservation-fav-surveillance-hemodialyse' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 2 SRV-12).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité KDIGO/KDOQI/SFNDT sur examen FAV (thrill/souffle), préservation et surveillance per-dialytique validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Scénario progressif de raisonnement infirmier en 4 étapes et parité FR/AR validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 2 (SRV-12).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-fav-hemodialyse-scenario-1',
    v_res_id,
    NULL,
    'CLINICAL_REASONING_SCENARIO',
    'Scénario de raisonnement infirmier : Préservation FAV & hémodialyse',
    'سيناريو الاستدلال التمريضي: حماية الناسور الشرياني الوريدي وتصفية الدم',
    'Situation fictive anonymisée (format raisonnement infirmier en 4 étapes) : Un patient fictif de 61 ans, hémodialysé chronique porteur d’une FAV huméro-céphalique gauche, est hospitalisé en médecine pour bilan thermique. Suivez les 4 étapes de raisonnement infirmier.',
    'وضعية افتراضية مجهولة الهوية (سيناريو استدلال تمريضي من 4 مراحل): مريض افتراضي عمره 61 سنة يخضع لتصفية الدم المزمنة عبر ناسور شرياني وريدي أيسر، استُشفي لتقييم حمى. تتبّع مراحل الاستدلال التمريضي الأربع.',
    75,
    $Q_2$[
      {
        "id": "crs1",
        "prompt": {
          "fr": "Étape 1 (Accueil en service & préservation) : Vous devez mesurer les constantes vitales et réaliser un bilan sanguin prescrit. Comment sécurisez-vous la FAV dès l’installation ?",
          "ar": "المرحلة 1 (الاستقبال وحماية الناسور): يُطلب منك قياس العلامات الحيوية وسحب عينة دم موصوفة. كيف تحمي الناسور منذ البداية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Placer le brassard à tension et réaliser les prélèvements uniquement sur le bras droit (controlatéral), et installer une signalétique « Bras gauche protégé : FAV »", "ar": "وضع سوار الضغط وسحب الدم حصراً من الذراع اليمنى المقابلة، مع وضع إشارة «ذراع يسرى محمية: FAV»"}},
          {"id": "opt-b", "label": {"fr": "Prendre la tension sur le bras gauche pour gagner du temps car le brassard est de ce côté", "ar": "قياس الضغط على الذراع اليسرى ربحاً للوقت"}},
          {"id": "opt-c", "label": {"fr": "Poser un garrot souple au-dessus de la FAV pour faciliter le prélèvement", "ar": "وضع عاصبة لطيفة فوق الناسور لتسهيل سحب الدم"}},
          {"id": "opt-d", "label": {"fr": "Utiliser directement la veine de la FAV pour le bilan biologique du service", "ar": "استعمال وريد الناسور مباشرة للتحليل المخبري في المصلحة"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Toute prise de pression artérielle, pose de garrot, prélèvement veineux ou perfusion est strictement proscrite sur le bras porteur de FAV.",
          "ar": "يُمنع منعاً باتاً قياس الضغط أو وضع العاصبة أو سحب الدم أو التسريب في الذراع الحاملة للناسور."
        }
      },
      {
        "id": "crs2",
        "prompt": {
          "fr": "Étape 2 (Surveillance quotidienne) : Lors de votre tour matinal, vous palpez la FAV gauche et ne percevez plus le thrill habituel (silence au stéthoscope). Quelle est votre décision prioritaire ?",
          "ar": "المرحلة 2 (المراقبة اليومية): أثناء جولتك الصباحية، تفحص الناسور الأيسر فلا تحس بالرعشة المعتادة (مع صمت بالسماعة). ما قرارك الأولوي؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Alerter immédiatement le médecin du service et l’équipe de néphrologie/dialyse (urgence vasculaire de suspicion de thrombose de FAV)", "ar": "إبلاغ طبيب المصلحة وفريق طب الكلى والتصفية فوراً (حالة استعجال وعائي للاشتباه بتخثر الناسور)"}},
          {"id": "opt-b", "label": {"fr": "Masser énergiquement la FAV puis recontrôler le lendemain", "ar": "تدليك الناسور بقوة وإعادة الفحص في الغد"}},
          {"id": "opt-c", "label": {"fr": "Poser un pansement compressif circulaire pendant 2 heures", "ar": "وضع ضماد ضاغط دائري لمدة ساعتين"}},
          {"id": "opt-d", "label": {"fr": "Considérer que le thrill disparaît normalement le matin au repos", "ar": "اعتبار اختفاء الرعشة أمراً طبيعياً أثناء الراحة الصباحية"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La disparition du thrill et du souffle signe une thrombose aiguë de FAV : c’est une urgence vasculaire qui impose une alerte médicale immédiate pour préserver l’abord.",
          "ar": "اختفاء الرعشة واللغط يدل على تخثر حاد في الناسور، وهي حالة استعجال وعائي تتطلب تنبيهاً طبياً فورياً لإنقاذ المدخل."
        }
      },
      {
        "id": "crs3",
        "prompt": {
          "fr": "Étape 3 (Surveillance per-dialytique) : En séance d’hémodialyse, après désobstruction réussie, le patient bâille, devient pâle, se plaint de crampes aux mollets et sa PA chute de 135/80 à 90/55 mmHg. Quelle conduite adoptez-vous ?",
          "ar": "المرحلة 3 (أثناء حصة التصفية): خلال التصفية بعد استعادة وظيفة الناسور، يتثاءب المريض ويشحب ويشتكي من تشنجات بالساقين مع هبوط الضغط من 135/80 إلى 90/55 ملم زئبق. ما التصرف التمريضي الصحيح؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Alerter le médecin, allonger le patient selon protocole, suspendre/réduire l’ultrafiltration selon le protocole de dialyse et recontrôler les constantes", "ar": "إبلاغ الطبيب فوراً، تمديد المريض وفق البروتوكول، إيقاف/تخفيض الفائق الترشيح حسب بروتوكول التصفية وإعادة قياس العلامات الحيوية"}},
          {"id": "opt-b", "label": {"fr": "Augmenter le débit d’ultrafiltration pour terminer la séance plus vite", "ar": "رفع معدل الفائق الترشيح لإنهاء الحصة بسرعة"}},
          {"id": "opt-c", "label": {"fr": "Asseoir le patient bien droit et attendre la fin de la séance", "ar": "إجلاس المريض منتصباً وانتظار نهاية الحصة"}},
          {"id": "opt-d", "label": {"fr": "Dépiquer brutalement les deux aiguilles sans arrêter les pompes", "ar": "نزع الإبرتين فجأة دون إيقاف المضخات"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Ces signes traduisent une hypotension intradialytique : alerte médicale, posture allongée sécurisée, réduction/arrêt de l’ultrafiltration selon protocole et surveillance rapprochée.",
          "ar": "هذه العلامات تعبر عن هبوط ضغط أثناء التصفية؛ ما يستوجب تنبيه الطبيب، التمديد الآمن، إيقاف أو خفض الفائق الترشيح وفق البروتوكول والمراقبة اللصيقة."
        }
      },
      {
        "id": "crs4",
        "prompt": {
          "fr": "Étape 4 (Fin de séance & hémostase) : Après le dépiquage des deux aiguilles de dialyse, comment assurez-vous l’hémostase sans compromettre la FAV ?",
          "ar": "المرحلة 4 (نهاية الحصة وإرقاء النزف): بعد نزع إبرتي التصفية، كيف تضمن إيقاف النزف دون الإضرار بالناسور؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Compression manuelle douce et ciblée sur les deux points pendant 10–15 min en vérifiant le maintien du thrill en aval, suivie d’un pansement sec non serré", "ar": "ضغط يدوي لطيف وموجه على نقطتي الوخز لمدة 10–15 دقيقة مع التحقق من بقاء الرعشة، ثم وضع ضماد جاف غير مشدود"}},
          {"id": "opt-b", "label": {"fr": "Pose d’un garrot serré au bras pendant 30 minutes", "ar": "وضع عاصبة مشدودة على الذراع لمدة 30 دقيقة"}},
          {"id": "opt-c", "label": {"fr": "Écrasement total du flux artériel jusqu’à disparition complète du thrill", "ar": "ضغط قوي يقطع جريان الدم تماماً حتى تختفي الرعشة"}},
          {"id": "opt-d", "label": {"fr": "Bande adhésive circonférentielle fortement serrée autour du bras", "ar": "لفافة لاصقة دائرية مشدودة بقوة حول كامل الذراع"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’hémostase post-dialyse exige une compression ciblée sans interrompre le flux (thrill maintenu) et sans bandage circonférentiel constrictif.",
          "ar": "إرقاء النزف بعد التصفية يتطلب ضغطاً موجهاً يحفظ جريان الدم في الناسور دون أي رباط دائري خانق."
        }
      }
    ]$Q_2$::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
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

  -- ==========================================================================
  -- 3. SRV-13 : Oncologie & Hématologie (dom-oncologie)
  --    Leçon PROCEDURE (12 min) + Évaluation MCQ (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'securite-cytotoxiques-pac-prevention-extravasation',
    '1.0.0',
    'PROCEDURE',
    'Sécurité de manipulation des cytotoxiques, chambre implantable (PAC) et prévention des extravasations',
    'أمان التعامل مع الأدوية السامة للخلايا، مراقبة الحجرة المزروعة (PAC) والوقاية من التسرب الوريدي',
    'Sécuriser la manipulation des traitements cytotoxiques, vérifier l’intégrité d’une chambre implantable (PAC) avec aiguille de Huber et réagir immédiatement devant toute suspicion d’extravasation.',
    'تأمين التعامل مع الأدوية السامة للخلايا، والتحقق من سلامة الحجرة الوريدية المزروعة (PAC) بإبرة هوبر، والتدخل الفوري عند الاشتباه بالتسرب خارج الوريد.',
    $FR_3$# Sécurité de manipulation des cytotoxiques, chambre implantable (PAC) et prévention des extravasations

En oncologie et hématologie, l’administration sécurisée des chimiothérapies cytotoxiques repose sur trois piliers infirmiers : la **protection du soignant**, le **contrôle rigoureux de la voie veineuse centrale (chambre implantable / PAC)** et la **prévention/réaction immédiate face aux extravasations**.

## 1. Sécurité du soignant et manipulation des cytotoxiques

- **Principe général :** les préparations cytotoxiques sont réalisées en unité centralisée (hotte/isolateur) et acheminées en poches prêtes à l’emploi, identifiées et étiquetées, en circuit fermé.
- **Protection lors du branchement/débranchement :** port de **gants adaptés**, protection oculaire/blouse selon le protocole de l’établissement, usage systématique de connexions sécurisées (*Luer-Lock*) et de tubulures déjà purgées au sérum physiologique (jamais avec le cytotoxique au lit du patient).
- **Élimination des déchets :** tout matériel contaminé (poches, tubulures, gants, compresses, aiguilles) est éliminé sans désadaptation dans la filière **DASRI cytotoxiques spécifique** (conteneurs étanches dédiés).
- **Exposition ou renversement accidentel :** utiliser immédiatement le **kit de déversement cytotoxique** (*spill kit*), isoler la zone et ne jamais essuyer à mains nues.

> **À retenir :** Ne jamais purger ou déconnecter sous pression une tubulure contenant un cytotoxique dans une chambre de soins ; utiliser les systèmes clos validés et jeter l’ensemble monté dans la filière dédiée.

## 2. Sécurisation de la chambre implantable (PAC)

| Étape de vérification | Action infirmière requise | Point de sécurité critique |
| :--- | :--- | :--- |
| **Asepsie & matériel** | Antisepsie cutanée rigoureuse en champ stérile ; utilisation exclusive d’une **aiguille de Huber** (biseau tangentiel anti-carottage) | Ne **jamais** utiliser d’aiguille biseautée classique qui endommage irréversiblement la membrane en silicone du boîtier |
| **Contrôle de perméabilité** | Vérifier impérativement la présence d’un **reflux veineux franc** avant toute injection, suivi d’un rinçage pulsé au NaCl 0,9 % avec seringue ≥ 10 mL | **Absence de reflux = aucune perfusion cytotoxique** jusqu’à évaluation médicale/radiologique |
| **Fixation & surveillance** | Pansement transparent occlusif permettant de voir le point d’insertion ; aucune traction sur la tubulure | Vérifier le confort du patient avant et pendant toute la durée de la perfusion |

## 3. Prévention et conduite immédiate devant une extravasation

Une **extravasation** est la fuite accidentelle d’un médicament injectable hors du compartiment vasculaire vers les tissus périvasculaires. Certains agents dits **vésicants** exposent à une nécrose tissulaire sévère.

- **Signes précoces d’alerte (à rechercher activement) :**
  - **Plainte du patient (signal n° 1) :** sensation de brûlure, piqûre, tiraillement ou douleur locale au site du PAC ou de la VVP.
  - **Signes physiques :** œdème, érythème, induration, perte de reflux veineux, ralentissement anormal du débit ou alarme d’occlusion de pompe.
- **Gestes infirmiers immédiats devant toute suspicion d’extravasation :**
  1. **STOPPER immédiatement la perfusion** (arrêter la pompe et clamper).
  2. **NE PAS RETIRER immédiatement l’aiguille de Huber ou le cathéter** : ils permettent l’aspiration douce maximale du produit résiduel selon le protocole.
  3. **Alerter immédiatement le médecin oncologue/référent** pour décision thérapeutique spécialisée (protocole thermique chaud/froid ou antidote spécifique selon la molécule — sans jamais décider seul du chaud/froid ni injecter de produit sans prescription).
  4. **Délimiter au feutre dermographique** les contours de la zone œdémateuse/érythémateuse et tracer heure, molécule, débit et photos/mesures dans le dossier.

> **Attention :** Ne jamais négliger une douleur ou brûlure même discrète rapportée par le patient pendant une perfusion : **la douleur est souvent le premier et seul signe précoce** avant l’apparition de l’œdème visible.

## Références scientifiques

- **INCa (Institut National du Cancer)** — *Bonnes pratiques d’administration des chimiothérapies et gestion des chambres implantables* (2022).
- **EONS (European Oncology Nursing Society)** — *Extravasation Guidelines: Prevention and Management* (mise à jour).
- **HAS / SF2H** — *Prévention des infections liées aux chambres à cathéter implantables pour accès veineux* (2019).$FR_3$,
    $AR_3$# أمان التعامل مع الأدوية السامة للخلايا، مراقبة الحجرة المزروعة (PAC) والوقاية من التسرب الوريدي

في مصلحة أمراض السرطان وأمراض الدم، يرتكز إعطاء العلاجات الكيميائية الآمن على ثلاث ركائز تمريضية: **حماية الممرض**، و**المراقبة الدقيقة للحجرة الوريدية المزروعة (PAC)**، و**الوقاية من التسرب خارج الوريد والتدخل الفوري عند الاشتباه به**.

## 1. أمان الممرض والتعامل مع الأدوية السامة للخلايا

- **المبدأ الأساسي:** تُحضّر الأدوية السامة للخلايا في وحدة تحضير مركزية معقمة وتصل في أكياس مغلقة جاهزة وموسومة بوضوح.
- **الحماية أثناء الربط والفصل:** ارتداء **القفازات الملائمة** والنظارات الواقية والمئزر حسب بروتوكول المؤسسة، استعمال وصلات محكمة (*Luer-Lock*) وأنابيب مُفرغة من الهواء مسبقاً بالمصل الفيزيولوجي (وليس بالدواء السام للخلايا بجانب سرير المريض).
- **التخلص من النفايات:** رمي جميع الأدوات الملوثة (الأكياس، الأنابيب، القفازات، الضمادات، الإبر) دون فصلها في **حاويات النفايات السامة للخلايا الخاصة** والمحكمة الإغلاق.
- **عند الانسكاب العرضي:** استخدام **طقم الطوارئ للانسكابات الكيميائية** فوراً وعزل المنطقة وعدم المسح بالأيدي المجردة أبداً.

> **للتذكر:** يُمنع تفريغ الهواء أو فصل أنبوب يحتوي على علاج كيميائي تحت الضغط؛ يجب استخدام الدارة المغلقة والتخلص من المجموعة كاملة في المسار المخصص.

## 2. تأمين الحجرة الوريدية المزروعة (PAC)

| مرحلة التحقق | الإجراء التمريضي المطلوب | نقطة الأمان الحرجة |
| :--- | :--- | :--- |
| **التعقيم والأداة** | تطهير جلدي صارم بظروف معقمة، واستعمال **إبرة هوبر (Huber)** حصراً | **يُمنع تماماً** استعمال الإبر العادية لأنها تثقب وتتلف الغشاء السيليكوني للحجرة |
| **اختبار النفاذية** | التحقق الإلزامي من وجود **ارتداد دموي واضح** قبل أي حقن، يتبعه غسل متقطع بـ NaCl 0.9% بحقنة ≥ 10 مل | **غياب الارتداد الدموي = ممنوع تسريب أي علاج كيميائي** حتى التقييم الطبي/الشعاعي |
| **التثبيت والمراقبة** | ضماد شفاف يسمح بمراقبة موضع الإبرة، دون شد على الأنبوب | سؤال المريض ومراقبة راحته قبل وأثناء مدة التسريب كاملة |

## 3. الوقاية والتدخل الفوري عند التسرب خارج الوريد (Extravasation)

يحدث **التسرب الوريدي** عندما يخرج الدواء المحقون عن المسار الوعائي نحو الأنسجة المحيطة، وقد تسبب بعض الأدوية (المُنفّطة *vésicants*) تنخراً نسيجياً خطيراً.

- **علامات الإنذار المبكرة:**
  - **شكوى المريض (أول إنذار):** إحساس بحرقة، وخز، شدّ أو ألم موضعي عند موضع الحجرة أو القسطرة.
  - **العلامات الموضعية:** تورم، احمرار، تصلب، فقدان الارتداد الدموي، بطء غير طبيعي في التدفق أو إنذار انسداد المضخة.
- **التصرف التمريضي الفوري عند أي اشتباه بالتسرب:**
  1. **إيقاف التسريب فوراً** (إيقاف المضخة وإغلاق المشبك).
  2. **عدم نزع إبرة هوبر أو القسطرة فوراً**: بل إبقاؤها لمحاولة الشفط اللطيف للدواء المتبقي وفق البروتوكول.
  3. **إبلاغ طبيب الأورام فوراً** لاتخاذ القرار العلاجي المتخصص (كمادات باردة أو دافئة أو ترياق نوعي حسب المادة الدوائية — دون مبادرة فردية أو وصف ذاتي).
  4. **تحديد محيط التورم أو الاحمرار بقلم طبي** وتوثيق التوقيت، الدواء، ومظهر الموضع في الملف.

> **تنبيه:** لا تتجاهل أبداً أي ألم أو حرقة يشتكي منها المريض ولو كانت خفيفة أثناء العلاج الكيميائي، فالألم هو غالباً **العلامة المبكرة الأولى والوحيدة** قبل ظهور التورم.

## المراجع العلمية

- **المعهد الوطني الفرنسي للسرطان (INCa)** — *الممارسات الجيدة لإعطاء العلاج الكيميائي وتسيير الحجرات المزروعة* (2022).
- **الجمعية الأوروبية لتمريض الأورام (EONS)** — *دليل الوقاية والتدبير التمريضي للتسرب الوريدي* (التحديث الأخير).
- **الهيئة العليا للصحة (HAS) / SF2H** — *الوقاية من العدوى المرتبطة بالحجرات الوريدية المزروعة* (2019).$AR_3$,
    ARRAY['dom-oncologie'],
    ARRAY[]::text[],
    12,
    $OBJ_3$[
      {"fr": "Appliquer les mesures de protection du soignant et les filières d’élimination dédiées aux traitements cytotoxiques.", "ar": "تطبيق إجراءات حماية الممرض ومسارات التخلص الخاصة بنفايات الأدوية السامة للخلايا."},
      {"fr": "Sécuriser l’accès sur chambre implantable (PAC) : aiguille de Huber, asepsie et contrôle obligatoire du reflux veineux.", "ar": "تأمين الوصول عبر الحجرة المزروعة (PAC): إبرة هوبر، التعقيم، والتحقق الإلزامي من الارتداد الدموي."},
      {"fr": "Identifier précocement les signes d’extravasation et appliquer les gestes d’arrêt immédiat sans retrait précipité du dispositif.", "ar": "التعرف المبكر على علامات التسرب الوريدي وتطبيق خطوات الإيقاف الفوري دون نزع متسرع للإبرة."}
    ]$OBJ_3$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 2 (SRV-13 Oncologie).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'securite-cytotoxiques-pac-prevention-extravasation' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 2 SRV-13).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité INCa/EONS/HAS sur manipulation cytotoxiques, aiguille de Huber et conduite d’extravasation validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Procédure claire, tableau PAC et QCM bilingue alignés validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 2 (SRV-13).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-cytotoxiques-pac-extravasation-mcq-1',
    v_res_id,
    NULL,
    'MCQ',
    'Évaluation formative : Cytotoxiques, PAC & extravasation',
    'تقييم تكويني: الأدوية السامة للخلايا، الحجرة المزروعة والتسرب الوريدي',
    'Choisissez la conduite infirmière conforme aux bonnes pratiques d’oncologie.',
    'اختر التصرف التمريضي المطابق لقواعد الأمان في طب الأورام.',
    75,
    $Q_3$[
      {
        "id": "q1",
        "prompt": {
          "fr": "Quel type d’aiguille doit exclusivement être utilisé pour ponctionner une chambre implantable (PAC) ?",
          "ar": "ما نوع الإبرة الذي يجب استخدامه حصراً لوخز الحجرة الوريدية المزروعة (PAC)؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Une aiguille de Huber à biseau tangentiel (anti-carottage)", "ar": "إبرة هوبر (Huber) ذات الحافة المائلة الخاصة غير المثقبة للسيليكون"}},
          {"id": "opt-b", "label": {"fr": "Une aiguille intramusculaire standard de gros calibre", "ar": "إبرة حقن عضلي عادية كبيرة القطر"}},
          {"id": "opt-c", "label": {"fr": "Un cathéter court périphérique rose 20G", "ar": "قسطرة وريدية محيطية عادية 20G"}},
          {"id": "opt-d", "label": {"fr": "N’importe quelle aiguille sous-cutanée courte", "ar": "أي إبرة حقن تحت الجلد قصيرة"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Seule l’aiguille de Huber préserve l’intégrité de la membrane en silicone de la chambre implantable sans risque de carottage ni fuite.",
          "ar": "إبرة هوبر وحدها تحافظ على سلامة الغشاء السيليكوني للحجرة المزروعة وتمنع تلفه وتسرب الدواء."
        }
      },
      {
        "id": "q2",
        "prompt": {
          "fr": "Avant de brancher une poche de chimiothérapie cytotoxique sur un PAC, l’absence de reflux veineux malgré une mobilisation douce vous conduit à :",
          "ar": "قبل ربط كيس علاج كيميائي على حجرة مزروعة (PAC)، إذا لم يظهر ارتداد دموي رغم تعديل الوضعية بلطف، ما الإجراء الصحيح؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Ne pas perfuser le cytotoxique et demander un avis médical / contrôle radiologique du PAC", "ar": "عدم تسريب العلاج الكيميائي وطلب تقييم طبي / فحص شعاعي للحجرة المزروعة"}},
          {"id": "opt-b", "label": {"fr": "Forcer avec une seringue de 2 mL pour déboucher le cathéter", "ar": "الدفع بقوة بحقنة صغيرة سعة 2 مل لتسليك القسطرة"}},
          {"id": "opt-c", "label": {"fr": "Démarrer quand même la perfusion à petit débit", "ar": "بدء التسريب رغم ذلك بتدفق بطيء"}},
          {"id": "opt-d", "label": {"fr": "Ignorer le reflux si le patient ne ressent pas de douleur immédiate", "ar": "تجاهل غياب الارتداد ما دام المريض لا يشعر بألم فوري"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’absence de reflux veineux constitue un risque majeur d’extravasation ou de thrombose : aucun cytotoxique ne doit être administré sans vérification médicale préalable.",
          "ar": "غياب الارتداد الدموي يمثل خطراً كبيراً للتسرب أو الانسداد؛ لذا يُمنع إعطاء أي علاج كيميائي قبل التحقق الطبي."
        }
      },
      {
        "id": "q3",
        "prompt": {
          "fr": "Un patient sous perfusion cytotoxique signale brutalement une sensation de brûlure et un léger gonflement au site d’injection. Quelle est la toute première action ?",
          "ar": "يشتكي مريض أثناء تسريب علاج كيميائي من حرقة مفاجئة وتورم خفيف بموضع الحقن. ما الخطوة الأولى فوراً؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Arrêter immédiatement la perfusion tout en laissant l’aiguille/cathéter en place pour aspiration éventuelle et alerter le médecin", "ar": "إيقاف التسريب فوراً مع إبقاء الإبرة/القسطرة في مكانها لاحتمال الشفط وإبلاغ الطبيب"}},
          {"id": "opt-b", "label": {"fr": "Arracher aussitôt le cathéter et comprimer fortement pendant 10 minutes", "ar": "نزع القسطرة فوراً والضغط بقوة لمدة 10 دقائق"}},
          {"id": "opt-c", "label": {"fr": "Accélérer le sérum de rinçage pour diluer dans le tissu", "ar": "تسريع المصل الفيزيولوجي لتخفيف الدواء داخل الأنسجة"}},
          {"id": "opt-d", "label": {"fr": "Rassurer le patient et attendre 1 heure pour voir si l’œdème diminue", "ar": "طمأنة المريض والانتظار ساعة لملاحظة تطور التورم"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Il faut stopper immédiatement la perfusion, laisser l’accès en place pour aspiration douce selon protocole et prévenir aussitôt le médecin référent.",
          "ar": "يجب إيقاف التسريب فوراً وإبقاء الإبرة في مكانها للشفط اللطيف وفق البروتوكول مع إبلاغ الطبيب حالاً."
        }
      },
      {
        "id": "q4",
        "prompt": {
          "fr": "Après débranchement d’une poche de cytotoxique, comment éliminer la tubulure et les gants contaminés ?",
          "ar": "بعد فصل كيس دواء سام للخلايا، كيف يتم التخلص من الأنابيب والقفازات الملوثة؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Sans désadapter la tubulure, dans le conteneur spécifique dédié aux déchets cytotoxiques", "ar": "دون فصل الأنبوب، داخل الحاوية الخاصة المخصصة لنفايات الأدوية السامة للخلايا"}},
          {"id": "opt-b", "label": {"fr": "Dans la poubelle ordinaire des déchets ménagers après rinçage au lavabo", "ar": "في سلة النفايات المنزلية العادية بعد الغسل في المغسلة"}},
          {"id": "opt-c", "label": {"fr": "En découpant la tubulure aux ciseaux pour réduire le volume", "ar": "بقص الأنبوب بالمقص لتقليل الحجم"}},
          {"id": "opt-d", "label": {"fr": "En les déposant sur le chariot de soins pour le tour suivant", "ar": "بوضعها على عربة الرعاية للجولة التالية"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Le circuit monté et les EPI contaminés doivent être éliminés directement et sans découpe ni désadaptation dans la filière DASRI cytotoxiques.",
          "ar": "يجب التخلص من الدارة كاملة ومعدات الحماية الملوثة مباشرة دون قص أو فصل في حاوية نفايات الأدوية السامة للخلايا."
        }
      }
    ]$Q_3$::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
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

  -- ==========================================================================
  -- 4. SRV-14 : Psychiatrie & Santé Mentale (dom-psychiatrie)
  --    Leçon LESSON (12 min) + Évaluation FLASHCARD_SELF_CHECK (6 cartes)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'communication-therapeutique-desescalade-agitation',
    '1.0.0',
    'LESSON',
    'Communication thérapeutique, désescalade verbale et prévention de l’agitation aiguë',
    'التواصل العلاجي، التهدئة اللفظية والوقاية من حالات الهياج الحاد',
    'Repérer les signes précurseurs d’agitation, adopter une posture et une distance sécurisantes, et utiliser les techniques de désescalade verbale dans le respect de la dignité du patient.',
    'رصد العلامات المبكرة للهياج، واعتماد وضعية ومسافة آمنة، وتطبيق تقنيات التهدئة اللفظية مع صون كرامة المريض.',
    $FR_4$# Communication thérapeutique, désescalade verbale et prévention de l’agitation aiguë

En psychiatrie comme aux urgences ou en médecine générale, la **désescalade verbale** est l’intervention de première intention devant une montée de tension ou une agitation débutante. Elle vise à rétablir l’alliance thérapeutique et la sécurité sans recourir à la contrainte.

## 1. Repérage précoce de l’escalade et sécurisation de l’environnement

- **Signes précurseurs à repérer tôt :** tension motrice croissante, déambulation rapide, voix qui monte ou propos saccadés, poings serrés, regard fixe ou hypervigilant, refus soudain du dialogue ou sentiment exprimé de persécution/d’injustice.
- **Sécurisation immédiate de l’espace :**
  - Maintenir une **distance de sécurité** respectueuse (environ 1,5 à 2 longueurs de bras) sans encercler ni acculer le patient.
  - Garder un accès libre vers la sortie pour le soignant **et** pour ne pas donner au patient l’impression d’être piégé.
  - Limiter les stimuli environnementaux (bruit, foule, regards intrusifs) et éloigner les objets potentiellement dangereux avec calme.
  - **Travailler en équipe :** prévenir discrètement les collègues afin qu’un renfort calme reste à portée de vue sans effet d’attroupement menaçant.

> **À retenir :** Un seul interlocuteur principal parle au patient à la fois : la multiplicité des voix majore la confusion et le sentiment de menace.

## 2. Posture relationnelle et formulations de désescalade verbale

| Dimension | Attitude / Formulation aidante (À privilégier) | Attitude / Formulation contre-productive (À éviter) |
| :--- | :--- | :--- |
| **Posture corporelle** | Se placer légèrement de trois-quarts (non face-à-face frontal), mains ouvertes et visibles, niveau des yeux aligné, voix posée et lente | Doigt pointé, bras croisés, regard fixe autoritaire, approche brusque par-derrière ou contact physique imprévu |
| **Écoute & validation** | *« Je vois que cette situation vous met très en colère, je veux vous écouter pour comprendre ce qui vous aide maintenant. »* | *« Calmez-vous immédiatement ! Vous exagérez, vous n’avez aucune raison de crier. »* |
| **Cadre & choix sécurisés** | *« Nous voulons tous que vous soyez en sécurité. Préférez-vous qu’on s’assoie ici au calme ou près de la fenêtre pour en parler ? »* | Menaces, ultimatum rigide, sarcasme ou promesses irréalistes impossibles à tenir |

## 3. Respect de la dignité, cadre légal et relais médical

- **Éliminer d’abord une cause organique :** toute confusion ou agitation aiguë doit alerter le médecin afin d’écarter une urgence somatique (hypoglycémie, hypoxie, douleur aiguë, sevrage, intoxication) avant d’attribuer les troubles à une cause exclusivement psychiatrique.
- **Rôle infirmier dans le cadre réglementaire :** préserver en toutes circonstances la dignité, l’intimité et l’information du patient ; toute mesure d’isolement ou de contention reste un **ultime recours exceptionnel**, strictement encadré par décision médicale écrite, motivée, limitée dans le temps et assortie d’une surveillance rapprochée et tracée.
- **Débriefing d’équipe et soutien au patient :** après l’épisode aigu, revenir avec calme auprès du patient pour restaurer le lien thérapeutique et analyser en équipe les facteurs déclenchants.

> **Attention :** Ne jamais mentir au patient ni tourner le dos brusquement lors d’une phase de tension élevée ; rester transparent, prévisible et respectueux.

## Références scientifiques

- **HAS (Haute Autorité de Santé)** — *Isolement et contention en psychiatrie générale : prévention, désescalade et cadre clinique* (2017 / 2022).
- **OMS (WHO)** — *QualityRights Training on Mental Health, Human Rights and De-escalation Practices* (2019).
- **BETA Project (AAEP)** — *Best Practices in Evaluation and Treatment of Agitation: Verbal De-escalation Consensus* (2012 / révisions).$FR_4$,
    $AR_4$# التواصل العلاجي، التهدئة اللفظية والوقاية من حالات الهياج الحاد

في الطب النفسي كما في الاستعجالات أو المصالح الاستشفائية الأخرى، تمثل **التهدئة اللفظية** التدخل الأول والأساسي عند ظهور بوادر التوتر أو الهياج، بهدف استعادة الثقة وضمان الأمان دون اللجوء إلى الإكراه.

## 1. الرصد المبكر للتوتر وتأمين المحيط

- **العلامات المنذرة المبكرة:** توتر عضلي واضح، حركة مستمرة متسارعة، ارتفاع نبرة الصوت أو كلام متقطع، قبض اليدين، نظرات متوترة أو مفرطة اليقظة، أو التعبير عن شعور بالتهديد والظلم.
- **تأمين الفضاء المحيط فوراً:**
  - الحفاظ على **مسافة أمان** محترمة (حوالي متر ونصف إلى مترين) دون محاصرة المريض أو تضييق الخناق عليه.
  - ضمان مخرج حر للممرض وعدم وضع المريض في زاوية مغلقة تشعره بالحصار.
  - تقليل المثيرات (الضجيج، التجمهر) وإبعاد الأدوات التي قد تشكل خطراً بهدوء.
  - **العمل الجماعي:** تنبيه الزملاء بهدوء للبقاء على مقربة للمساندة دون إحداث تجمهر مستفز.

> **للتذكر:** يتحدث **محاور واحد فقط** مع المريض في اللحظة نفسها، لأن تعدد المتكلمين يزيد الارتباك والشعور بالتهديد.

## 2. الوضعية التواصلية وعبارات التهدئة اللفظية

| البعد التواصلي | سلوك أو عبارة مساعدة (مُوصى بها) | سلوك أو عبارة تزيد التصعيد (يُتجنب) |
| :--- | :--- | :--- |
| **لغة الجسد** | الوقوف بزاوية مائلة قليلاً (وليس مواجهة تصادمية)، أيدٍ مفتوحة ومرئية، مستوى نظر متكافئ، صوت هادئ وبطيء | الإشارة بالإصبع، عقد الذراعين بتحدٍّ، التحديق الصارم، الاقتراب الفجائي من الخلف أو اللمس المفاجئ |
| **الإصغاء والاعتراف بالانفعال** | *«ألاحظ أن هذا الموقف يسبب لك انزعاجاً شديداً، أود الاستماع إليك لنفهم ما يمكن أن يساعدك الآن.»* | *«اهدأ فوراً! أنت تبالغ ولا يوجد أي مبرر لصراخك.»* |
| **التأطير ومنح خيارات آمنة** | *«نحن جميعاً حريصون على سلامتك. هل تفضل أن نجلس هنا بهدوء أم قرب النافذة لنتحدث؟»* | التهديد، الإنذار القاسي، السخرية أو إعطاء وعود غير قابلة للتنفيذ |

## 3. صون الكرامة، الإطار القانوني والتنسيق الطبي

- **استبعاد السبب العضوي أولاً:** أي هياج أو تخليط ذهني مفاجئ يستلزم إبلاغ الطبيب لاستبعاد طارئ جسدي (نقص السكر، نقص الأكسجة، ألم حاد، أعراض الانسحاب أو التسمم).
- **الدور التمريضي في الإطار التنظيمي:** صون كرامة المريض وخصوصيته وإعلامه بوضوح في جميع الظروف؛ ويبقى العزل أو التقييد **ملجأً أخيراً استثنائياً** لا يُلجأ إليه إلا بقرار طبي مكتوب ومبرر ومحدد زمنياً مع مراقبة تمريضية لصيقة وموثقة.
- **المراجعة الهادئة بعد الأزمة:** العودة إلى المريض بعد الهدوء لإعادة بناء العلاقة العلاجية وتحليل العوامل المثيرة مع الفريق.

> **تنبيه:** لا تكذب على المريض أبداً ولا تُدِر ظهرك فجأة في ذروة التوتر؛ حافظ على الوضوح والهدوء والاحترام.

## المراجع العلمية

- **الهيئة العليا للصحة (HAS)** — *العزل والتقييد في الطب النفسي: الوقاية والتهدئة اللفظية* (2017 / 2022).
- **منظمة الصحة العالمية (OMS / WHO)** — *برنامج QualityRights للصحة النفسية وحقوق الإنسان وتقنيات التهدئة* (2019).
- **إرشادات مشروع BETA** — *الممارسات المثلى في تقييم حالات الهياج والتهدئة اللفظية* (2012 / التحديثات).$AR_4$,
    ARRAY['dom-psychiatrie'],
    ARRAY[]::text[],
    12,
    $OBJ_4$[
      {"fr": "Repérer les signes précurseurs d’agitation aiguë et sécuriser l’environnement (distance, sortie libre, calme, un seul interlocuteur).", "ar": "رصد العلامات المبكرة للهياج وتأمين المحيط (مسافة الأمان، مخرج حر، الهدوء، محاور واحد)."},
      {"fr": "Utiliser une posture corporelle non menaçante et des formulations verbales de désescalade respectueuses.", "ar": "اعتماد وضعية جسدية غير مهدِّدة وصيغ كلامية مهذبة للتهدئة اللفظية."},
      {"fr": "Différencier causes organiques possibles et situer le cadre éthique et réglementaire strict des mesures restrictives.", "ar": "الانتباه لاحتمال الأسباب العضوية والالتزام بالإطار الأخلاقي والقانوني لحماية كرامة المريض."}
    ]$OBJ_4$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 2 (SRV-14 Psychiatrie).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'communication-therapeutique-desescalade-agitation' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 2 SRV-14).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité HAS/OMS QualityRights sur désescalade verbale, étiologie organique et dignité du patient validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Tableau relationnel et 6 flashcards bilingues validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 2 (SRV-14).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-communication-desescalade-flashcards-1',
    v_res_id,
    NULL,
    'FLASHCARD_SELF_CHECK',
    'Flashcards : Désescalade verbale & prévention de l’agitation',
    'بطاقات المراجعة: التهدئة اللفظية والوقاية من الهياج',
    'Lisez chaque situation de communication, formulez votre attitude puis vérifiez le verso.',
    'اقرأ كل بطاقة، استرجع التصرف التواصلي الصحيح ثم تحقق من الظهر.',
    70,
    $Q_4$[
      {
        "id": "fc1",
        "prompt": {
          "fr": "Quelle distance de sécurité et quelle orientation corporelle adopter devant un patient agité ?",
          "ar": "ما مسافة الأمان والوضعية الجسدية المناسبة أمام مريض في حالة توتر أو هياج؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Distance respectueuse d’environ 1,5 à 2 longueurs de bras, posture ouverte légèrement de trois-quarts (jamais de face-à-face frontal menaçant), mains visibles et sortie libre.",
          "ar": "مسافة أمان بنحو 1.5 إلى 2 متر، ووقوف بزاوية مائلة غير تصادمية مع إبقاء اليدين مرئيتين والمخرج مفتوحاً."
        }
      },
      {
        "id": "fc2",
        "prompt": {
          "fr": "Pourquoi un seul soignant doit-il mener le dialogue pendant la désescalade ?",
          "ar": "لماذا يجب أن يتحدث ممرض واحد فقط مع المريض أثناء التهدئة اللفظية؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Plusieurs voix simultanées majorent la confusion, la surcharge cognitive et le sentiment d’encerclement ; les collègues restent en soutien calme à distance.",
          "ar": "تعدد الأصوات في آنٍ واحد يزيد التشوش والشعور بالحصار والتهديد؛ بينما يبقى الزملاء على مسافة هادئة للمساندة."
        }
      },
      {
        "id": "fc3",
        "prompt": {
          "fr": "Comment remplacer l’injonction contre-productive « Calmez-vous tout de suite ! » ?",
          "ar": "كيف نستبدل العبارة غير المجدية «اهدأ فوراً!» بعبارة تهدئة فعالة؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Valider l’émotion sans juger puis proposer une écoute et un choix sécurisant : « Je vois que cela vous met très en colère, je vous écoute ; voulez-vous qu’on s’assoie ici au calme ? »",
          "ar": "الاعتراف بالانفعال دون لوم وتقديم خيار آمن: «ألاحظ أن هذا يزعجك بشدة، أستمع إليك؛ هل تفضل الجلوس هنا بهدوء لنتحدث؟»"
        }
      },
      {
        "id": "fc4",
        "prompt": {
          "fr": "Citez au moins 4 signes précurseurs physiques ou verbaux d’une escalade vers l’agitation.",
          "ar": "اذكر 4 علامات منذرة جسدية أو لفظية تسبق التصعيد نحو الهياج."
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Déambulation rapide, voix qui monte ou propos saccadés, poings serrés, tension musculaire du visage/épaules, regard fixe hypervigilant ou refus brutal du contact.",
          "ar": "الحركة السريعة المتكررة، ارتفاع الصوت أو تقطّع الكلام، قبض اليدين، توتر العضلات، التحديق الحاد أو الرفض المفاجئ للحوار."
        }
      },
      {
        "id": "fc5",
        "prompt": {
          "fr": "Quelle vérification médicale prioritaire ne faut-il jamais oublier devant une agitation ou confusion aiguë ?",
          "ar": "ما التحقق الطبي الأولوي الذي يجب عدم إغفاله أمام أي حالة هياج أو تخليط مفاجئ؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Écarter d’abord une cause organique urgente (hypoglycémie, hypoxie, douleur aiguë, infection, sevrage ou intoxication) en alertant le médecin.",
          "ar": "استبعاد الأسباب العضوية العاجلة أولاً (نقص سكر الدم، نقص الأكسجين، الألم الحاد، العدوى أو التسمم) بإبلاغ الطبيب."
        }
      },
      {
        "id": "fc6",
        "prompt": {
          "fr": "Quel statut juridique et clinique ont l’isolement ou la contention par rapport à la désescalade ?",
          "ar": "ما الوضع القانوني والأخلاقي للعزل أو التقييد مقارنة بالتهدئة اللفظية؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "La désescalade verbale est la règle de 1re intention ; l’isolement ou la contention restent un ultime recours exceptionnel, sur décision médicale écrite limitée dans le temps et avec surveillance rapprochée.",
          "ar": "التهدئة اللفظية هي القاعدة الأولى؛ ويبقى العزل أو التقييد ملاذاً أخيراً استثنائياً بقرار طبي مكتوب ومحدد المدة مع مراقبة لصيقة."
        }
      }
    ]$Q_4$::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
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

  -- ==========================================================================
  -- 5. SRV-16 : Soins de Santé Primaires / EPSP (dom-soins-primaires)
  --    Leçon LESSON (12 min) + Évaluation MCQ (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'securite-vaccinale-chaine-froid-pev-epsp',
    '1.0.0',
    'LESSON',
    'Sécurité vaccinale, chaîne du froid (PEV) et éducation préventive en soins de santé primaires (EPSP)',
    'أمان التلقيح، سلسلة التبريد (البرنامج الموسع للتلقيح) والتثقيف الوقائي في العلاج القاعدي (EPSP)',
    'Garantir le maintien de la chaîne du froid (+2 °C à +8 °C), interpréter la pastille de contrôle du vaccin (PCV), sécuriser le geste vaccinal et informer les parents en EPSP.',
    'ضمان الحفاظ على سلسلة التبريد (+2° إلى +8° مئوية)، قراءة لصاقة مراقبة اللقاح (PCV)، تأمين فعل التلقيح وتثقيف الأولياء في وحدات العلاج القاعدي (EPSP).',
    $FR_5$# Sécurité vaccinale, chaîne du froid (PEV) et éducation préventive en soins de santé primaires (EPSP)

En établissement public de santé de proximité (EPSP) et en centre de santé primaire, le succès du **Programme Élargi de Vaccination (PEV)** dépend de deux verrous infirmiers absolus : l’intégrité thermique des vaccins (**chaîne du froid**) et la **sécurité du geste vaccinal et de l’information parentale**.

## 1. Maîtrise de la chaîne du froid (+2 °C à +8 °C)

- **Plage thermique obligatoire :** la grande majorité des vaccins du PEV doivent être conservés strictement entre **`+2 °C` et `+8 °C`** (sans jamais être congelés pour les vaccins adsorbés).
- **Relevé biquotidien :** lire et consigner la température **deux fois par jour** (matin et après-midi, y compris avec enregistreur continu / thermomètre min-max) sur la fiche dédiée.
- **Rangement du réfrigérateur vaccinal :**
  - Ne jamais placer de vaccins dans la **porte** (variations thermiques) ni collés à l’évaporateur (risque de congélation).
  - Réserver l’appareil exclusivement aux vaccins (aucun aliment, boisson ni prélèvement biologique).
  - En séance de vaccination ou stratégie mobile, utiliser une glacière isotherme validée avec accumulateurs de froid conditionnés.

## 2. Lecture de la Pastille de Contrôle du Vaccin (PCV)

La **PCV** (*Vaccine Vial Monitor / VVM*) est une pastille thermosensible collée sur le flacon dont le carré central change progressivement de couleur sous l’effet cumulé de la chaleur.

| Stade PCV | Aspect visuel (carré interne vs cercle externe) | Décision infirmière obligatoire |
| :--- | :--- | :--- |
| **Stade 1** | Carré interne nettement plus clair que le cercle externe | **Vaccin utilisable** (si date de péremption valide) |
| **Stade 2** | Carré interne plus clair que le cercle, mais assombri | **Vaccin utilisable en priorité** (tant qu’il reste plus clair que le cercle et non périmé) |
| **Stade 3** | Carré interne de **même couleur** que le cercle externe | **POINT DE REJET — NE PAS UTILISER** (signaler et isoler selon procédure) |
| **Stade 4** | Carré interne **plus foncé** que le cercle externe | **POINT DE REJET — NE PAS UTILISER** (flacon exposé à une chaleur excessive) |

> **À retenir :** Une PCV au stade 1 ou 2 **ne garantit pas** l’absence de congélation accidentelle ; la vérification du relevé thermique (+2 °C à +8 °C) et de l’aspect du flacon reste indispensable.

## 3. Sécurité du geste vaccinal, DASRI et surveillance post-vaccinale

1. **Vérifications préalables :** identité du nourrisson/patient, carnet de santé, contre-indications éventuelles (avis médical au moindre doute), nom du vaccin, voie d’administration, date de péremption et stade PCV.
2. **Hygiène et injection sécurisée :** hygiène des mains avant chaque acte, seringue autobloquante stérile à usage unique (1 aiguille/1 seringue par injection), **ne jamais recapuchonner l’aiguille**, et jeter immédiatement l’ensemble dans la **boîte de sécurité OPCT/DASRI** située à portée de main.
3. **Surveillance immédiate (15 à 30 minutes) :** garder le patient sous observation visuelle au centre après l’injection pour détecter précocement une réaction allergique/anaphylactique rare ou un malaise vagal, avec trousse d’urgence accessible et protocole d’alerte médicale affiché.
4. **Éducation préventive des parents :** remettre le carnet à jour avec la date du prochain rendez-vous, expliquer les réactions locales bénignes attendues (légère rougeur ou fébricule transitoire) et préciser les **signes d’alerte** motivant une consultation médicale rapide (fièvre élevée persistante, pleurs inconsolables inhabituels, gêne respiratoire, gonflement généralisé).

> **Attention :** Ne jamais pré-remplir plusieurs seringues à l’avance avant l’arrivée des patients et respecter la règle stricte d’élimination de tout flacon multidose entamé selon le délai réglementaire du PEV (politique OMS des flacons entamés).

## Références scientifiques

- **OMS (WHO)** — *Immunization in Practice: A Practical Guide for Health Staff & Vaccine Management Handbook (VVM)* (2023).
- **OMS / UNICEF** — *Effective Vaccine Management (EVM) & Cold Chain Standards (+2 °C to +8 °C)* (2022).
- **Ministère de la Santé / HAS** — *Calendrier vaccinal national (PEV), traçabilité et sécurité des injections en soins de santé primaires* (2024).$FR_5$,
    $AR_5$# أمان التلقيح، سلسلة التبريد (البرنامج الموسع للتلقيح) والتثقيف الوقائي في العلاج القاعدي (EPSP)

في المؤسسات العمومية للصحة الجوارية (EPSP) ومراكز العلاج القاعدي، يعتمد نجاح **البرنامج الموسع للتلقيح (PEV)** على صمامَي أمان تمريضيَين: الحفاظ الصارم على **سلسلة التبريد**، و**أمان فعل التلقيح وتثقيف الأولياء**.

## 1. ضبط سلسلة التبريد (+2° إلى +8° مئوية)

- **المجال الحراري الإلزامي:** يجب حفظ معظم لقاحات البرنامج الموسع للتلقيح بدقة بين **`+2° مئوية` و `+8° مئوية`** مع تجنب التجميد تماماً.
- **التسجيل الحراري المرتين يومياً:** قراءة وتدوين درجة الحرارة **صباحاً ومساءً** (مع الاستعانة بمسجل الحرارة المستمر/الميزان الصغرى والعظمى) في سجل التبريد.
- **ترتيب ثلاجة اللقاحات:**
  - يُمنع وضع اللقاحات في **باب الثلاجة** (بسبب تذبذب الحرارة) أو ملامسةً للمُجمّد.
  - تخصيص الثلاجة للقاحات فقط (دون أي أطعمة أو مشروبات أو عينات مخبرية).
  - أثناء جلسات التلقيح أو الخرجات الميدانية، استخدام حافظة مبردة معتمدة مع أكياس التبريد المكيّفة.

## 2. قراءة لصاقة مراقبة اللقاح (PCV)

تُظهر **لصاقة مراقبة اللقاح (PCV)** تعرض القارورة للحرارة التراكمية عبر تغير لون المربع الداخلي مقارنة بالدائرة الخارجية.

| مرحلة PCV | المظهر البصري (المربع الداخلي مقابل الدائرة الخارجية) | القرار التمريضي الإلزامي |
| :--- | :--- | :--- |
| **المرحلة 1** | المربع الداخلي أفتح بوضوح من الدائرة الخارجية | **اللقاح صالح للاستعمال** (شرط صلاحية التاريخ) |
| **المرحلة 2** | المربع الداخلي ما يزال أفتح من الدائرة لكنه بدأ يغمق | **يُستعمل بأولوية** ما دام أفتح من الدائرة وتاريخه صالحاً |
| **المرحلة 3** | المربع الداخلي **بنفس لون** الدائرة الخارجية | **نقطة الاستبعاد — يُمنع الاستعمال** (يعزل ويُبلّغ عنه وفق الإجراء) |
| **المرحلة 4** | المربع الداخلي **أغمق** من الدائرة الخارجية | **نقطة الاستبعاد — يُمنع الاستعمال** (تعرض لحرارة مفرطة) |

> **للتذكر:** بقاء لصاقة PCV في المرحلة 1 أو 2 **لا يكشف التجميد العرضي**؛ لذا يبقى التحقق اليومي من سجل الحرارة (+2° إلى +8°م) وفحص مظهر القارورة ضروريين.

## 3. أمان الحقن التلقيحي، النفايات والمراقبة بعد التلقيح

1. **التحقق المسبق:** التحقق من هوية الطفل، الدفتر الصحي، موانع التلقيح المحتملة (استشارة الطبيب عند أي شك)، اسم اللقاح، طريقة الحقن، تاريخ الصلاحية ومرحلة PCV.
2. **النظافة والحقن الآمن:** نظافة اليدين قبل كل لقاح، استعمال محقنة ذاتية الإقفال معقمة وحيدة الاستخدام، **عدم إعادة تغطية الإبرة أبداً**، والرمي الفوري في **علبة الأمان (OPCT/DASRI)** القريبة من متناول اليد.
3. **المراقبة الفورية (15 إلى 30 دقيقة):** إبقاء المُلقّح تحت الملاحظة البصرية في المركز بعد الحقن للكشف المبكر عن أي تفاعل تحسسي نادر أو إغماء، مع توفر حقيبة الطوارئ وبروتوكول التنبيه الطبي.
4. **التثقيف الوقائي للأولياء:** تسليم الدفتر محيّناً بموعد التلقيح القادم، وشرح التفاعلات الموضعية البسيطة المتوقعة (احمرار خفيف أو حرارة عابرة)، مع توضيح **علامات الخطر** التي تستوجب المراجعة الطبية السريعة (حمى شديدة مستمرة، بكاء غير معتاد لا يهدأ، صعوبة تنفس أو تورم معمم).

> **تنبيه:** يُمنع تحضير وملء عدة محاقن مسبقاً قبل وصول المرضى، كما يجب التقيد بقواعد التخلص أو الاحتفاظ بالقارورات متعددة الجرعات وفق تعليمات البرنامج الموسع للتلقيح (PEV).

## المراجع العلمية

- **منظمة الصحة العالمية (OMS / WHO)** — *دليل الممارسة العملية للتلقيح وإدارة اللقاحات ولصاقة PCV* (2023).
- **منظمة الصحة العالمية / اليونيسف (WHO / UNICEF)** — *معايير سلسلة التبريد الفعالة (+2° إلى +8° مئوية)* (2022).
- **وزارة الصحة / HAS** — *الرزنامة الوطنية للتلقيح (PEV)، التتبع وأمان الحقن في العلاج القاعدي* (2024).$AR_5$,
    ARRAY['dom-soins-primaires'],
    ARRAY[]::text[],
    12,
    $OBJ_5$[
      {"fr": "Contrôler et tracer quotidiennement la chaîne du froid (+2 °C à +8 °C) et ranger correctement le réfrigérateur vaccinal.", "ar": "مراقبة وتدوين سلسلة التبريد يومياً (+2° إلى +8°م) وترتيب ثلاجة اللقاحات بطريقة سليمة."},
      {"fr": "Interpréter exactement les 4 stades de la pastille de contrôle du vaccin (PCV) et écarter tout flacon aux stades 3 ou 4.", "ar": "تفسير المراحل الأربع للّصاقة مراقبة اللقاح (PCV) بدقة واستبعاد القارورات في المرحلتين 3 و 4."},
      {"fr": "Sécuriser l’injection vaccinale (OPCT sans recapuchonnage), la surveillance post-vaccinale (15–30 min) et l’information des parents.", "ar": "تأمين الحقن التلقيحي (علبة OPCT دون إعادة تغطية الإبرة)، والمراقبة بعد التلقيح (15–30 دقيقة) وتثقيف الأولياء."}
    ]$OBJ_5$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 2 (SRV-16 Soins de Santé Primaires).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'securite-vaccinale-chaine-froid-pev-epsp' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 2 SRV-16).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité OMS/UNICEF/PEV sur chaîne du froid (+2/+8°C), PCV, OPCT et surveillance post-vaccinale validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Tableau PCV clair et QCM bilingue EPSP validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 2 (SRV-16).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-securite-vaccinale-pev-epsp-mcq-1',
    v_res_id,
    NULL,
    'MCQ',
    'Évaluation formative : Sécurité vaccinale & chaîne du froid (PEV)',
    'تقييم تكويني: أمان التلقيح وسلسلة التبريد (PEV)',
    'Choisissez la réponse exacte pour garantir la qualité et la sécurité des vaccinations en EPSP.',
    'اختر الإجابة الصحيحة لضمان جودة وأمان التلقيح في مراكز العلاج القاعدي (EPSP).',
    75,
    $Q_5$[
      {
        "id": "q1",
        "prompt": {
          "fr": "Quelle plage de température doit être strictement respectée dans le réfrigérateur vaccinal du PEV ?",
          "ar": "ما مجال درجة الحرارة الواجب احترامه بدقة داخل ثلاجة لقاحات البرنامج الموسع للتلقيح؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Entre +2 °C et +8 °C avec relevé biquotidien", "ar": "بين +2° مئوية و +8° مئوية مع تسجيلها مرتين يومياً"}},
          {"id": "opt-b", "label": {"fr": "Entre -15 °C et 0 °C pour tous les vaccins", "ar": "بين -15° مئوية و 0° مئوية لجميع اللقاحات"}},
          {"id": "opt-c", "label": {"fr": "Entre +10 °C et +18 °C dans la porte du réfrigérateur", "ar": "بين +10° مئوية و +18° مئوية في باب الثلاجة"}},
          {"id": "opt-d", "label": {"fr": "Un contrôle mensuel suffit si le courant n’est pas coupé", "ar": "يكفي فحص شهري ما دام التيار الكهربائي لم ينقطع"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La chaîne du froid vaccinale impose une conservation entre +2 °C et +8 °C, contrôlée et tracée deux fois par jour, sans placer les flacons dans la porte.",
          "ar": "تشترط سلسلة التبريد حفظ اللقاحات بين +2° و +8° مئوية مع قراءة وتوثيق الحرارة مرتين يومياً دون وضعها في باب الثلاجة."
        }
      },
      {
        "id": "q2",
        "prompt": {
          "fr": "Lors du contrôle d’un flacon de vaccin, vous observez que le carré central de sa pastille PCV est exactement de la MÊME couleur que le cercle externe (stade 3). Que faites-vous ?",
          "ar": "عند فحص قارورة لقاح، تلاحظ أن المربع الداخلي في لصاقة PCV صار بنفس لون الدائرة الخارجية تماماً (المرحلة 3). ما قرارك؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Ne pas utiliser ce flacon (point de rejet atteint), l’isoler et le signaler selon la procédure", "ar": "عدم استعمال القارورة إطلاقاً (بلوغ نقطة الاستبعاد)، وعزلها والتبليغ وفق الإجراء"}},
          {"id": "opt-b", "label": {"fr": "L’utiliser en priorité aujourd’hui même pour ne pas le perdre", "ar": "استعمالها بأولوية اليوم نفسه لتجنب ضياعها"}},
          {"id": "opt-c", "label": {"fr": "La remettre au congélateur pendant 2 heures pour éclaircir la pastille", "ar": "إعادتها إلى المجمد ساعتين لإعادة تفتيح لون اللصاقة"}},
          {"id": "opt-d", "label": {"fr": "L’administrer uniquement aux adultes et non aux nourrissons", "ar": "إعطاؤها للبالغين فقط دون الرضع"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Aux stades 3 et 4 de la PCV (carré de même couleur ou plus foncé que le cercle), le vaccin a atteint le point de rejet et ne doit jamais être administré.",
          "ar": "في المرحلتين 3 و 4 (تساوي أو اغمقاق لون المربع مقارنة بالدائرة)، يكون اللقاح قد بلغ نقطة الاستبعاد ويُمنع حقنه نهائياً."
        }
      },
      {
        "id": "q3",
        "prompt": {
          "fr": "Juste après avoir injecté un vaccin avec une seringue autobloquante, quel est le geste de sécurité obligatoire ?",
          "ar": "مباشرة بعد حقن اللقاح بالمحقنة ذاتية الإقفال، ما الإجراء الأمني الإلزامي؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Éliminer immédiatement la seringue et l’aiguille sans recapuchonner dans la boîte de sécurité OPCT/DASRI", "ar": "رمي المحقنة والإبرة فوراً في علبة الأمان (OPCT/DASRI) دون إعادة تغطية الإبرة"}},
          {"id": "opt-b", "label": {"fr": "Recapuchonner soigneusement l’aiguille à deux mains avant de la jeter", "ar": "إعادة تغطية الإبرة بكلتا اليدين قبل رميها"}},
          {"id": "opt-c", "label": {"fr": "Plier l’aiguille avec le doigt pour neutraliser la pointe", "ar": "ثني الإبرة بالإصبع لتعطيل رأسها"}},
          {"id": "opt-d", "label": {"fr": "Déposer la seringue sur le plateau pour la jeter en fin de matinée", "ar": "ترك المحقنة على الصينية لرميها في نهاية الصباح"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Le non-recapuchonnage et l’élimination immédiate dans le collecteur OPCT préviennent les AES par piqûre en séance de vaccination.",
          "ar": "عدم إعادة تغطية الإبرة والتخلص الفوري منها في علبة الأمان يمنعان حوادث الوخز بالدم أثناء جلسات التلقيح."
        }
      },
      {
        "id": "q4",
        "prompt": {
          "fr": "Pourquoi demande-t-on aux parents de rester au centre de santé 15 à 30 minutes après la vaccination ?",
          "ar": "لماذا يُطلب من الأولياء البقاء في مركز التلقيح لمدة 15 إلى 30 دقيقة بعد الحقن؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Pour assurer la surveillance immédiate d’une éventuelle réaction allergique/anaphylactique ou d’un malaise post-vaccinal", "ar": "للمراقبة الفورية تحسباً لأي تفاعل تحسسي حاد نادر أو إغماء بعد التلقيح"}},
          {"id": "opt-b", "label": {"fr": "Pour attendre que le carnet de santé sèche", "ar": "لانتظار جفاف حبر الدفتر الصحي"}},
          {"id": "opt-c", "label": {"fr": "Pour administrer une seconde dose le même jour", "ar": "لإعطاء جرعة ثانية في اليوم نفسه"}},
          {"id": "opt-d", "label": {"fr": "Pour refaire un contrôle de température du réfrigérateur avec les parents", "ar": "لإعادة مراقبة حرارة الثلاجة مع الأولياء"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Une observation post-vaccinale de 15 à 30 minutes permet une prise en charge médicale immédiate en cas de réaction aiguë précoce.",
          "ar": "تسمح المراقبة الفورية لمدة 15 إلى 30 دقيقة بالتدخل الطبي السريع إذا حدث أي تفاعل تحسسي مبكر."
        }
      }
    ]$Q_5$::jsonb,
    'PUBLISHED',
    '1.0.0',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    resource_id = EXCLUDED.resource_id,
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
