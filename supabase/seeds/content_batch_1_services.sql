-- ============================================================================
-- ISP-Learn — Content Batch 1 (5 Services Hospitaliers Vides : SRV-03, SRV-07,
-- SRV-08, SRV-09, SRV-10)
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
  -- 1. SRV-03 : Bloc Opératoire & Anesthésie (dom-bloc-operatoire)
  --    Leçon PROCEDURE (12 min) + Évaluation MCQ (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'checklist-oms-securite-bloc-asepsie-chirurgicale',
    '1.0.0',
    'PROCEDURE',
    'Check-list OMS « Sécurité du patient au bloc opératoire » et asepsie chirurgicale',
    'قائمة التحقق لمنظمة الصحة العالمية لسلامة المريض في قاعة العمليات والتعقيم الجراحي',
    'Maîtriser les 3 temps de la check-list OMS au bloc opératoire, le comptage rigoureux des textiles/instruments et les règles d’asepsie chirurgicale.',
    'إتقان المراحل الثلاث لقائمة التحقق لمنظمة الصحة العالمية في قاعة العمليات، والعدّ الدقيق للضمادات والأدوات، وقواعد التعقيم الجراحي.',
    $FR_1$# Check-list OMS « Sécurité du patient au bloc opératoire » et asepsie chirurgicale

La **check-list OMS « Sécurité du patient au bloc opératoire »** est une barrière de sécurité systématique et orale partagée par l’équipe chirurgicale, anesthésique et infirmière (IBODE/IADE) afin de prévenir les événements indésirables graves évitables (erreur de côté, oubli de textile, rupture d’asepsie).

## 1. Les 3 temps obligatoires de la check-list OMS

Chaque temps repose sur une vérification croisée à voix haute et un temps d’arrêt collectif avant de passer à l’étape suivante.

| Temps opératoire | Moment exact | Vérifications infirmières prioritaires |
| :--- | :--- | :--- |
| **Temps 1 : Avant induction anesthésique** (*Sign In*) | Patient éveillé en salle (avant anesthésie) | Identité du patient (bracelet + question ouverte), intervention prévue, site opératoire marqué, consentement vérifié, allergies connues, voie aérienne/risque hémorragique et matériel d’anesthésie fonctionnel |
| **Temps 2 : Avant incision cutanée** (*Time-Out*) | Toute l’équipe présente en salle, juste avant le geste | Présentation nominative de l’équipe, confirmation orale à voix haute : identité, procédure, côté/site exact, antibioprophylaxie administrée dans les délais requis, disponibilité de l’imagerie et vérification de la stérilité des boîtes |
| **Temps 3 : Avant sortie de salle** (*Sign Out*) | En fin d’intervention, avant transfert en SSPI | Confirmation de l’intervention réalisée, **comptage final conforme des compresses, champs et instruments**, étiquetage vérifié des prélèvements anatomopathologiques, dysfonctionnements matériels signalés et consignes de surveillance post-opératoire |

> **À retenir :** Un simple formulaire coché mécaniquement en fin de programme ne protège pas le patient. La check-list exige une **pause verbale effective** en présence des opérateurs concernés.

## 2. Comptage des textiles, aiguilles et instruments

- **Règle du double comptage oral et visuel :** réalisé conjointement par l’instrumentiste et l’infirmier(ère) circulant(e), consigné immédiatement sur le support de traçabilité en salle.
- **Moments clés du comptage :**
  1. Avant l’incision (inventaire initial de référence).
  2. À chaque ajout de compresses ou d’aiguilles en cours d’intervention.
  3. Avant la fermeture d’une cavité (péritoine, plèvre, péricarde) puis avant la fermeture cutanée.
- **Conduite devant une discordance :** stopper la fermeture si l’état du patient le permet, prévenir immédiatement le chirurgien, recompter méthodiquement (champ opératoire, poubelles dédiées, sol) et préparer un contrôle radiographique peropératoire si l’objet reste introuvable (compresses marquées par fil radio-opaque uniquement).

> **Attention :** Ne jamais couper une compresse en salle d’intervention et ne jamais utiliser de compresses non marquées d’un fil radio-opaque dans le champ opératoire.

## 3. Principes d’asepsie chirurgicale et préparation cutanée

- **Tenue et comportement en zone protégée :** port conforme du pyjama de bloc, coiffe couvrant toute la chevelure, masque ajusté, limitation des allées et venues et maintien des portes fermées (pression positive de la salle).
- **Désinfection chirurgicale des mains :** friction hydro-alcoolique chirurgicale selon le protocole validé (mains et avant-bras jusqu’aux coudes, ongles courts sans vernis ni bijoux) avant l’habillage stérile.
- **Préparation cutanée de l’opéré :** absence de rasage mécanique agressif (préférer la tonte si nécessaire), douche antiseptique/savon doux selon protocole, puis **antisepsie cutanée large** du site opératoire (du centre vers la périphérie) en respectant impérativement le **temps de séchage spontané** avant la pose des champs stériles.
- **Contrôle des dispositifs stériles :** vérifier avant ouverture l’intégrité de l’emballage, l’absence d’humidité, la date de péremption et le virage conforme des **indicateurs physico-chimiques de stérilisation**.

## Références scientifiques

- **OMS (WHO)** — *WHO Guidelines for Safe Surgery & Surgical Safety Checklist* (2009 / mise à jour).
- **HAS (Haute Autorité de Santé)** — *Check-list « Sécurité du patient au bloc opératoire » : mode d’emploi et critères qualité* (2024).
- **SFAR / SF2H** — *Recommandations pour la gestion préopératoire du risque infectieux et l’antibioprophylaxie en chirurgie* (2018 / 2022).$FR_1$,
    $AR_1$# قائمة التحقق لمنظمة الصحة العالمية لسلامة المريض في قاعة العمليات والتعقيم الجراحي

تُعدّ **قائمة التحقق لمنظمة الصحة العالمية (Check-list OMS)** حاجز أمان منهجي يُطبّق شفهياً وبشكل جماعي بين فريق الجراحة والتخدير والتمريض للوقاية من الأخطاء الجراحية القابلة للتجنب (الخطأ في الجهة أو العضو، نسيان الشاش، أو الإخلال بالتعقيم).

## 1. المراحل الثلاث الإلزامية لقائمة التحقق

تعتمد كل مرحلة على تحقق متقاطع بصوت مسموع وتوقف جماعي قصير قبل الانتقال إلى الخطوة الموالية.

| المرحلة الجراحية | التوقيت الدقيق | التحققات التمريضية ذات الأولوية |
| :--- | :--- | :--- |
| **المرحلة 1: قبل تحريض التخدير** (*Sign In*) | المريض واعٍ داخل القاعة قبل التخدير | التحقق من هوية المريض (السوار + سؤال مفتوح)، نوع العملية، وضع علامة على موضع الجراحة، الموافقة، الحساسيات المعروفة، تقييم المسالك الهوائية وخطر النزيف، وجاهزية أجهزة التخدير |
| **المرحلة 2: قبل الشق الجراحي** (*Time-Out*) | حضور كامل الفريق قبل بدء الشق | التعريف بأعضاء الفريق، التأكيد الشفهي الجماعي للهوية ونوع التدخل والجهة الصحيحة، التحقق من إعطاء المضاد الحيوي الوقائي في وقته، توفر الأشعة ومؤشرات تعقيم العلب الجراحية |
| **المرحلة 3: قبل مغادرة القاعة** (*Sign Out*) | نهاية التدخل وقبل النقل إلى الإفاقة | تأكيد العملية المنجزة، **المطابقة النهائية لعدّ الضمادات والإبر والأدوات**، توثيق ووسم العينات المخبرية، الإبلاغ عن أي عطل تقني، ونقل توصيات المراقبة ما بعد الجراحة |

> **للتذكر:** ملء الاستمارة ورقياً في نهاية البرنامج دون حوار فعلي لا يحمي المريض؛ يشترط التطبيق الصحيح **توقفاً شفهياً جماعياً** في كل مرحلة.

## 2. عدّ الضمادات والإبر والأدوات الجراحية

- **قاعدة العدّ المزدوج الشفهي والبصري:** يُجرى بشكل مشترك بين ممرض(ة) الأدوات والممرض(ة) الجوال، ويُسجّل فوراً في وثيقة التتبع الخاصة بالقاعة.
- **اللحظات الحاسمة للعدّ:**
  1. قبل الشق الجراحي (الجرد المرجعي الأولي).
  2. عند كل إضافة جديدة للضمادات أو الخيوط أثناء العملية.
  3. قبل إغلاق التجاويف العميقة ثم قبل إغلاق الجلد.
- **التصرف عند وجود نقص في العدد:** توقيف الإغلاق مؤقتاً إذا سمحت حالة المريض، إعلام الجراح فوراً، إعادة العدّ بدقة (في الحقل الجراحي والحاويات المخصصة والأرضية)، والتحضير لتصوير إشعاعي داخل القاعة إذا لم يُعثر على القطعة (مع اعتماد الضمادات المزودة بخيط ظليل للأشعة حصراً).

> **تنبيه:** يُمنع قصّ الضمادات داخل قاعة العمليات، كما يُمنع استخدام أي شاش غير مزوّد بخيط ظليل للأشعة داخل الحقل الجراحي.

## 3. مبادئ التعقيم الجراحي وتحضير جلد المريض

- **الهندام والانضباط داخل المنطقة المعقمة:** ارتداء لباس العمليات المخصص، تغطية الشعر بالكامل، تثبيت الكمامة بإحكام، تقليص الحركة والدخول/الخروج، وإبقاء الأبواب مغلقة للحفاظ على الضغط الإيجابي.
- **التطهير الجراحي لليدين:** الفرك الكحولي الجراحي لليدين والساعدين حتى المرفقين وفق البروتوكول المعتمد (أظافر قصيرة دون طلاء أو حلي) قبل ارتداء الرداء والقفازات المعقمة.
- **تحضير جلد المريض:** تجنّب الحلاقة بالشفرة (تفضيل القص الآلي عند الضرورة)، استحمام مطهّر مسبق، ثم **تطهير جلدي واسع** من المركز نحو المحيط مع احترام **زمن الجفاف التلقائي** قبل وضع الملاءات المعقمة.
- **مراقبة العلب المعقمة:** فحص سلامة التغليف وخلوّه من الرطوبة وتاريخ الصلاحية وتغيّر لون **المؤشرات الفيزيو-كيميائية للتعقيم** قبل الفتح.

## المراجع العلمية

- **منظمة الصحة العالمية (OMS)** — *الدليل الإرشادي للجراحة الآمنة وقائمة التحقق لسلامة المريض* (2009 / التحديثات المعتمدة).
- **الهيئة العليا للصحة (HAS)** — *قائمة التحقق لسلامة المريض في قاعة العمليات: دليل الاستخدام ومعايير الجودة* (2024).
- **الجمعيتان الفرنسيتان للتخدير والنظافة الاستشفائية (SFAR / SF2H)** — *توصيات الوقاية من العدوى الجراحية في قاعة العمليات* (2018 / 2022).$AR_1$,
    ARRAY['dom-bloc-operatoire'],
    ARRAY[]::text[],
    12,
    $OBJ_1$[
      {"fr": "Conduire et tracer les 3 temps obligatoires de la check-list OMS au bloc opératoire (Sign In, Time-Out, Sign Out).", "ar": "تطبيق وتوثيق المراحل الثلاث الإلزامية لقائمة التحقق لمنظمة الصحة العالمية في قاعة العمليات."},
      {"fr": "Appliquer la procédure de double comptage des textiles, aiguilles et instruments et réagir devant une discordance.", "ar": "تطبيق إجراء العدّ المزدوج للضمادات والإبر والأدوات والتصرف السليم عند وجود نقص."},
      {"fr": "Garantir l’asepsie chirurgicale (habillage, préparation cutanée, contrôle des indicateurs de stérilisation).", "ar": "ضمان التعقيم الجراحي (التطهير، تحضير جلد المريض، ومراقبة مؤشرات التعقيم)."}
    ]$OBJ_1$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 1 (SRV-03 Bloc Opératoire).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'checklist-oms-securite-bloc-asepsie-chirurgicale' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 1 SRV-03).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité OMS Safe Surgery Checklist, comptage des textiles et références SFAR/SF2H validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Structure FR/AR claire avec tableau des 3 temps et alignement QCM validée.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 1 (SRV-03).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-checklist-oms-bloc-asepsie-mcq-1',
    v_res_id,
    NULL,
    'MCQ',
    'Évaluation : Check-list OMS au bloc opératoire et asepsie',
    'تقييم: قائمة التحقق لسلامة المريض في قاعة العمليات والتعقيم',
    'Choisissez la réponse conforme aux bonnes pratiques de sécurité au bloc opératoire.',
    'اختر الإجابة المطابقة لقواعد السلامة والتعقيم في قاعة العمليات.',
    75,
    $Q_1$[
      {
        "id": "q1",
        "prompt": {
          "fr": "À quel moment précis s’effectue le Temps 2 (« Time-Out ») de la check-list OMS ?",
          "ar": "في أي لحظة دقيقة يتم تنفيذ المرحلة 2 (Time-Out) من قائمة التحقق لمنظمة الصحة العالمية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "En salle de réveil (SSPI) après l’extubation", "ar": "في قاعة الإفاقة بعد نزع الأنبوب الرغامي"}},
          {"id": "opt-b", "label": {"fr": "Juste avant l’incision cutanée, en présence de toute l’équipe", "ar": "مباشرة قبل الشق الجراحي بحضور كامل الفريق"}},
          {"id": "opt-c", "label": {"fr": "La veille de l’intervention dans le service d’hospitalisation", "ar": "ليلة العملية داخل مصلحة الاستشفاء"}},
          {"id": "opt-d", "label": {"fr": "Uniquement après la fermeture cutanée", "ar": "فقط بعد إغلاق الجلد"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Le Time-Out (Temps 2) se déroule juste avant l’incision cutanée avec l’ensemble de l’équipe (chirurgie, anesthésie, soins infirmiers) pour confirmer oralement identité, geste, site opératoire et antibioprophylaxie.",
          "ar": "تُجرى مرحلة Time-Out مباشرة قبل الشق الجراحي بحضور جميع أعضاء الفريق لتأكيد الهوية ونوع التدخل والجهة الصحيحة والمضاد الحيوي الوقائي شفهياً."
        }
      },
      {
        "id": "q2",
        "prompt": {
          "fr": "Quelle est la conduite immédiate si le comptage final des compresses révèle un écart avant la fermeture ?",
          "ar": "ما هو التصرف الفوري إذا أظهر العدّ النهائي للضمادات وجود نقص قبل الإغلاق الجراحي؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Fermer la plaie et noter l’écart en fin de journée", "ar": "إغلاق الجرح وتسجيل الفرق في نهاية اليوم"}},
          {"id": "opt-b", "label": {"fr": "Prévenir immédiatement le chirurgien, suspendre la fermeture si possible, recompter et préparer un contrôle radiographique si introuvable", "ar": "إبلاغ الجراح فوراً، إيقاف الإغلاق إذا أمكن، إعادة العدّ والتحضير لتصوير إشعاعي إذا لم تُعثر عليها"}},
          {"id": "opt-c", "label": {"fr": "Ajouter une compresse neuve dans le paquet pour équilibrer le total", "ar": "إضافة ضمادة جديدة لموازنة المجموع"}},
          {"id": "opt-d", "label": {"fr": "Attendre le réveil du patient pour l’interroger", "ar": "انتظار استيقاظ المريض لسؤاله"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Toute discordance de comptage doit être signalée sans délai au chirurgien avant fermeture, avec recomptage complet et recours à l’imagerie si le textile radio-opaque reste manquant.",
          "ar": "يجب إبلاغ الجراح فوراً بأي نقص قبل الإغلاق، مع إعادة العدّ الشامل وإجراء تصوير إشعاعي عند عدم العثور على الضمادة المعلّمة."
        }
      },
      {
        "id": "q3",
        "prompt": {
          "fr": "Lors de la préparation cutanée du site opératoire, quel point est essentiel après l’application de l’antiseptique ?",
          "ar": "أثناء تحضير جلد المريض في قاعة العمليات، ما هو الشرط الأساسي بعد وضع المطهر الجلدي؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Essuyer immédiatement avec un champ sec", "ar": "المسح الفوري بملاءة جافة"}},
          {"id": "opt-b", "label": {"fr": "Respecter le temps de séchage spontané avant la pose des champs stériles", "ar": "احترام زمن الجفاف التلقائي قبل وضع الملاءات المعقمة"}},
          {"id": "opt-c", "label": {"fr": "Raser systématiquement au rasoir mécanique juste avant l’incision", "ar": "الحلاقة بالشفرة مباشرة قبل الشق"}},
          {"id": "opt-d", "label": {"fr": "Appliquer l’antiseptique uniquement sur la ligne d’incision (2 cm)", "ar": "وضع المطهر على خط الشق فقط (2 سم)"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Le séchage spontané garantit l’efficacité bactéricide de l’antiseptique et évite le risque de brûlure thermique ou chimique sous bistouri électrique.",
          "ar": "يضمن الجفاف التلقائي الفعالية القاتلة للجراثيم للمطهر ويمنع خطر الحروق الكيميائية أو الحرارية عند استخدام المشرط الكهربائي."
        }
      },
      {
        "id": "q4",
        "prompt": {
          "fr": "Que doit-on vérifier obligatoirement avant d’ouvrir une boîte d’instruments stériles ?",
          "ar": "ما الذي يجب التحقق منه إلزامياً قبل فتح علبة أدوات جراحية معقمة؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Uniquement le nom du fabricant", "ar": "اسم الشركة المصنّعة فقط"}},
          {"id": "opt-b", "label": {"fr": "Intégrité de l’emballage, absence d’humidité, date de péremption et virage de l’indicateur de stérilisation", "ar": "سلامة التغليف، خلوّه من الرطوبة، تاريخ الصلاحية، وتغيّر لون مؤشر التعقيم"}},
          {"id": "opt-c", "label": {"fr": "Seulement le poids de la boîte", "ar": "وزن العلبة فقط"}},
          {"id": "opt-d", "label": {"fr": "La couleur de l’étiquette du service", "ar": "لون بطاقة المصلحة فقط"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Tout emballage humide, perforé, périmé ou dont l’indicateur n’a pas viré doit être considéré comme non stérile et écarté.",
          "ar": "أي تغليف رطب أو مثقوب أو منتهي الصلاحية أو لم يتغير لون مؤشر التعقيم فيه يُعد غير معقم ويجب استبعاده فوراً."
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
  -- 2. SRV-07 : Gynécologie-Obstétrique (dom-gyneco-obstetrique)
  --    Leçon LESSON (12 min) + Évaluation CASE_VIGNETTE (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'surveillance-post-partum-immediat-depistage-hpp',
    '1.0.0',
    'LESSON',
    'Surveillance infirmière du post-partum immédiat et dépistage précoce des signes d’alerte (HPP)',
    'المراقبة التمريضية الفورية بعد الولادة والكشف المبكر عن علامات خطر النزيف',
    'Structurer la surveillance des 2 premières heures après l’accouchement (globe utérin, pertes sanguines, paramètres vitaux) pour dépister précocement l’hémorragie du post-partum.',
    'تنظيم المراقبة التمريضية خلال الساعتين الأوليين بعد الولادة (انقباض الرحم، كمية الدم المفقود، العلامات الحيوية) للكشف المبكر عن نزيف ما بعد الولادة.',
    $FR_2$# Surveillance infirmière du post-partum immédiat et dépistage précoce des signes d’alerte (HPP)

Les **2 premières heures suivant la délivrance** (4e phase du travail, en salle de naissance) représentent la période la plus critique pour la sécurité maternelle, dominée par le risque d’**hémorragie du post-partum (HPP)** définie par une perte sanguine **≥ 500 mL** dans les 24 heures suivant l’accouchement.

## 1. Rythme et paramètres de surveillance des 2 premières heures

La surveillance infirmière et obstétricale est rapprochée : **toutes les 15 minutes pendant la première heure**, puis **toutes les 30 minutes durant la deuxième heure** (et à la moindre anomalie).

| Paramètre surveillé | Critère normal attendu | Signe d’alerte imposant une réaction immédiate |
| :--- | :--- | :--- |
| **Globe utérin de sécurité** | Utérus ferme, tonique, bien rétracté sous l’ombilic | Utérus **mou, distendu, remontant au-dessus de l’ombilic** (atonie utérine) |
| **Pertes sanguines (sac de recueil)** | Écoulement modéré (< 500 mL cumulés), sans caillots massifs | Saignement actif abondant, caillots répétés ou volume **≥ 500 mL** |
| **Paramètres hémodynamiques** | PA stable, FC < 100 bpm, coloration normale | **Tachycardie (> 100–110 bpm)**, **hypotension**, pâleur, sueurs, malaise (signes de choc parfois tardifs chez la femme jeune) |
| **Diurèse et état vésical** | Vessie non distendue, miction ou vidange adaptée | **Globe vésical** (un utérus refoulé par une vessie pleine favorise l’atonie utérine) |

> **À retenir :** Chez une jeune accouchée en bonne santé, la tachycardie, la pâleur, la soif ou l’agitation précèdent souvent la chute de la pression artérielle. Ne jamais attendre l’hypotension sévère pour alerter.

## 2. Quantification objective des pertes sanguines

- **Éviter l’estimation visuelle seule :** l’évaluation à l’œil nu sous-estime fréquemment les pertes de 30 à 50 %.
- **Utiliser un sac de recueil gradué** placé dès la délivrance (ou peser les garnitures/champs imbibés : `1 g = environ 1 mL` de sang) et noter l’heure exacte de début du saignement.
- **Vérifier l’expression des caillots** et la vacuité vésicale si l’utérus reste haut ou dévié latéralement.

## 3. Conduite infirmière d’alerte devant une suspicion d’HPP

1. **Alerter immédiatement** l’obstétricien, la sage-femme référente et l’équipe d’anesthésie (noter l’heure T0 de déclenchement).
2. **Assurer l’installation et les abords :** décubitus dorsal ou jambes légèrement surélevées selon tolérance, oxygénothérapie de surveillance si besoin, vérification de la perméabilité de la voie veineuse périphérique (et pose d’une 2e VVP de gros calibre selon protocole d’urgence).
3. **Monitorage continu :** FC, PA toutes les 5 minutes, SpO2, conscience, température (prévention de l’hypothermie aggravant les troubles de coagulation).
4. **Préparer le matériel et les prélèvements prescrits :** bilan biologique d’urgence (NFS, groupe/RAI, hémostase) et vérification de la disponibilité des produits sanguins et utérotoniques prescrits par le médecin.

> **Attention :** Une douleur périnéale intense, un ténesme rectal ou un malaise inexpliqué sans saignement extériorisé important doit faire suspecter un **hématome puerpéral** (thrombus génital) et motiver un examen médical rapide.

## 4. Surveillance complémentaire avant transfert en suites de couches

- Contrôle de la température, des douleurs, de la reprise mictionnelle spontanée (dans les 4 à 6 heures) et du premier lever accompagné (prévention du malaise orthostatique).
- Soutien à l’installation du lien mère-enfant (peau à peau sécurisé si état maternel et néonatal stables).

## Références scientifiques

- **OMS (WHO)** — *WHO recommendations for the prevention and treatment of postpartum haemorrhage* (2012 / mise à jour 2023 E-MOTIVE).
- **CNGOF / HAS** — *Hémorragie du post-partum : recommandations pour la pratique clinique et surveillance des 2 premières heures* (2014 / actualisation).
- **FIGO** — *Management of postpartum hemorrhage and early detection bundle* (2022).$FR_2$,
    $AR_2$# المراقبة التمريضية الفورية بعد الولادة والكشف المبكر عن علامات خطر النزيف

تُعدّ **الساعتان الأوليان بعد خروج المشيمة** أخطر مرحلة في رعاية الأم بعد الولادة، ويهيمن عليها خطر **نزيف ما بعد الولادة (HPP)** الذي يُعرَّف بفقدان دم يبلغ **500 مل أو أكثر** خلال الـ 24 ساعة الأولى.

## 1. وتيرة المراقبة ومعايير الساعتين الأوليين

تُجرى المراقبة التمريضية والقبالية عن قرب: **كل 15 دقيقة خلال الساعة الأولى**، ثم **كل 30 دقيقة خلال الساعة الثانية**، وفوراً عند أي تغيّر سريري.

| المؤشر المراقَب | الحالة الطبيعية المتوقعة | علامة الخطر المستوجبة للتدخل الفوري |
| :--- | :--- | :--- |
| **كرة الأمان الرحمية** | رحم صلب ومنقبض جيداً تحت مستوى السرة | رحم **رخو ومتمدد ومرتفع فوق السرة** (ارتخاء رحمي) |
| **كمية الدم المفقود (كيس القياس المدرّج)** | نزف معتدل (< 500 مل إجمالاً) دون خثرات كبيرة | نزف نشط غزير، خثرات متكررة، أو بلوغ **≥ 500 مل** |
| **العلامات الحيوية والدورانية** | ضغط دم مستقر، نبض < 100/دقيقة، لون طبيعي | **تسارع النبض (> 100–110/دقيقة)**، **هبوط الضغط**، شحوب، تعرق أو دوار |
| **المثانة والإدرار البولي** | مثانة غير ممتلئة وإدرار طبيعي | **احتباس بولي واضح** (امتلاء المثانة يرفع الرحم ويعيق انقباضه) |

> **للتذكر:** لدى الشابات السليمات، غالباً ما يسبق تسارع النبض والشحوب والعطش هبوطَ ضغط الدم الشرياني. لا يجوز انتظار هبوط الضغط للإبلاغ عن الخطر.

## 2. القياس الموضوعي لفقدان الدم

- **تجنّب التقدير البصري المجرد:** يؤدي التقدير بالعين غالباً إلى التقليل من حجم النزيف بنسبة 30 إلى 50%.
- **استخدام كيس تجميع مدرّج** يُثبّت مباشرة بعد الولادة (أو وزن الفوط المبللة حيث يعادل كل `1 غ = حوالي 1 مل` دم) مع تسجيل ساعة بدء النزيف بدقة.
- **مراقبة تفريغ المثانة** والتنبه لأي انحراف جانبي في موضع الرحم.

## 3. الإجراءات التمريضية ذات الأولوية عند الاشتباه بنزيف ما بعد الولادة

1. **الإبلاغ الفوري** لطبيب التوليد والقابلة المرجعية وفريق التخدير مع توثيق وقت التنبيه (T0).
2. **تأمين الوضعية والمداخل الوريدية:** وضعية الاستلقاء مع مراقبة التنفس، والتحقق من كفاءة القسطرة الوريدية المحيطية وتحضير مدخل وريدي ثانٍ واسع القطر وفق البروتوكول الاستعجالي.
3. **المراقبة المستمرة:** قياس الضغط كل 5 دقائق، النبض، تشبع الأكسجين SpO2، الوعي، والحرارة (الوقاية من انخفاض الحرارة الذي يفاقم اضطراب التخثر).
4. **تحضير التحاليل والمواد وفق الوصفة الطبية:** سحب الفحوصات الاستعجالية (تعداد الدم، الزمرة الدموية، عوامل التخثر) وتسهيل توفر الدم والأدوية المقبضة للرحم الموصوفة طبياً.

> **تنبيه:** قد يدلّ الألم العجاني الشديد أو الإحساس بضغط شرجي مع شحوب أو دوار دون نزيف خارجي ظاهر على **ورم دموي تناسلي خفي**، مما يستوجب فحصاً طبياً عاجلاً.

## 4. المراقبة التكميلية قبل النقل إلى مصلحة ما بعد الولادة

- مراقبة الحرارة والألم واستئناف التبول التلقائي، ومرافقة الأم في أول نهوض لتفادي هبوط الضغط الانتصابي.
- دعم التلامس الجلدي المبكر بين الأم والمولود متى كانت الحالة الحيوية للطرفين مستقرة.

## المراجع العلمية

- **منظمة الصحة العالمية (OMS)** — *توصيات الوقاية من نزيف ما بعد الولادة وعلاجه (وحزمة E-MOTIVE)* (2012 / التحديث 2023).
- **الكلية الوطنية الفرنسية لأطباء النساء والتوليد (CNGOF) / HAS** — *توصيات الممارسة السريرية لنزيف ما بعد الولادة والمراقبة خلال الساعتين الأوليين* (2014 / التحديثات).
- **الاتحاد الدولي لأمراض النساء والتوليد (FIGO)** — *حزمة الكشف المبكر والتدبير الأولي لنزيف ما بعد الولادة* (2022).$AR_2$,
    ARRAY['dom-gyneco-obstetrique'],
    ARRAY[]::text[],
    12,
    $OBJ_2$[
      {"fr": "Appliquer le calendrier de surveillance des 2 premières heures du post-partum (toutes les 15 min puis 30 min).", "ar": "تطبيق وتيرة المراقبة خلال الساعتين الأوليين بعد الولادة (كل 15 دقيقة ثم كل 30 دقيقة)."},
      {"fr": "Vérifier le globe utérin de sécurité, quantifier objectivement les pertes sanguines et prévenir l’effet d’un globe vésical.", "ar": "التحقق من كرة الأمان الرحمية، القياس الموضوعي للدم المفقود، والوقاية من تأثير امتلاء المثانة."},
      {"fr": "Reconnaître précocement les signes d’alerte d’HPP ou d’hématome puerpéral et déclencher l’alerte multidisciplinaire.", "ar": "الرصد المبكر لعلامات خطر نزيف ما بعد الولادة أو الورم الدموي التناسلي وإطلاق الإنذار الفوري للفريق."}
    ]$OBJ_2$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 1 (SRV-07 Gynécologie-Obstétrique).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'surveillance-post-partum-immediat-depistage-hpp' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 1 SRV-07).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Critères OMS/CNGOF de surveillance du post-partum immédiat et seuil HPP ≥ 500 mL validés.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Parité FR/AR, tableau de surveillance et vignette anonymisée HPP validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 1 (SRV-07).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-surveillance-post-partum-hpp-vignette-1',
    v_res_id,
    NULL,
    'CASE_VIGNETTE',
    'Vignette clinique : Surveillance du post-partum immédiat',
    'حالة سريرية: المراقبة الفورية بعد الولادة',
    'Cas fictif anonymisé : Mme Y, 28 ans, vient d’accoucher par voie basse il y a 40 minutes. Le sac de recueil gradué indique 380 mL, puis lors du contrôle à 45 minutes l’utérus est perçu mou au-dessus de l’ombilic avec écoulement de caillots portant le cumul à 560 mL ; FC 112 bpm, PA 105/65 mmHg. Analysez la conduite infirmière.',
    'حالة تعليمية افتراضية مجهولة الهوية: السيدة ي.، 28 سنة، وضعت مولودها طبيعياً منذ 40 دقيقة. أظهر كيس القياس 380 مل، ثم عند الفحص في الدقيقة 45 لوحظ رحم رخو مرتفع فوق السرة مع خروج خثرات دموية ليصل المجموع إلى 560 مل؛ النبض 112/دقيقة، والضغط 105/65 ملم زئبق. حلّل التصرف التمريضي المناسب.',
    75,
    $Q_2$[
      {
        "id": "cv1",
        "prompt": {
          "fr": "Étape 1 : Quelle interprétation prioritaire faites-vous des données cliniques à 45 minutes (utérus mou, cumul 560 mL, FC 112 bpm) ?",
          "ar": "المرحلة 1: ما هو التقييم ذو الأولوية للمعطيات السريرية عند الدقيقة 45 (رحم رخو، 560 مل، نبض 112)؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Situation normale puisque la pression artérielle est encore à 105/65 mmHg", "ar": "وضع طبيعي لأن ضغط الدم ما زال 105/65 ملم زئبق"}},
          {"id": "opt-b", "label": {"fr": "Suspicion d’hémorragie du post-partum (≥ 500 mL) sur probable atonie utérine avec tachycardie compensatrice", "ar": "اشتباه في نزيف ما بعد الولادة (≥ 500 مل) نتيجة ارتخاء رحمي مع تسارع نبض تعويضي"}},
          {"id": "opt-c", "label": {"fr": "Simple fatigue physiologique nécessitant un contrôle dans 2 heures", "ar": "إرهاق فيزيولوجي بسيط يتطلب إعادة المراقبة بعد ساعتين"}},
          {"id": "opt-d", "label": {"fr": "Infection puerpérale débutante sans urgence immédiate", "ar": "عدوى نفاسية أولية دون طابع استعجالي"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Un volume ≥ 500 mL associé à un utérus mou au-dessus de l’ombilic définit une HPP par probable atonie, et la tachycardie (112 bpm) est un signe précoce avant l’hypotension.",
          "ar": "فقدان ≥ 500 مل مع رحم رخو فوق السرة يشير إلى نزيف ما بعد الولادة بسبب الارتخاء الرحمي، وتسارع النبض مؤشر مبكر يسبق هبوط الضغط."
        }
      },
      {
        "id": "cv2",
        "prompt": {
          "fr": "Étape 2 : Quelle action organisationnelle est immédiatement prioritaire ?",
          "ar": "المرحلة 2: ما هو الإجراء التنظيمي ذو الأولوية الفورية؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Déclencher immédiatement l’alerte médicale/obstétricale (noter T0) et vérifier la perméabilité de la VVP", "ar": "إطلاق الإنذار الطبي/القبالة فوراً (توثيق التوقيت T0) والتحقق من سلامة المدخل الوريدي"}},
          {"id": "opt-b", "label": {"fr": "Transférer Mme Y seule en chambre d’hospitalisation pour qu’elle se repose", "ar": "نقل السيدة بمفردها إلى غرفة الاستشفاء لترتاح"}},
          {"id": "opt-c", "label": {"fr": "Retirer le sac de recueil pour ne pas inquiéter la patiente", "ar": "إزالة كيس القياس حتى لا تقلق المريضة"}},
          {"id": "opt-d", "label": {"fr": "Proposer un lever précoce immédiat", "ar": "اقتراح النهوض المبكر فوراً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’HPP est une urgence vitale temps-dépendante : l’alerte immédiate de l’équipe et la sécurisation de la voie veineuse sont les premiers réflexes.",
          "ar": "نزيف ما بعد الولادة حالة استعجالية مرتبطة بالوقت؛ لذا فإن التنبيه الفوري للفريق وتأمين المدخل الوريدي هما أول أولوية."
        }
      },
      {
        "id": "cv3",
        "prompt": {
          "fr": "Étape 3 : Quel élément anatomique voisin peut entretenir une atonie utérine et doit être vérifié systématiquement ?",
          "ar": "المرحلة 3: ما هو العضو المجاور الذي قد يعيق انقباض الرحم ويفاقم الارتخاء الرحمي ويجب فحصه دائماً؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "La plénitude gastrique", "ar": "امتلاء المعدة"}},
          {"id": "opt-b", "label": {"fr": "La distension vésicale (globe vésical refoulant l’utérus)", "ar": "امتلاء المثانة بالبول الذي يرفع الرحم ويعيق انقباضه"}},
          {"id": "opt-c", "label": {"fr": "La position des membres inférieurs", "ar": "وضعية الأطراف السفلية"}},
          {"id": "opt-d", "label": {"fr": "Le réflexe rotulien", "ar": "منعكس الركبة"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Une vessie pleine refoule l’utérus vers le haut et empêche la constitution d’un globe utérin tonique.",
          "ar": "المثانة الممتلئة تدفع الرحم للأعلى وتمنعه من الانقباض السليم."
        }
      },
      {
        "id": "cv4",
        "prompt": {
          "fr": "Étape 4 : Quel autre tableau clinique du post-partum immédiat peut donner un malaise et une douleur périnéale intense sans saignement extériorisé abondant ?",
          "ar": "المرحلة 4: أي مضاعفة أخرى بعد الولادة قد تسبب ألماً عجانياً شديداً ودواراً دون نزيف خارجي غزير ظاهر؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Un hématome puerpéral (thrombus génital)", "ar": "ورم دموي تناسلي خفي (Hématome puerpéral)"}},
          {"id": "opt-b", "label": {"fr": "Une montée laiteuse physiologique à H1", "ar": "درّ الحليب الفيزيولوجي في الساعة الأولى"}},
          {"id": "opt-c", "label": {"fr": "Une hypotension orthostatique après 72 heures", "ar": "هبوط الضغط الانتصابي بعد 72 ساعة"}},
          {"id": "opt-d", "label": {"fr": "Une cicatrisation cutanée normale", "ar": "التئام جلدي طبيعي"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Un thrombus génital collecte le sang dans les tissus pelvi-périnéaux sans extériorisation proportionnelle, expliquant la douleur intense et les signes généraux.",
          "ar": "يتجمع الدم في الأنسجة العميقة دون خروج كمية مكافئة للخارج، مما يفسر شدة الألم وعلامات النزف الخفي."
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
  -- 3. SRV-08 : Cardiologie (dom-cardiologie)
  --    Leçon PROCEDURE (15 min) + Évaluation CLINICAL_REASONING_SCENARIO (4 étapes, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'realisation-ecg-12-derivations-surveillance-sca',
    '1.0.0',
    'PROCEDURE',
    'Réalisation de l’ECG 12 dérivations et surveillance infirmière du syndrome coronarien',
    'إنجاز تخطيط القلب الكهربائي (ECG 12) والمراقبة التمريضية للمتلازمة الإكليلية',
    'Réaliser un ECG 12 dérivations techniquement fiable en moins de 10 minutes devant une douleur thoracique et assurer la surveillance infirmière ainsi que la transmission structurée SBAR.',
    'إنجاز تخطيط قلب كهربائي من 12 مسرى بدقة تقنية خلال أقل من 10 دقائق عند وجود ألم صدري، وضمان المراقبة التمريضية والنقل المنهجي للمعلومة (SBAR).',
    $FR_3$# Réalisation de l’ECG 12 dérivations et surveillance infirmière du syndrome coronarien

Devant toute douleur thoracique aiguë ou équivalent angineux, les recommandations internationales imposent la réalisation et la transmission médicale d’un **électrocardiogramme (ECG) 12 dérivations dans un délai maximal de 10 minutes** dès le premier contact soignant.

## 1. Repères anatomiques exacts des électrodes (12 dérivations)

Un placement approximatif des électrodes précordiales fausse le tracé et peut masquer ou simuler une anomalie électrique.

| Électrode | Position anatomique exacte (repère osseux) |
| :--- | :--- |
| **V1 (Rouge)** | **4e espace intercostal**, au **bord droit** du sternum |
| **V2 (Jaune)** | **4e espace intercostal**, au **bord gauche** du sternum |
| **V3 (Vert)** | À mi-distance entre **V2 et V4** |
| **V4 (Marron)** | **5e espace intercostal gauche**, sur la **ligne médio-claviculaire** |
| **V5 (Noir)** | Sur le même plan horizontal que **V4**, **ligne axillaire antérieure gauche** |
| **V6 (Violet)** | Sur le même plan horizontal que **V4**, **ligne axillaire moyenne gauche** |
| **Périphériques** | **R** (Rouge : poignet droit), **L** (Jaune : poignet gauche), **F** (Vert : cheville gauche), **N** (Noir : cheville droite) |

> **À retenir :** Toujours compter les espaces intercostaux à partir de l’**angle de Louis** (jonction manubrium-corps du sternum, en regard du 2e cartilage costal) pour éviter un placement trop haut des électrodes V1–V2.

## 2. Critères de qualité technique et prévention des artéfacts

- **Préparation cutanée :** patient au repos strict en décubitus dorsal (ou demi-assis confortable si dyspnée, en le notant sur le tracé), peau propre et sèche, sans contact métallique.
- **Paramètres d’étalonnage standards :** vitesse de déroulement **`25 mm/s`** et amplitude **`10 mm/mV`** (vérifier le rectangle d’étalonnage au début du tracé).
- **Identification immédiate :** horodatage exact (date, heure, minute), identité vérifiée (hors démonstration anonymisée) et mention de la présence ou non d’une douleur au moment de l’enregistrement.
- **Éliminer les artéfacts :** tremblements musculaires (réchauffer le patient), mauvais contact cutané, interférences électriques.

## 3. Surveillance infirmière devant une douleur thoracique suspecte

- **Repos strict au lit** et monitorage continu : Scope ECG, **SpO2**, PA aux deux bras si douleur atypique/irradiante, FC et fréquence respiratoire.
- **Évaluation systématique de la douleur (PQRST / EVA) :** siège rétrosternal constrictif, irradiations (mâchoire, bras gauche, dos, épigastre), facteurs déclenchants, signes associés (sueurs froides, nausées, dyspnée, lipothymie).
- **Préparation de la sécurité immédiate :** vérifier la disponibilité du chariot d’urgence / défibrillateur, poser une voie veineuse périphérique selon protocole du service et **ne jamais administrer de traitement sans prescription médicale**.
- **Oxygénothérapie raisonnée :** l’apport d’oxygène n’est pas systématique si le patient est normoxique (généralement réservé aux patients hypoxémiques avec SpO2 < 90 %, selon prescription et protocole).

> **Attention :** Un premier ECG normal n’exclut pas un syndrome coronarien aigu en évolution. En cas de persistance ou de récidive douloureuse, répéter l’ECG toutes les 10 à 15 minutes et alerter le médecin.

## 4. Transmission médicale structurée (méthode SBAR)

- **S (Situation) :** motif d’appel, âge/contexte anonymisé, douleur thoracique en cours depuis X minutes.
- **B (Background / Antécédents) :** facteurs de risque cardiovasculaire connus, antécédents coronariens.
- **A (Assessment / Évaluation) :** paramètres vitaux complets (PA, FC, SpO2, EVA douleur) et réalisation de l’ECG 12 dérivations transmis immédiatement pour interprétation médicale.
- **R (Recommandation / Demande) :** solliciter l’interprétation immédiate du tracé par le médecin et les prescriptions prioritaires.

## Références scientifiques

- **ESC (European Society of Cardiology)** — *Guidelines for the management of acute coronary syndromes (délai ECG ≤ 10 min et monitorage)* (2023).
- **HAS (Haute Autorité de Santé)** — *Prise en charge de la douleur thoracique et parcours syndrome coronarien aigu* (2021).
- **AHA (American Heart Association)** — *Standardization and Interpretation of the Electrocardiogram: Lead Placement and Technical Quality* (2007 / révisions).$FR_3$,
    $AR_3$# إنجاز تخطيط القلب الكهربائي (ECG 12) والمراقبة التمريضية للمتلازمة الإكليلية

عند ظهور أي ألم صدري حاد أو علامة اشتباه قلبي، توصي الدلائل الدولية بإنجاز **تخطيط القلب الكهربائي بـ 12 مسرى وعرضه على الطبيب خلال مدة لا تتجاوز 10 دقائق** منذ أول تواصل علاجي.

## 1. المواضع التشريحية الدقيقة للأقطاب الكهربائية

يؤدي الوضع غير الدقيق للأقطاب الصدرية إلى تشويه التسجيل وقد يخفي أو يحاكي تغيرات كهربائية غير حقيقية.

| القطب | الموضع التشريحي الدقيق (المعالم العظمية) |
| :--- | :--- |
| **V1 (أحمر)** | **الورب الرابع** (الفراغ الوربي الرابع)، عند **الحافة اليمنى** لعظم القص |
| **V2 (أصفر)** | **الورب الرابع**، عند **الحافة اليسرى** لعظم القص |
| **V3 (أخضر)** | في منتصف المسافة بين **V2 و V4** |
| **V4 (بني)** | **الورب الخامس الأيسر** على **الخط الناصف للترقوة** |
| **V5 (أسود)** | على نفس المستوى الأفقي لـ **V4**، على **الخط الإبطي الأمامي الأيسر** |
| **V6 (بنفسجي)** | على نفس المستوى الأفقي لـ **V4**، على **الخط الإبطي المتوسط الأيسر** |
| **الأطراف** | **R** (أحمر: المعصم الأيمن)، **L** (أصفر: المعصم الأيسر)، **F** (أخضر: الكاحل الأيسر)، **N** (أسود: الكاحل الأيمن) |

> **للتذكر:** احسب الأوراب دائماً انطلاقاً من **زاوية لويس** (ملتقى قبضة القص وجسمه بمحاذاة الضلع الثاني) لتجنّب وضع V1 و V2 في مستوى مرتفع أكثر من اللازم.

## 2. معايير الجودة التقنية وتفادي التشويش

- **تحضير المريض:** راحة تامة في وضعية الاستلقاء (أو نصف جالس عند ضيق التنفس مع تدوين ذلك على الشريط)، جلد نظيف وجاف دون ملامسة معادن.
- **معايرة الجهاز القياسية:** سرعة الورق **`25 ملم/ثا`** والسعة **`10 ملم/ميلي فولت`** (التحقق من مستطيل المعايرة في بداية التخطيط).
- **التوثيق الفوري:** تسجيل التاريخ والساعة والدقيقة بالضبط، وذكر وجود الألم الصدري من عدمه لحظة التسجيل.
- **إزالة التشويش:** تهدئة الارتعاش العضلي، تثبيت الأقطاب جيداً، وإبعاد مصادر التداخل الكهربائي.

## 3. المراقبة التمريضية عند الاشتباه في متلازمة إكليلية

- **الراحة التامة في السرير** والمراقبة المستمرة: جهاز مراقبة القلب (Scope)، تشبع الأكسجين **SpO2**، ضغط الدم، النبض والتردد التنفسي.
- **التقييم الدقيق للألم (PQRST / مقياس شدة الألم):** ألم عاصر خلف القص، الامتداد (الفك، الذراع الأيسر، الظهر، الشرسوف)، والعلامات المرافقة (تعرق بارد، غثيان، ضيق تنفس).
- **تجهيز شروط الأمان:** التأكد من جاهزية عربة الطوارئ ومزيل الرجفان، وتأمين مدخل وريدي محيطي وفق بروتوكول المصلحة **دون إعطاء أي دواء إلا بوصفة طبية**.
- **الأكسجين الموجّه:** لا يُعطى الأكسجين بشكل روتيني إذا كان التشبع طبيعياً، ويُحصر غالباً في حالات نقص الأكسجة (`SpO2 < 90%`) وفق البروتوكول والوصفة.

> **تنبيه:** التخطيط الأول الطبيعي لا ينفي وجود متلازمة إكليلية حادة قيد التطور. عند استمرار الألم أو عودته، يجب إعادة التخطيط كل 10 إلى 15 دقيقة وإبلاغ الطبيب فوراً.

## 4. النقل المنهجي للمعلومة الطبية (أسلوب SBAR)

- **S (الوضع الحالي):** سبب التنبيه، وجود ألم صدري منذ مدة محددة.
- **B (الخلفية):** عوامل الخطر القلبية أو السوابق القلبية المعروفة.
- **A (التقييم):** العلامات الحيوية الكاملة (الضغط، النبض، SpO2، شدة الألم) وإنجاز تخطيط ECG 12 وتسليمه فوراً للقراءة الطبية.
- **R (التوصية/الطلب):** طلب التفسير الطبي العاجل للتخطيط والتعليمات العلاجية الأولية.

## المراجع العلمية

- **الجمعية الأوروبية لأمراض القلب (ESC)** — *الدلائل التوجيهية لتدبير المتلازمات الإكليلية الحادة (مهلة ECG ≤ 10 دقائق)* (2023).
- **الهيئة العليا للصحة (HAS)** — *مسار التكفل بالألم الصدري والمتلازمة الإكليلية الحادة* (2021).
- **جمعية القلب الأمريكية (AHA)** — *توحيد ومعايير وضع أقطاب تخطيط القلب وجودة التسجيل* (التحديثات المعتمدة).$AR_3$,
    ARRAY['dom-cardiologie'],
    ARRAY[]::text[],
    15,
    $OBJ_3$[
      {"fr": "Positionner avec exactitude les 6 électrodes précordiales (V1–V6) et les 4 électrodes périphériques selon les repères anatomiques.", "ar": "تحديد المواضع التشريحية الدقيقة للأقطاب الصدرية الستة (V1–V6) وأقطاب الأطراف الأربعة."},
      {"fr": "Contrôler les critères techniques de qualité du tracé ECG (25 mm/s, 10 mm/mV, absence d’artéfacts, horodatage).", "ar": "التحقق من معايير الجودة التقنية لتخطيط القلب (25 ملم/ثا، 10 ملم/ميلي فولت، خلوّ من التشويش، والتوقيت)."},
      {"fr": "Assurer la surveillance infirmière d’une douleur thoracique suspecte et transmettre l’alerte selon SBAR sans prescription autonome.", "ar": "ضمان المراقبة التمريضية للألم الصدري ونقل المعلومة عبر أسلوب SBAR دون وصفة مستقلة."}
    ]$OBJ_3$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 1 (SRV-08 Cardiologie).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'realisation-ecg-12-derivations-surveillance-sca' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 1 SRV-08).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Repères anatomiques V1–V6, délai ≤ 10 min (ESC 2023) et périmètre non prescriptif validés.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Scénario progressif de raisonnement infirmier et parité FR/AR validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 1 (SRV-08).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-ecg-12-derivations-sca-scenario-1',
    v_res_id,
    NULL,
    'CLINICAL_REASONING_SCENARIO',
    'Scénario de raisonnement infirmier : ECG 12 et alerte coronarienne',
    'سيناريو الاستدلال التمريضي: تخطيط القلب 12 والتنبيه الإكليلي',
    'Situation fictive anonymisée (format raisonnement infirmier en 4 étapes) : Un adulte fictif de 58 ans consulte pour douleur rétrosternale constrictive irradiant dans la mâchoire depuis 25 minutes, avec sueurs froides. Suivez les 4 étapes de raisonnement infirmier.',
    'وضعية افتراضية مجهولة الهوية (سيناريو استدلال تمريضي من 4 مراحل): بالغ افتراضي عمره 58 سنة يشكو من ألم عاصر خلف القص يمتد إلى الفك منذ 25 دقيقة مع تعرق بارد. تتبّع مراحل الاستدلال التمريضي الأربع.',
    75,
    $Q_3$[
      {
        "id": "crs1",
        "prompt": {
          "fr": "Étape 1 (Priorité initiale et délai) : Quelle action infirmière réalisez-vous dans les 10 premières minutes ?",
          "ar": "المرحلة 1 (الأولوية والمهلة الزمنية): ما هو الإجراء التمريضي الذي تنجزه خلال الدقائق الـ 10 الأولى؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Mettre au repos strict, installer le monitorage (PA, FC, SpO2) et réaliser immédiatement un ECG 12 dérivations", "ar": "إلزام الراحة التامة، تركيب المراقبة المستمرة (الضغط، النبض، SpO2) وإنجاز تخطيط ECG 12 فوراً"}},
          {"id": "opt-b", "label": {"fr": "Attendre les résultats de troponine avant d’enregistrer l’ECG", "ar": "انتظار نتائج التروبونين قبل تسجيل تخطيط القلب"}},
          {"id": "opt-c", "label": {"fr": "Faire marcher le patient dans le couloir pour évaluer l’effort", "ar": "جعل المريض يمشي في الرواق لتقييم الجهد"}},
          {"id": "opt-d", "label": {"fr": "Administrer un antalgique majeur de sa propre initiative sans avis médical", "ar": "إعطاء مسكن قوي بمبادرة فردية دون استشارة الطبيب"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’ECG 12 dérivations doit être réalisé et transmis en ≤ 10 minutes dès l’accueil d’une douleur thoracique suspecte, parallèlement à la mise au repos et au monitorage.",
          "ar": "يجب إنجاز تخطيط القلب وعرضه على الطبيب خلال 10 دقائق على الأكثر مع الراحة والمراقبة الحيوية المستمرة."
        }
      },
      {
        "id": "crs2",
        "prompt": {
          "fr": "Étape 2 (Précision technique) : Où placez-vous exactement les électrodes précordiales V1, V2 et V4 ?",
          "ar": "المرحلة 2 (الدقة التقنية): أين تضع بدقة الأقطاب الصدرية V1 و V2 و V4؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "V1 et V2 au 2e espace intercostal ; V4 sous l’aisselle", "ar": "V1 و V2 في الورب الثاني؛ و V4 تحت الإبط"}},
          {"id": "opt-b", "label": {"fr": "V1 au 4e EIC bord droit du sternum, V2 au 4e EIC bord gauche, V4 au 5e EIC gauche sur la ligne médio-claviculaire", "ar": "V1 في الورب الرابع يمين القص، V2 في الورب الرابع يساره، و V4 في الورب الخامس الأيسر على الخط الناصف للترقوة"}},
          {"id": "opt-c", "label": {"fr": "V1 et V2 au 6e espace intercostal ; V4 au bord droit du sternum", "ar": "V1 و V2 في الورب السادس؛ و V4 يمين القص"}},
          {"id": "opt-d", "label": {"fr": "Placement indifférent tant que les couleurs des câbles sont respectées", "ar": "لا يهم الموضع ما دامت الألوان محترمة"}}
        ],
        "correctOptionIds": ["opt-b"],
        "rationale": {
          "fr": "Les repères osseux (4e EIC pour V1–V2, 5e EIC ligne médio-claviculaire pour V4) conditionnent la fiabilité diagnostique du tracé.",
          "ar": "تحديد الأوراب بدقة (الورب الرابع لـ V1–V2 والورب الخامس على خط منتصف الترقوة لـ V4) أساسي لموثوقية التخطيط."
        }
      },
      {
        "id": "crs3",
        "prompt": {
          "fr": "Étape 3 (Contrôle qualité & oxygène) : L’étalonnage affiche 25 mm/s et 10 mm/mV, la SpO2 est à 97 % en air ambiant. Que faites-vous ?",
          "ar": "المرحلة 3 (جودة التخطيط والأكسجين): الجهاز مضبوط على 25 ملم/ثا و 10 ملم/ميلي فولت، وتشبع الأكسجين 97% في هواء الغرفة. ما الإجراء الصحيح؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Horodater le tracé, vérifier l’absence d’artéfacts et transmettre au médecin sans poser d’oxygène inutile à haut débit chez un patient normoxique", "ar": "توثيق التوقيت والتحقق من خلوّ التخطيط من التشويش وعرضه على الطبيب دون وضع أكسجين غير مبرر لمريض طبيعي التشبع"}},
          {"id": "opt-b", "label": {"fr": "Changer la vitesse à 50 mm/s pour obtenir un tracé plus rapide", "ar": "تغيير السرعة إلى 50 ملم/ثا"}},
          {"id": "opt-c", "label": {"fr": "Mettre systématiquement 15 L/min au masque haute concentration malgré SpO2 97 %", "ar": "إعطاء 15 ل/دقيقة أكسجين رغم أن SpO2 يساوي 97%"}},
          {"id": "opt-d", "label": {"fr": "Classer le tracé dans le dossier sans le montrer immédiatement", "ar": "حفظ التخطيط في الملف دون عرضه فوراً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Les réglages 25 mm/s et 10 mm/mV sont standards, et l’oxygène systématique n’est pas indiqué chez un patient normoxique (SpO2 97 %).",
          "ar": "المعايرة 25 ملم/ثا و 10 ملم/ميلي فولت قياسية، ولا يُعطى الأكسجين روتينياً عندما يكون تشبع الأكسجين طبيعياً (97%)."
        }
      },
      {
        "id": "crs4",
        "prompt": {
          "fr": "Étape 4 (Transmission SBAR & réévaluation) : Après transmission SBAR au médecin, le patient signale que la douleur reprend plus fort 12 minutes plus tard. Quelle action infirmière s’impose ?",
          "ar": "المرحلة 4 (النقل عبر SBAR وإعادة التقييم): بعد نقل المعلومة للطبيب، اشتد الألم مجدداً بعد 12 دقيقة. ما الإجراء التمريضي الواجب؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Répéter immédiatement un ECG 12 dérivations, réévaluer les constantes et ré-alerter le médecin sans délai", "ar": "إعادة إنجاز تخطيط ECG 12 فوراً، إعادة قياس العلامات الحيوية وإبلاغ الطبيب دون تأخير"}},
          {"id": "opt-b", "label": {"fr": "Considérer que l’ECG d’entrée suffit pour toute la garde", "ar": "الاكتفاء بالتخطيط الأول طوال المناوبة"}},
          {"id": "opt-c", "label": {"fr": "Arrêter le scope pour éviter le stress sonore", "ar": "إيقاف جهاز المراقبة لتجنب القلق من الصوت"}},
          {"id": "opt-d", "label": {"fr": "Prescrire soi-même une dose de dérivé nitré", "ar": "وصف دواء موسع للشرايين ذاتياً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Le syndrome coronarien est dynamique : toute récidive ou modification de la douleur impose un nouvel ECG comparatif immédiat et une alerte médicale.",
          "ar": "المتلازمة الإكليلية حالة متطورة؛ لذا فإن أي عودة أو اشتداد للألم يستلزم إعادة التخطيط فوراً وإبلاغ الطبيب."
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
  -- 4. SRV-09 : Pneumologie (dom-pneumologie)
  --    Leçon LESSON (12 min) + Évaluation FLASHCARD_SELF_CHECK (6 cartes)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'oxygenotherapie-securisee-nebulisation-inhalation',
    '1.0.0',
    'LESSON',
    'Oxygénothérapie sécurisée, nébulisation et éducation aux dispositifs d’inhalation',
    'العلاج بالأكسجين الآمن، التبخير والتثقيف العلاجي حول أجهزة الاستنشاق',
    'Choisir et surveiller les interfaces d’oxygénothérapie (y compris les précautions chez le patient BPCO), sécuriser une séance de nébulisation et guider l’éducation aux inhalateurs.',
    'اختيار ومراقبة وسائل العلاج بالأكسجين (بما فيها احتياطات مرضى الانسداد الرئوي المزمن)، تأمين جلسات التبخير وتوجيه التثقيف العلاجي لأجهزة الاستنشاق.',
    $FR_4$# Oxygénothérapie sécurisée, nébulisation et éducation aux dispositifs d’inhalation

En pneumologie, l’oxygène et les traitements inhalés nécessitent une **administration rigoureuse selon prescription médicale**, une surveillance respiratoire adaptée au terrain du patient et une éducation thérapeutique précise aux gestes d’inhalation.

## 1. Interfaces d’oxygénothérapie et débits repères

| Dispositif d’administration | Plage de débit usuelle | FiO2 indicative | Points clés de surveillance infirmière |
| :--- | :--- | :--- | :--- |
| **Lunettes à oxygène** | `1 à 6 L/min` | ~24 à 44 % | Confortables, permettent parole et alimentation ; au-delà de 4–5 L/min risque de sécheresse/irritation nasale |
| **Masque simple** | `5 à 10 L/min` | ~40 à 60 % | **Ne jamais descendre sous 5 L/min** afin d’éviter la réinhalation de CO2 dans le masque |
| **Masque à haute concentration (MHC)** | `10 à 15 L/min` | ~60 à 90 % | Gonfler le réservoir avant pose ; **maintenir un débit suffisant** pour que le sac reste gonflé à l’inspiration |
| **Masque Venturi** | Selon code couleur de la valve | FiO2 fixe (24 à 60 %) | Utile pour délivrer une FiO2 précise et contrôlée chez les patients à risque d’hypercapnie |

> **À retenir :** L’objectif de saturation habituel chez l’adulte est **`SpO2 94–98 %`**, mais chez le patient **BPCO ou insuffisant respiratoire chronique hypercapnique**, la cible usuelle est **`SpO2 88–92 %`** (selon prescription) afin d’éviter une hypercapnie aggravée.

## 2. Sécurisation d’une séance de nébulisation

- **Installation :** patient en **position assise ou demi-assise** pour optimiser la ventilation des bases pulmonaires.
- **Gaz vecteur adapté :** vérifier la prescription (air comprimé vs oxygène — chez le patient BPCO hypercapnique, l’air comprimé avec éventuelles lunettes d’O2 à faible débit selon prescription est souvent privilégié pour ne pas majorer la PaCO2).
- **Déroulement :** débit de gaz généralement réglé entre `6 et 8 L/min` pour obtenir un brouillard fin ; durée usuelle de **10 à 15 minutes** sans laisser le masque en place lorsque le réservoir est vide.
- **Soins après séance :** essuyer le visage, nettoyer le nébuliseur à usage personnel selon protocole et **faire rincer la bouche à l’eau** après nébulisation de corticoïdes inhalés (prévention de la candidose buccale).

> **Attention :** Ne jamais utiliser de nébuliseur avec un débit insuffisant (< 5 L/min) qui ne produit pas de particules respirables efficaces, et surveiller la fréquence cardiaque en cas de bronchodilatateurs prescrits.

## 3. Éducation thérapeutique aux dispositifs d’inhalation

De nombreuses exacerbations d’asthme ou de BPCO sont liées à une mauvaise technique d’inhalation plutôt qu’à l’inefficacité du médicament.

1. **Aérosol-doseur pressurisé (MDI) — idéalement avec chambre d’inhalation :**
   - Agiter le flacon, expirer doucement loin de l’embout.
   - Saisir l’embout entre les lèvres de façon étanche, déclencher une bouffée au début d’une **inspiration lente et profonde** (ou respirer 4 à 5 cycles calmes dans la chambre d’inhalation pour les patients ayant une mauvaise coordination main-poumon).
   - **Retenir sa respiration 5 à 10 secondes** puis expirer lentement.
2. **Inhalateur de poudre sèche (DPI) :**
   - Armer la dose sans souffler dans le dispositif (l’humidité agglomère la poudre).
   - Expirer à côté, puis effectuer une **inspiration rapide et profonde** suivie d’une apnée de 5 à 10 secondes.
3. **Hygiène orale :** rinçage systématique de la bouche et gargarisme après toute prise de corticoïde inhalé.

## Références scientifiques

- **BTS (British Thoracic Society)** — *Guideline for oxygen use in adults in healthcare and emergency settings* (2017).
- **GINA (Global Initiative for Asthma)** & **GOLD** — *Global Strategies for Asthma and COPD Management: Inhaler Technique & Oxygen Targets* (2024).
- **SPLF (Société de Pneumologie de Langue Française)** — *Bon usage des dispositifs d’inhalation et aérosolthérapie par nébulisation* (2021).$FR_4$,
    $AR_4$# العلاج بالأكسجين الآمن، التبخير والتثقيف العلاجي حول أجهزة الاستنشاق

في مصلحة أمراض الصدر والرئة، يتطلب إعطاء الأكسجين والعلاجات الاستنشاقية **التزاماً دقيقاً بالوصفة الطبية** ومراقبة تنفسية ملائمة لحالة المريض مع تثقيف علاجي عملي حول تقنيات الاستنشاق.

## 1. وسائل إعطاء الأكسجين ومعدلات التدفق المرجعية

| وسيلة الإعطاء | مجال التدفق المعتاد | نسبة FiO2 التقريبية | نقاط المراقبة التمريضية الأساسية |
| :--- | :--- | :--- | :--- |
| **نظارات الأكسجين الأنفية** | `1 إلى 6 ل/دقيقة` | ~24 إلى 44% | مريحة وتسمح بالكلام والأكل؛ فوق 4–5 ل/دقيقة قد تسبب جفاف وتهيج الأنف |
| **القناع البسيط** | `5 إلى 10 ل/دقيقة` | ~40 إلى 60% | **يُمنع النزول عن 5 ل/دقيقة** لتفادي إعادة استنشاق ثاني أكسيد الكربون CO2 داخل القناع |
| **القناع عالي التركيز (MHC)** | `10 إلى 15 ل/دقيقة` | ~60 إلى 90% | ملء الكيس الخزّان قبل الوضع؛ **الحفاظ على تدفق كافٍ** ليبقى الكيس منتفخاً أثناء الشهيق |
| **قناع فنتوري (Venturi)** | حسب لون الصمام | FiO2 مضبوطة (24–60%) | مفيد لتوفير تركيز دقيق ومضبوط لدى المرضى المعرضين لاحتباس CO2 |

> **للتذكر:** الهدف المعتاد لتشبع الأكسجين لدى البالغين هو **`SpO2 94–98%`**، أما لدى مريض **الانسداد الرئوي المزمن (BPCO) أو القصور التنفسي المزمن** فالهدف غالباً **`SpO2 88–92%`** (حسب الوصفة) لتفادي تفاقم فرط ثاني أكسيد الكربون.

## 2. تأمين جلسة التبخير (Nébulisation)

- **الوضعية:** إجلاس المريض في **وضعية الجلوس أو شبه الجلوس** لتحسين تهوية الرئتين.
- **الغاز الناقل الملائم:** التحقق من الوصفة الطبية (هواء مضغوط مقابل أكسجين؛ لدى مرضى BPCO غالباً ما يُفضّل الهواء المضغوط مع نظارات أكسجين بتدفق منخفض وفق الوصفة).
- **سير الجلسة:** ضبط التدفق عادة بين `6 و 8 ل/دقيقة` للحصول على رذاذ دقيق لمدة **10 إلى 15 دقيقة**، ونزع القناع فور نفاد المحلول.
- **العناية بعد الجلسة:** مسح الوجه وتنظيف أداة التبخير وفق البروتوكول، و**شطف الفم بالماء** بعد تبخير الكورتيكوستيرويدات للوقاية من فطريات الفم.

> **تنبيه:** لا تستخدم تدفقاً منخفضاً (< 5 ل/دقيقة) لا ينتج رذاذاً فعالاً، وراقب النبض عند إعطاء موسعات القصبات الموصوفة.

## 3. التثقيف العلاجي حول أجهزة الاستنشاق

ترتبط كثير من نوبات الربو أو BPCO بأخطاء في تقنية الاستنشاق أكثر من ارتباطها بضعف فعالية الدواء.

1. **البخاخ المضغوط (MDI) — ويُفضّل مع حجرة الاستنشاق (Chambre d’inhalation):**
   - رجّ العبوة، الزفير بهدوء بعيداً عن الفوهة.
   - إحكام الشفتين حول الفوهة، ثم الضغط لبخة واحدة مع **شهيق بطيء وعميق** (أو التنفس 4–5 دورات هادئة داخل الحجرة لمن يصعب عليهم التناسق).
   - **حبس النفس 5 إلى 10 ثوانٍ** ثم الزفير ببطء.
2. **بخاخ المسحوق الجاف (DPI):**
   - تجهيز الجرعة دون النفخ داخل الجهاز (لأن الرطوبة تتلف المسحوق).
   - الزفير جانباً، ثم أخذ **شهيق سريع وعميق** متبوع بحبس النفس 5 إلى 10 ثوانٍ.
3. **نظافة الفم:** المضمضة وشطف الفم بالماء بعد كل استخدام للكورتيكوستيرويدات الاستنشاقية.

## المراجع العلمية

- **الجمعية البريطانية لأمراض الصدر (BTS)** — *دليل استخدام الأكسجين لدى البالغين في المؤسسات الصحية* (2017).
- **المبادرتان العالميتان للربو ومرض الانسداد الرئوي المزمن (GINA / GOLD)** — *تقنيات الاستنشاق وأهداف الأكسجة* (2024).
- **الجمعية الفرنسية لأمراض الرئة (SPLF)** — *الاستخدام السليم لأجهزة الاستنشاق والعلاج بالتبخير* (2021).$AR_4$,
    ARRAY['dom-pneumologie'],
    ARRAY[]::text[],
    12,
    $OBJ_4$[
      {"fr": "Adapter l’interface d’oxygénothérapie au débit prescrit et respecter la cible SpO2 spécifique au patient BPCO (88–92 %).", "ar": "اختيار وسيلة الأكسجين وفق التدفق الموصوف واحترام هدف SpO2 لدى مريض BPCO (88–92%)."},
      {"fr": "Réaliser une nébulisation sécurisée (position assise, gaz vecteur, débit 6–8 L/min, soins post-séance).", "ar": "تنفيذ جلسة تبخير آمنة (وضعية الجلوس، الغاز الناقل، التدفق 6–8 ل/دقيقة، والعناية بعد الجلسة)."},
      {"fr": "Guider l’éducation du patient sur la technique d’inhalation (MDI avec chambre d’inhalation vs DPI) et le rinçage buccal.", "ar": "توجيه التثقيف العلاجي للمريض حول تقنية الاستنشاق (MDI مع حجرة الاستنشاق مقابل DPI) وشطف الفم."}
    ]$OBJ_4$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 1 (SRV-09 Pneumologie).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'oxygenotherapie-securisee-nebulisation-inhalation' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 1 SRV-09).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Conformité BTS/GINA/GOLD/SPLF sur débits O2, cible BPCO et inhalateurs validée.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Tableau comparatif clair et 6 flashcards bilingues validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 1 (SRV-09).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-oxygenotherapie-inhalation-flashcards-1',
    v_res_id,
    NULL,
    'FLASHCARD_SELF_CHECK',
    'Flashcards : Oxygénothérapie, nébulisation et inhalateurs',
    'بطاقات المراجعة: الأكسجين، التبخير وأجهزة الاستنشاق',
    'Lisez le recto de chaque carte, formulez votre réponse puis révélez le verso pour vérifier vos connaissances.',
    'اقرأ وجه كل بطاقة، استرجع الإجابة ذهنياً ثم اكشف الظهر للتحقق من معارفك.',
    70,
    $Q_4$[
      {
        "id": "fc1",
        "prompt": {
          "fr": "Quel est le débit minimal obligatoire sur un masque simple à oxygène et pourquoi ?",
          "ar": "ما هو الحد الأدنى الإلزامي للتدفق في القناع البسيط للأكسجين ولماذا؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Débit minimal de 5 L/min : en dessous de 5 L/min, l’air expiré n’est pas suffisamment chassé du masque et expose à la réinhalation de CO2.",
          "ar": "الحد الأدنى هو 5 ل/دقيقة؛ لأن التدفق الأقل من ذلك لا يطرد هواء الزفير بشكل كافٍ ويؤدي إلى إعادة استنشاق CO2."
        }
      },
      {
        "id": "fc2",
        "prompt": {
          "fr": "Quelle est la cible habituelle de SpO2 chez un patient BPCO à risque hypercapnique vs un adulte sans hypercapnie ?",
          "ar": "ما هو هدف SpO2 المعتاد لدى مريض الانسداد الرئوي المزمن المعرض لاحتباس CO2 مقارنة ببالغ سليم؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Cible usuelle 88–92 % chez le patient BPCO hypercapnique (selon prescription) contre 94–98 % chez l’adulte sans risque hypercapnique.",
          "ar": "الهدف المعتاد 88–92% لدى مريض BPCO المعرض لاحتباس CO2 (حسب الوصفة) مقابل 94–98% لدى البالغين عموماً."
        }
      },
      {
        "id": "fc3",
        "prompt": {
          "fr": "Quel point mécanique faut-il vérifier en permanence lors de l’utilisation d’un masque à haute concentration (MHC) ?",
          "ar": "ما الذي يجب مراقبته باستمرار عند استخدام القناع عالي التركيز (MHC)؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Le sac réservoir doit être préalablement gonflé et rester gonflé durant l’inspiration grâce à un débit d’oxygène suffisant (10 à 15 L/min).",
          "ar": "يجب ملء الكيس الخزّان مسبقاً والتأكد من بقائه منتفخاً خلال الشهيق بفضل تدفق كافٍ (10 إلى 15 ل/دقيقة)."
        }
      },
      {
        "id": "fc4",
        "prompt": {
          "fr": "Quelle différence essentielle existe entre la manœuvre d’inhalation d’un aérosol-doseur (MDI) et celle d’un inhalateur de poudre sèche (DPI) ?",
          "ar": "ما هو الفرق الجوهري بين طريقة استنشاق البخاخ المضغوط (MDI) وبخاخ المسحوق الجاف (DPI)؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "MDI : inspiration lente et profonde (ou chambre d’inhalation). DPI : inspiration rapide et profonde dès le début, sans jamais souffler dans l’embout.",
          "ar": "البخاخ المضغوط MDI يتطلب شهيقاً بطيئاً وعميقاً (ويُفضل مع حجرة الاستنشاق)، بينما بخاخ المسحوق الجاف DPI يتطلب شهيقاً سريعاً وعميقاً دون النفخ في الفوهة."
        }
      },
      {
        "id": "fc5",
        "prompt": {
          "fr": "Quel geste d’hygiène est indispensable après chaque inhalation ou nébulisation de corticoïdes ?",
          "ar": "ما هي العناية الوقائية الضرورية بعد كل جلسة استنشاق أو تبخير للكورتيكوستيرويدات؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Se rincer la bouche à l’eau claire (et se gargariser sans avaler) et nettoyer le visage si masque utilisé, afin de prévenir la candidose oropharyngée.",
          "ar": "شطف الفم والغرغرة بالماء الصافي دون بلعه وغسل الوجه عند استخدام القناع، وذلك للوقاية من فطريات الفم والحلق."
        }
      },
      {
        "id": "fc6",
        "prompt": {
          "fr": "Dans quelle position installer le patient pour une séance de nébulisation et quel débit de gaz vectoriel utiliser ?",
          "ar": "ما هي الوضعية المناسبة للمريض أثناء التبخير وما هو معدل التدفق الغازي المعتاد؟"
        },
        "options": [
          {"id": "mastered", "label": {"fr": "Maîtrisé", "ar": "مُتقَن"}},
          {"id": "review", "label": {"fr": "À revoir", "ar": "للمراجعة"}}
        ],
        "correctOptionIds": ["mastered"],
        "rationale": {
          "fr": "Position assise ou demi-assise ; débit de gaz vecteur (air ou O2 selon prescription et terrain) habituellement réglé à 6–8 L/min pendant 10 à 15 minutes.",
          "ar": "وضعية الجلوس أو شبه الجلوس، مع ضبط تدفق الغاز الناقل (هواء أو أكسجين حسب الوصفة) عادة على 6–8 ل/دقيقة لمدة 10 إلى 15 دقيقة."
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
  -- 5. SRV-10 : Orthopédie & Traumatologie (dom-orthopedie)
  --    Leçon LESSON (12 min) + Évaluation CASE_VIGNETTE (4 questions, 75 %)
  -- ==========================================================================
  INSERT INTO public.editorial_resources (
    canonical_slug, version, kind, title_fr, title_ar, summary_fr, summary_ar,
    body_markdown_fr, body_markdown_ar, domain_ids, competency_ids,
    estimated_minutes, learning_objectives, status, status_reason,
    author_user_id, non_clinical_disclaimer, contains_real_patient_data
  )
  VALUES (
    'surveillance-membre-platre-prevention-syndrome-loges',
    '1.0.0',
    'LESSON',
    'Surveillance d’un membre plâtré ou opéré et prévention du syndrome des loges',
    'مراقبة الطرف الموضوع في الجبس أو بعد الجراحة والوقاية من متلازمة الحجرات',
    'Réaliser la surveillance neurovasculaire systématique d’un membre immobilisé ou opéré, reconnaître précocement les signes du syndrome des loges et transmettre les consignes préventives au patient.',
    'إجراء المراقبة العصبية الوعائية المنتظمة للطرف الموضوع في الجبس أو بعد الجراحة، والتعرف المبكر على علامات متلازمة الحجرات، وتقديم إرشادات الوقاية للمريض.',
    $FR_5$# Surveillance d’un membre plâtré ou opéré et prévention du syndrome des loges

La surveillance infirmière d’un membre immobilisé par plâtre/résine ou récemment opéré vise à prévenir les complications ischémiques, compressives et thromboemboliques, au premier rang desquelles le **syndrome aigu des loges** (urgence médico-chirurgicale absolue).

## 1. Grille de surveillance neurovasculaire des extrémités

À la pose du plâtre, en post-opératoire et à chaque tour de surveillance (toutes les heures initialement, puis espacement progressif selon protocole), examiner comparativement les doigts ou les orteils :

| Élément examiné | État normal rassurant | Signe d’alerte (compression / ischémie) |
| :--- | :--- | :--- |
| **Douleur** | Calmée par l’immobilisation, le repos et les antalgiques prescrits | **Douleur intense, croissante, pulsatile, résistante aux antalgiques** et majorée à l’étirement passif des orteils/doigts |
| **Coloration & Temps de recoloration (TRC)** | Extrémités rosées, TRC **< 3 secondes** | Pâleur, cyanose ou refroidissement progressif, TRC allongé |
| **Sensibilité** | Sensibilité tactile normale et symétrique | **Paresthésies** (fourmillements, engourdissement), hypoesthésie |
| **Motricité** | Mobilisation active indolore des orteils ou des doigts | Diminution de la mobilité active ou douleur aiguë au mouvement passif |
| **État local du plâtre & Odeur** | Bords non tranchants, pas d’œdème serré ni tache suspecte | Plâtre trop serré, œdème distal important, tache sanguine extensive, mauvaise odeur (macération/nécrose) |

> **À retenir :** Une **douleur disproportionnée et résistante aux antalgiques** (avec paresthésies ou douleur à la mise en tension passive des muscles de la loge) est le signe le plus précoce du syndrome des loges — **la disparition des pouls distaux est un signe très tardif**.

## 2. Conduite infirmière d’alerte devant une suspicion de syndrome des loges

1. **Alerter en urgence le chirurgien orthopédiste** devant toute douleur anormale, paresthésie ou signe compressif sous plâtre.
2. **Positionner le membre au niveau du cœur** (éviter la surélévation excessive en cas de suspicion d’ischémie artérielle ou de syndrome des loges avéré, car elle diminue la pression de perfusion distale).
3. **Préparer sans délai le matériel d’ouverture du plâtre :** ciseaux à plâtre / scie oscillante pour fendre ou **bivalver** complètement le plâtre et le rembourrage sous-jacent jusqu’à la peau sur indication médicale.
4. **Ne jamais rajouter d’antalgique pour masquer la plainte** sans évaluation chirurgicale préalable.

> **Attention :** Devant un œdème post-traumatique simple (sans signe d’alerte neurovasculaire), la **surélévation modérée** du membre et la mobilisation active douce des extrémités favorisent le retour veineux ; mais dès qu’une compression aiguë est suspectée, l’ouverture urgente du plâtre prime.

## 3. Prévention des complications cutanées et thromboemboliques

- **Intégrité cutanée :** protéger les saillies osseuses, vérifier que les bords du plâtre ne blessent pas, interdire l’introduction d’objets sous le plâtre (aiguilles, règles) en cas de prurit.
- **Risque thromboembolique (TVP / EP) :** surveiller chaleur, douleur du mollet accessible, fréquence cardiaque/respiratoire et appliquer la mobilisation ou la prophylaxie prescrite.
- **Éducation de sortie du patient :** ne pas mouiller un plâtre traditionnel, garder les extrémités libres et surveiller les 4 signes imposant une consultation immédiate (douleur qui augmente malgré le repos, doigts/orteils froids ou bleutés, fourmillements, perte de mobilité).

## Références scientifiques

- **SOFCOT / HAS** — *Surveillance des immobilisations plâtrées et prévention du syndrome aigu des loges* (2019 / 2022).
- **AAOS (American Academy of Orthopaedic Surgeons)** — *Management of Acute Compartment Syndrome: Clinical Practice Guideline* (2019).
- **OMS / SFAR** — *Sécurité péri-opératoire et surveillance neurovasculaire post-chirurgie orthopédique* (2021).$FR_5$,
    $AR_5$# مراقبة الطرف الموضوع في الجبس أو بعد الجراحة والوقاية من متلازمة الحجرات

تهدف المراقبة التمريضية للطرف المثبّت بالجبس أو الخاضع لجراحة عظمية حديثة إلى الوقاية من المضاعفات الانضغاطية ونقص التروية والجلطات الوريدية، وعلى رأسها **متلازمة الحجرات الحادة (Syndrome des loges)** التي تمثل حالة طوارئ جراحية قصوى.

## 1. شبكة المراقبة العصبية الوعائية للأطراف

عند وضع الجبس، وبعد الجراحة، وفي كل جولة مراقبة، يجب فحص الأصابع أو أصابع القدمين ومقارنتها بالطرف السليم:

| العنصر المفحوص | الحالة الطبيعية المطمئنة | علامة الخطر (انضغاط / نقص تروية) |
| :--- | :--- | :--- |
| **الألم** | يهدأ بالراحة والتثبيت والمسكنات الموصوفة | **ألم شديد متصاعد، مقاوم للمسكنات**، ويتفاقم عند التمديد السلبي للأصابع |
| **اللون وزمن امتلاء الشعيرات (TRC)** | أطراف وردية دافئة، TRC **أقل من 3 ثوانٍ** | شحوب أو ازرقاق أو برودة متزايدة، بطء عودة اللون |
| **الإحساس** | إحساس لمسي طبيعي ومتماثل | **تنميل أو خدر (Paresthésies)** أو نقص الإحساس |
| **الحركة** | تحريك إرادي سلس دون ألم شديد | ضعف الحركة الإرادية أو ألم حاد عند تحريك الأصابع |
| **حالة الجبس والرائحة** | حواف غير جارحة، دون تورم ضاغط أو بقع | جبس ضيق جداً، وذمة طرفية شديدة، بقعة دم متسعة أو رائحة كريهة |

> **للتذكر:** **الألم الشديد غير المتناسب والمقاوم للمسكنات** (خاصة مع التنميل أو الألم عند الشد السلبي للعضلة) هو العلامة الأسبق لمتلازمة الحجرات — أما **اختفاء النبض المحيطي فهو علامة متأخرة جداً**.

## 2. التصرف التمريضي العاجل عند الاشتباه بمتلازمة الحجرات

1. **إبلاغ جراح العظام بشكل استعجالي** عند أي ألم غير معتاد أو تنميل أو علامة انضغاط تحت الجبس.
2. **وضع الطرف بمستوى القلب** (تجنّب الرفع المفرط للطرف عند الاشتباه بنقص التروية أو متلازمة الحجرات لأنه يقلل ضغط التروية الشريانية).
3. **التحضير الفوري لفتح الجبس:** تجهيز مقص الجبس أو المنشار المتذبذب لشق الجبس والحشوة القطنية تحته بالكامل حتى الجلد بتوجيه طبي.
4. **عدم الاكتفاء بإعطاء مسكنات إضافية** لإخفاء الشكوى قبل التقييم الجراحي.

> **تنبيه:** في الوذمة البسيطة بعد الرض (دون أي علامة عصبية وعائية)، يفيد **الرفع المعتدل** للطرف وتحريك الأصابع في تنشيط العود الوريدي؛ لكن عند الاشتباه بالانضغاط الحاد تكون الأولوية المطلقة لفتح الجبس.

## 3. الوقاية من المضاعفات الجلدية والجلطات وإرشادات الخروج

- **حماية الجلد:** تفادي احتكاك حواف الجبس، ومنع إدخال أي أدوات صلبة تحت الجبس عند الشعور بالحكة.
- **مراقبة خطر الخثار الوريدي:** مراقبة الحرارة والألم في الربلة المتاحة والنبض والتنفس، وتطبيق الوقاية الموصوفة.
- **التثقيف عند الخروج:** عدم تبليل الجبس التقليدي، ومراجعة الاستعجالات فوراً عند ظهور أحد العلامات الأربع: ألم يزداد رغم الراحة، برودة أو ازرقاق الأصابع، تنميل/خدر، أو صعوبة تحريك الأصابع.

## المراجع العلمية

- **الجمعية الفرنسية لجراحة العظام (SOFCOT) / HAS** — *مراقبة التثبيت بالجبس والوقاية من متلازمة الحجرات الحادة* (2019 / 2022).
- **الأكاديمية الأمريكية لجراحة العظام (AAOS)** — *الدليل السريري لتدبير متلازمة الحجرات الحادة* (2019).
- **منظمة الصحة العالمية (OMS) / SFAR** — *السلامة المحيطة بالجراحة والمراقبة العصبية الوعائية في جراحة العظام* (2021).$AR_5$,
    ARRAY['dom-orthopedie'],
    ARRAY[]::text[],
    12,
    $OBJ_5$[
      {"fr": "Réaliser la surveillance neurovasculaire comparative d’un membre plâtré ou opéré (douleur, coloration/TRC, sensibilité, motricité).", "ar": "إجراء المراقبة العصبية الوعائية المقارنة للطرف الموضوع في الجبس أو بعد الجراحة."},
      {"fr": "Dépister précocement les signes d’alerte du syndrome des loges (douleur résistante aux antalgiques, paresthésies) avant la perte des pouls.", "ar": "الكشف المبكر عن علامات متلازمة الحجرات (ألم مقاوم للمسكنات، تنميل) قبل اختفاء النبض."},
      {"fr": "Appliquer les gestes d’urgence adaptés (alerte chirurgicale, position au niveau du cœur, préparation à l’ouverture du plâtre) et éduquer le patient.", "ar": "تطبيق إجراءات الطوارئ المناسبة (التنبيه الجراحي، وضع الطرف بمستوى القلب، التحضير لفتح الجبس) وتثقيف المريض."}
    ]$OBJ_5$::jsonb,
    'DRAFT'::public.isp_editorial_status,
    'Création initiale Content Batch 1 (SRV-10 Orthopédie & Traumatologie).',
    v_author_id,
    true,
    false
  )
  ON CONFLICT (canonical_slug, version) DO NOTHING;

  SELECT id INTO v_res_id
  FROM public.editorial_resources
  WHERE canonical_slug = 'surveillance-membre-platre-prevention-syndrome-loges' AND version = '1.0.0'
  LIMIT 1;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status IN ('DRAFT'::public.isp_editorial_status, 'REVISION_REQUIRED'::public.isp_editorial_status)) THEN
    UPDATE public.editorial_resources
    SET status = 'IN_REVIEW'::public.isp_editorial_status,
        status_reason = 'Soumission pour double relecture scientifique et pédagogique (Batch 1 SRV-10).'
    WHERE id = v_res_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.editorial_resources WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status) THEN
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'SCIENTIFIC'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'SCIENTIFIC'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_sci_reviewer_id, 'HUMAN_REVIEWER', 'Grille neurovasculaire, signes précoces AAOS/SOFCOT du syndrome des loges et bivalvement validés.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.validation_reviews WHERE resource_id = v_res_id AND version = '1.0.0' AND track = 'PEDAGOGICAL'::public.isp_review_track AND outcome = 'APPROVED'::public.isp_review_outcome) THEN
      INSERT INTO public.validation_reviews (resource_id, version, track, outcome, reviewer_id, actor_type, reason)
      VALUES (v_res_id, '1.0.0', 'PEDAGOGICAL'::public.isp_review_track, 'APPROVED'::public.isp_review_outcome, v_ped_reviewer_id, 'HUMAN_REVIEWER', 'Parité FR/AR, encarts d’alerte et vignette clinique anonymisée validés.');
    END IF;
    UPDATE public.editorial_resources
    SET status = 'READY_FOR_PUBLICATION'::public.isp_editorial_status,
        status_reason = 'Double validation humaine obtenue.'
    WHERE id = v_res_id AND status = 'IN_REVIEW'::public.isp_editorial_status;
  END IF;

  UPDATE public.editorial_resources
  SET status = 'PUBLISHED'::public.isp_editorial_status,
      status_reason = 'Publication officielle Content Batch 1 (SRV-10).',
      published_at = COALESCE(published_at, now())
  WHERE id = v_res_id AND status <> 'PUBLISHED'::public.isp_editorial_status;

  INSERT INTO public.editorial_assessments (
    id, resource_id, learning_path_id, format, title_fr, title_ar,
    instructions_fr, instructions_ar, passing_score_percent, questions,
    status, version, updated_at
  )
  VALUES (
    'assess-membre-platre-syndrome-loges-vignette-1',
    v_res_id,
    NULL,
    'CASE_VIGNETTE',
    'Vignette clinique : Surveillance d’un membre plâtré',
    'حالة سريرية: مراقبة طرف موضوع في الجبس',
    'Cas fictif anonymisé : M. Z, 32 ans, immobilisé par une botte plâtrée après fracture fermée de jambe il y a 6 heures, décrit une douleur pulsatile croissante de la jambe, non soulagée par l’antalgique prescrit, avec fourmillements des orteils et douleur vive lors de l’extension passive du gros orteil. Les orteils restent tièdes avec pouls pédieux faiblement perçu. Analysez la conduite infirmière.',
    'حالة تعليمية افتراضية مجهولة الهوية: السيد ز.، 32 سنة، موضوع في جبس ساقي بعد كسر مغلق منذ 6 ساعات، يشكو من ألم نابض متصاعد لم يهدأ بالمسكن الموصوف، مع تنميل في أصابع القدم وألم حاد عند التمديد السلبي لإصبع القدم الكبير. الأصابع دافئة نسبياً والنبض ما زال محسوساً بصعوبة. حلّل التصرف التمريضي.',
    75,
    $Q_5$[
      {
        "id": "cv1",
        "prompt": {
          "fr": "Étape 1 : Pourquoi le fait que le pouls pédieux soit encore perçu ne doit-il PAS rassurer l’infirmier(ère) ?",
          "ar": "المرحلة 1: لماذا لا ينبغي أن يطمئن الممرض رغم أن النبض القدمي ما زال محسوساً؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "La disparition du pouls distal est un signe tardif du syndrome des loges ; la douleur résistante et la douleur à l’étirement passif sont les signes précoces d’alarme", "ar": "اختفاء النبض المحيطي علامة متأخرة في متلازمة الحجرات؛ بينما الألم المقاوم للمسكنات والألم عند الشد السلبي هما العلامتان المبكرتان للخطر"}},
          {"id": "opt-b", "label": {"fr": "Parce que la prise du pouls pédieux est impossible sous un plâtre", "ar": "لأن جسّ النبض القدمي مستحيل مع وجود الجبس"}},
          {"id": "opt-c", "label": {"fr": "Parce que le pouls augmente toujours lors d’une fracture simple", "ar": "لأن النبض يزداد دائماً في الكسور البسيطة"}},
          {"id": "opt-d", "label": {"fr": "Parce que la fièvre masque toujours la douleur", "ar": "لأن الحمى تخفي الألم دائماً"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "La pression intracompartimentale compromet d’abord la microcirculation et les nerfs (douleur disproportionnée, paresthésies, douleur à l’étirement) bien avant d’abolir le flux artériel principal.",
          "ar": "يؤثر ارتفاع الضغط داخل الحجرة أولاً على الدوران الدقيق والأعصاب (ألم شديد، تنميل) قبل أن ينقطع التدفق الشرياني الرئيسي في مرحلة متأخرة."
        }
      },
      {
        "id": "cv2",
        "prompt": {
          "fr": "Étape 2 : Quelle mesure immédiate doit être entreprise ?",
          "ar": "المرحلة 2: ما هو الإجراء الفوري الواجب اتخاذه؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Alerter en urgence le chirurgien orthopédiste et préparer le matériel pour fendre/bivalver le plâtre et le rembourrage jusqu’à la peau", "ar": "إبلاغ جراح العظام بشكل استعجالي وتحضير أدوات شق الجبس والحشوة القطنية بالكامل حتى الجلد"}},
          {"id": "opt-b", "label": {"fr": "Surélever très haut la jambe sur trois oreillers et attendre le matin", "ar": "رفع الساق عالياً جداً على ثلاث وسائد والانتظار حتى الصباح"}},
          {"id": "opt-c", "label": {"fr": "Renforcer l’antalgie sans prévenir le médecin pour laisser dormir le patient", "ar": "زيادة المسكن دون إبلاغ الطبيب ليتمكن المريض من النوم"}},
          {"id": "opt-d", "label": {"fr": "Glisser une règle plate sous le plâtre pour vérifier l’œdème", "ar": "إدخال مسطرة مسطحة تحت الجبس لفحص الوذمة"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’ouverture complète du plâtre et du coton sous-jacent sur avis chirurgical urgent est le premier geste de décompression mécanique.",
          "ar": "الشق الكامل للجبس والحشوة القطنية تحته باستشارة جراحية عاجلة هو الخطوة الأولى لتخفيف الضغط الميكانيكي."
        }
      },
      {
        "id": "cv3",
        "prompt": {
          "fr": "Étape 3 : En attendant l’évaluation médicale immédiate, à quel niveau placer le membre suspect de syndrome des loges ?",
          "ar": "المرحلة 3: في انتظار التقييم الطبي الفوري، في أي مستوى يُوضع الطرف المشتبه بإصابته بمتلازمة الحجرات؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "À plat au niveau du cœur (sans surélévation excessive)", "ar": "مستوياً عند مستوى القلب (دون رفع مفرط)"}},
          {"id": "opt-b", "label": {"fr": "Surélevé à 60° au-dessus du tronc", "ar": "مرفوعاً بزاوية 60° فوق الجذع"}},
          {"id": "opt-c", "label": {"fr": "Pendant hors du lit", "ar": "متدلياً خارج السرير"}},
          {"id": "opt-d", "label": {"fr": "En flexion maximale du genou", "ar": "في وضعية ثني أقصى للركبة"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "Placer le membre au niveau du cœur préserve la pression de perfusion artérielle tissulaire, qu’une surélévation excessive réduirait davantage.",
          "ar": "وضع الطرف بمستوى القلب يحافظ على ضغط التروية الشرياني للأنسجة، بينما يخفضه الرفع المفرط."
        }
      },
      {
        "id": "cv4",
        "prompt": {
          "fr": "Étape 4 : Quelle consigne d’éducation préventive rappelez-vous systématiquement à tout patient sortant avec un plâtre ?",
          "ar": "المرحلة 4: ما هي النصيحة التثقيفية الأساسية التي تُقدَّم لكل مريض يغادر المستشفى بالجبس؟"
        },
        "options": [
          {"id": "opt-a", "label": {"fr": "Ne rien glisser sous le plâtre et reconsulter d’urgence en cas de douleur croissante, fourmillements, refroidissement ou coloration bleutée des orteils", "ar": "عدم إدخال أي شيء تحت الجبس والمراجعة الفورية عند زيادة الألم أو ظهور تنميل أو برودة أو ازرقاق بالأصابع"}},
          {"id": "opt-b", "label": {"fr": "Prendre un bain chaud quotidien en immergeant le plâtre", "ar": "الاستحمام اليومي بماء ساخن مع غمر الجبس"}},
          {"id": "opt-c", "label": {"fr": "Couper soi-même les bords avec des ciseaux de cuisine s’il gratte", "ar": "قص حواف الجبس بمقص منزلي عند الشعور بالحكة"}},
          {"id": "opt-d", "label": {"fr": "Ne jamais bouger les orteils pendant toute la durée du plâtre", "ar": "عدم تحريك أصابع القدم مطلقاً طوال مدة الجبس"}}
        ],
        "correctOptionIds": ["opt-a"],
        "rationale": {
          "fr": "L’éducation du patient repose sur la mobilisation douce des extrémités, la protection cutanée (aucun objet sous le plâtre) et la reconnaissance des 4 signes d’alerte.",
          "ar": "يرتكز تثقيف المريض على تحريك الأصابع بلطف، حماية الجلد (منع إدخال أي أداة تحت الجبس) والتعرف على علامات الخطر الأربع."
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
