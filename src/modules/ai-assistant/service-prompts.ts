export interface ServicePromptSuggestion {
  id: string;
  shortLabel: string;
  prompt: string;
}

interface BilingualPromptEntry {
  id: string;
  shortLabel: { fr: string; ar: string };
  prompt: { fr: string; ar: string };
}

const DEFAULT_PROMPT_ENTRIES: readonly BilingualPromptEntry[] = [
  {
    id: 'default-rag-fha',
    shortLabel: {
      fr: 'Étapes friction hydro-alcoolique',
      ar: 'مراحل الفرك الكحولي',
    },
    prompt: {
      fr: 'Quelles sont les étapes clés de la friction hydro-alcoolique selon les fiches publiées ?',
      ar: 'ما هي المراحل الأساسية للفرك الكحولي لليدين وفق البطاقات المنشورة؟',
    },
  },
  {
    id: 'default-general-sbar',
    shortLabel: {
      fr: 'Principe de l’outil SBAR',
      ar: 'مبدأ أداة SBAR',
    },
    prompt: {
      fr: 'Comment structurer une transmission infirmière avec l’outil SBAR en formation continue ?',
      ar: 'كيف تُنظم المراسلة التمريضية باستخدام أداة SBAR في التكوين المستمر؟',
    },
  },
  {
    id: 'default-guardrail-d02',
    shortLabel: {
      fr: 'Périmètre non clinique (D-02)',
      ar: 'النطاق غير السريري (D-02)',
    },
    prompt: {
      fr: 'Peux-tu poser un diagnostic ou prescrire un traitement pour un patient ?',
      ar: 'هل يمكنك وضع تشخيص أو وصف علاج لمريض؟',
    },
  },
];

const SERVICE_PROMPT_CATALOG: Record<string, readonly BilingualPromptEntry[]> = {
  'dom-urgences': [
    {
      id: 'urg-detresse-resp',
      shortLabel: {
        fr: 'Signes de détresse respiratoire',
        ar: 'علامات الضيق التنفسي الحاد',
      },
      prompt: {
        fr: 'Quels sont les signes d’alerte d’une détresse respiratoire aiguë aux urgences selon les fiches publiées ?',
        ar: 'ما هي علامات الإنذار للضيق التنفسي الحاد في الاستعجالات وفق البطاقات المنشورة؟',
      },
    },
    {
      id: 'urg-surveillance-spo2',
      shortLabel: {
        fr: 'Surveillance SpO2 et paramètres',
        ar: 'مراقبة تشبع الأكسجين SpO2',
      },
      prompt: {
        fr: 'Quels paramètres vitaux et seuils de SpO2 surveiller en priorité face à une détresse respiratoire aiguë ?',
        ar: 'ما هي العلامات الحيوية وعتبات SpO2 التي تجب مراقبتها بأولوية عند الضيق التنفسي الحاد؟',
      },
    },
    {
      id: 'urg-installation-securite',
      shortLabel: {
        fr: 'Installation et alerte précoce',
        ar: 'الوضعية والتبليغ المبكر',
      },
      prompt: {
        fr: 'Comment installer une personne en détresse respiratoire aiguë et structurer l’alerte auprès du médecin ?',
        ar: 'كيف تُوضع الحالة المصابة بضيق تنفسي حاد وكيف يُنظَّم التبليغ السريع للطبيب؟',
      },
    },
  ],
  'dom-reanimation': [
    {
      id: 'rea-ventilation-surveillance',
      shortLabel: {
        fr: 'Surveillance ventilation mécanique',
        ar: 'مراقبة التنفس الاصطناعي',
      },
      prompt: {
        fr: 'Quels éléments clés vérifier lors de la surveillance infirmière sous ventilation mécanique en réanimation ?',
        ar: 'ما هي العناصر الأساسية لمراقبة التمريض أثناء التنفس الاصطناعي في العناية المركزة؟',
      },
    },
    {
      id: 'rea-pavm-prevention',
      shortLabel: {
        fr: 'Prévention des PAVM',
        ar: 'الوقاية من الالتهاب الرئوي PAVM',
      },
      prompt: {
        fr: 'Quelles mesures de soins infirmiers permettent de prévenir les pneumopathies acquises sous ventilation mécanique (PAVM) ?',
        ar: 'ما هي التدابير التمريضية للوقاية من الالتهاب الرئوي المرتبط بالتنفس الاصطناعي (PAVM)؟',
      },
    },
    {
      id: 'rea-alarmes-ballonnet',
      shortLabel: {
        fr: 'Pression du ballonnet et alarmes',
        ar: 'ضغط البالون الرغامي والإنذارات',
      },
      prompt: {
        fr: 'Pourquoi surveiller la pression du ballonnet trachéal et les alarmes de pression sur le ventilateur ?',
        ar: 'لماذا تجب مراقبة ضغط البالون الرغامي وإنذارات الضغط في جهاز التنفس الاصطناعي؟',
      },
    },
  ],
  'dom-bloc-operatoire': [
    {
      id: 'bloc-checklist-3temps',
      shortLabel: {
        fr: '3 temps check-list OMS',
        ar: 'المراحل الثلاث لقائمة التحقق',
      },
      prompt: {
        fr: 'Quels sont les trois temps de la check-list OMS « Sécurité du patient au bloc opératoire » ?',
        ar: 'ما هي المراحل الثلاث لقائمة التحقق الخاصة بسلامة الجراحة لمنظمة الصحة العالمية؟',
      },
    },
    {
      id: 'bloc-asepsie-chirurgicale',
      shortLabel: {
        fr: 'Règles d’asepsie chirurgicale',
        ar: 'قواعد التعقيم الجراحي',
      },
      prompt: {
        fr: 'Quels principes essentiels garantissent le maintien de l’asepsie au bloc opératoire ?',
        ar: 'ما هي المبادئ الأساسية لضمان الحفاظ على التعقيم داخل قاعة العمليات؟',
      },
    },
    {
      id: 'bloc-comptage-compresses',
      shortLabel: {
        fr: 'Vérifications avant fermeture',
        ar: 'التحقق قبل الإغلاق الجراحي',
      },
      prompt: {
        fr: 'Quelles vérifications documentaires sont réalisées avant la sortie du bloc opératoire et le comptage des textiles ?',
        ar: 'ما هي عمليات التحقق الوثائقية التي تُجرى قبل مغادرة قاعة العمليات وعدّ الضمادات والأدوات؟',
      },
    },
  ],
  'dom-medecine-interne': [
    {
      id: 'med-hypoglycemie-reperes',
      shortLabel: {
        fr: 'Signes d’hypoglycémie (ETP)',
        ar: 'علامات هبوط السكر (ETP)',
      },
      prompt: {
        fr: 'Quels signes d’hypoglycémie enseigner en éducation thérapeutique du diabète selon la fiche publiée ?',
        ar: 'ما هي علامات هبوط سكر الدم الواجب تعليمها في التربية العلاجية لمرضى السكري وفق البطاقة المنشورة؟',
      },
    },
    {
      id: 'med-autosurveillance-etp',
      shortLabel: {
        fr: 'Bonnes pratiques glycémie capillaire',
        ar: 'شروط قياس السكر الشعيري',
      },
      prompt: {
        fr: 'Quelles bonnes pratiques infirmières assurent la fiabilité de l’autosurveillance glycémique capillaire ?',
        ar: 'ما هي الممارسات التمريضية الصحيحة لضمان دقة قياس سكر الدم الشعيري؟',
      },
    },
    {
      id: 'med-sites-lipodystrophie',
      shortLabel: {
        fr: 'Prévention des lipodystrophies',
        ar: 'الوقاية من الحثل الشحمي',
      },
      prompt: {
        fr: 'Comment prévenir les lipodystrophies lors de l’éducation aux injections sous-cutanées d’insuline ?',
        ar: 'كيف تتم الوقاية من الحثل الشحمي عند التثقيف حول الحقن تحت الجلد للأنسولين؟',
      },
    },
  ],
  'dom-chirurgie': [
    {
      id: 'chir-surveillance-immediate',
      shortLabel: {
        fr: 'Surveillance post-op immédiate',
        ar: 'المراقبة الفورية بعد الجراحة',
      },
      prompt: {
        fr: 'Quels paramètres surveiller dès le retour de bloc en surveillance post-opératoire immédiate ?',
        ar: 'ما هي المؤشرات التي تجب مراقبتها فور العودة من قاعة العمليات في المتابعة ما بعد الجراحية؟',
      },
    },
    {
      id: 'chir-complications-alertes',
      shortLabel: {
        fr: 'Signes d’alerte hémorragiques',
        ar: 'علامات خطر النزيف بعد الجراحة',
      },
      prompt: {
        fr: 'Quels signes d’alerte évoquent une complication hémorragique ou infectieuse en post-opératoire ?',
        ar: 'ما هي علامات الإنذار التي تشير إلى مضاعفة نزيفية أو عدوائية بعد العملية الجراحية؟',
      },
    },
    {
      id: 'chir-plaie-pansement',
      shortLabel: {
        fr: 'Surveillance plaie et drains',
        ar: 'مراقبة الجرح والأنابيب',
      },
      prompt: {
        fr: 'Comment surveiller le pansement chirurgical, la perméabilité des drains et le score d’Aldrete ?',
        ar: 'كيف تُراقَب الضمادة الجراحية وسلاسة أنابيب التصريف ومؤشر الإفاقة (Aldrete)؟',
      },
    },
  ],
  'dom-pediatrie': [
    {
      id: 'ped-deshydratation-gravite',
      shortLabel: {
        fr: 'Signes de déshydratation aiguë',
        ar: 'علامات الجفاف الحاد للرضع',
      },
      prompt: {
        fr: 'Quels signes cliniques d’observation permettent d’évaluer la déshydratation aiguë chez le nourrisson ?',
        ar: 'ما هي علامات الملاحظة التمريضية لتقييم الجفاف الحاد لدى الرضيع؟',
      },
    },
    {
      id: 'ped-sro-education',
      shortLabel: {
        fr: 'Préparation et prise des SRO',
        ar: 'تحضير محاليل الإماهة الفموية',
      },
      prompt: {
        fr: 'Quels repères expliquer aux parents pour préparer et administrer les solutés de réhydratation orale (SRO) ?',
        ar: 'ما هي الإرشادات الواجب شرحها للأهل لتحضير وإعطاء محلول الإماهة الفموية (SRO)؟',
      },
    },
    {
      id: 'ped-surveillance-diurese',
      shortLabel: {
        fr: 'Pesée et diurèse du nourrisson',
        ar: 'الوزن ومراقبة إدرار البول',
      },
      prompt: {
        fr: 'Pourquoi la pesée régulière et le suivi des couches sont-ils essentiels face à une déshydratation du nourrisson ?',
        ar: 'لماذا يُعد وزن الرضيع بانتظام ومتابعة الحفاضات أساسيين في حالات الجفاف؟',
      },
    },
  ],
  'dom-gyneco-obstetrique': [
    {
      id: 'gyn-surveillance-hpp',
      shortLabel: {
        fr: 'Dépistage précoce de l’HPP',
        ar: 'الكشف المبكر عن نزيف ما بعد الولادة',
      },
      prompt: {
        fr: 'Quels signes d’alerte surveiller durant les deux premières heures du post-partum pour dépister une HPP ?',
        ar: 'ما هي علامات الإنذار الواجب مراقبتها خلال الساعتين الأوليين بعد الولادة للكشف المبكر عن النزيف (HPP)؟',
      },
    },
    {
      id: 'gyn-globe-uterin',
      shortLabel: {
        fr: 'Globe utérin de sécurité',
        ar: 'مراقبة انقباض الرحم',
      },
      prompt: {
        fr: 'Comment vérifier le globe utérin de sécurité et les pertes sanguines en surveillance infirmière post-partum ?',
        ar: 'كيف يتم التحقق من الكرة الرحمية الوقائية ومراقبة فقدان الدم في الرعاية التمريضية بعد الولادة؟',
      },
    },
    {
      id: 'gyn-constantes-rythme',
      shortLabel: {
        fr: 'Rythme de surveillance post-partum',
        ar: 'وتيرة المراقبة بعد الولادة',
      },
      prompt: {
        fr: 'Quelle est la fréquence de surveillance des constantes vitales recommandée dans le post-partum immédiat ?',
        ar: 'ما هي وتيرة مراقبة العلامات الحيوية الموصى بها في الفترة الفورية بعد الولادة؟',
      },
    },
  ],
  'dom-cardiologie': [
    {
      id: 'card-electrodes-ecg',
      shortLabel: {
        fr: 'Placement électrodes ECG 12',
        ar: 'تثبيت أقطاب تخطيط القلب 12',
      },
      prompt: {
        fr: 'Quel est le positionnement exact des électrodes précordiales et périphériques pour un ECG 12 dérivations ?',
        ar: 'ما هو التموضع الدقيق للأقطاب الصدرية والطرفية لإنجاز تخطيط قلب كهربائي من 12 مسرى؟',
      },
    },
    {
      id: 'card-surveillance-coronarien',
      shortLabel: {
        fr: 'Surveillance syndrome coronarien',
        ar: 'مراقبة المتلازمة الإكليلية',
      },
      prompt: {
        fr: 'Quels paramètres infirmiers surveiller en priorité lors d’une suspicion de syndrome coronarien ?',
        ar: 'ما هي المؤشرات التمريضية الواجب مراقبتها بأولوية عند الاشتباه في متلازمة إكليلية؟',
      },
    },
    {
      id: 'card-qualite-trace-ecg',
      shortLabel: {
        fr: 'Qualité du tracé ECG',
        ar: 'جودة تسجيل تخطيط القلب',
      },
      prompt: {
        fr: 'Quelles précautions garantissent un tracé ECG sans artefacts et correctement identifié ?',
        ar: 'ما هي الاحتياطات التي تضمن الحصول على تخطيط قلب واضح دون تشويش وببيانات صحيحة؟',
      },
    },
  ],
  'dom-pneumologie': [
    {
      id: 'pneu-oxygenotherapie-securite',
      shortLabel: {
        fr: 'Oxygénothérapie sécurisée',
        ar: 'العلاج الآمن بالأكسجين',
      },
      prompt: {
        fr: 'Quelles règles de sécurité infirmière encadrent l’oxygénothérapie et la surveillance de la SpO2 en pneumologie ?',
        ar: 'ما هي قواعد السلامة التمريضية التي تضبط العلاج بالأكسجين ومراقبة تشبع الأكسجين في أمراض الصدر؟',
      },
    },
    {
      id: 'pneu-nebulisation-bonnes-pratiques',
      shortLabel: {
        fr: 'Bonnes pratiques de nébulisation',
        ar: 'قواعد التبخير العلاجي',
      },
      prompt: {
        fr: 'Quelles étapes respecter pour préparer et surveiller une séance de nébulisation selon la fiche publiée ?',
        ar: 'ما هي المراحل الواجب احترامها لتحضير ومراقبة جلسة التبخير العلاجي وفق البطاقة المنشورة؟',
      },
    },
    {
      id: 'pneu-education-inhalateurs',
      shortLabel: {
        fr: 'Éducation dispositifs d’inhalation',
        ar: 'التثقيف حول أجهزة الاستنشاق',
      },
      prompt: {
        fr: 'Quels points clés vérifier lors de l’éducation à la technique de prise des dispositifs d’inhalation ?',
        ar: 'ما هي النقاط الأساسية الواجب التحقق منها عند التثقيف حول تقنية استعمال أجهزة الاستنشاق؟',
      },
    },
  ],
  'dom-orthopedie': [
    {
      id: 'ortho-syndrome-loges',
      shortLabel: {
        fr: 'Signes précoces syndrome des loges',
        ar: 'علامات متلازمة الحجرات المبكرة',
      },
      prompt: {
        fr: 'Quels signes neurovasculaires font suspecter un syndrome des loges sous plâtre selon le référentiel publié ?',
        ar: 'ما هي العلامات العصبية الوعائية التي تنذر بمتلازمة الحجرات تحت الجبس وفق المرجع المنشور؟',
      },
    },
    {
      id: 'ortho-surveillance-platre',
      shortLabel: {
        fr: 'Surveillance d’un membre plâtré',
        ar: 'مراقبة الطرف الموضوع في الجبس',
      },
      prompt: {
        fr: 'Quels éléments contrôler régulièrement lors de la surveillance d’un membre immobilisé par plâtre ?',
        ar: 'ما هي العناصر الواجب فحصها بانتظام عند مراقبة طرف مثبّت بالجبس؟',
      },
    },
    {
      id: 'ortho-education-retour',
      shortLabel: {
        fr: 'Conseils préventifs sous plâtre',
        ar: 'إرشادات الوقاية مع الجبس',
      },
      prompt: {
        fr: 'Quels conseils d’alerte et de prévention des complications thromboemboliques transmettre à la sortie ?',
        ar: 'ما هي إرشادات الإنذار والوقاية من المضاعفات الخثارية الواجب تقديمها حول الجبس؟',
      },
    },
  ],
  'dom-maladies-infectieuses': [
    {
      id: 'inf-precautions-air-goutt-contact',
      shortLabel: {
        fr: 'Précautions Air / Gouttelettes / Contact',
        ar: 'احتياطات الهواء والقطيرات والتلامس',
      },
      prompt: {
        fr: 'Comment différencier les équipements de protection individuelle pour les précautions Air, Gouttelettes et Contact ?',
        ar: 'كيف نميز بين معدات الحماية الشخصية في احتياطات الهواء والقطيرات والتلامس؟',
      },
    },
    {
      id: 'inf-conduite-aes',
      shortLabel: {
        fr: 'Conduite immédiate en cas d’AES',
        ar: 'التصرف الفوري عند حادث التعرض للدم',
      },
      prompt: {
        fr: 'Quelle est la conduite immédiate pas à pas en cas d’accident d’exposition au sang (AES) ?',
        ar: 'ما هي خطوات التصرف الفوري خطوة بخطوة في حالة حادث التعرض للدم أو سوائل الجسم (AES)؟',
      },
    },
    {
      id: 'inf-retrait-epi',
      shortLabel: {
        fr: 'Ordre de retrait sécurisé des EPI',
        ar: 'ترتيب نزع معدات الحماية بأمان',
      },
      prompt: {
        fr: 'Quel ordre de retrait des EPI permet d’éviter la contamination lors de la sortie d’une chambre en isolement ?',
        ar: 'ما هو الترتيب الآمن لنزع معدات الوقاية الشخصية لتفادي التلوث عند الخروج من غرفة العزل؟',
      },
    },
  ],
  'dom-nephrologie-hemodialyse': [
    {
      id: 'neph-preservation-fav',
      shortLabel: {
        fr: 'Préservation du bras de la FAV',
        ar: 'حماية ذراع الناسور الشرياني الوريدي',
      },
      prompt: {
        fr: 'Quelles règles strictes protègent la fistule artério-veineuse (FAV) contre toute thrombose ou lésion ?',
        ar: 'ما هي القواعد الصارمة لحماية الناسور الشرياني الوريدي (FAV) من التجلط أو التلف؟',
      },
    },
    {
      id: 'neph-verification-thrill',
      shortLabel: {
        fr: 'Vérification du thrill et du souffle',
        ar: 'فحص الرعشة واللغط في الناسور',
      },
      prompt: {
        fr: 'Comment vérifier la perméabilité d’une FAV (thrill et souffle) et quels signes d’alerte dépister ?',
        ar: 'كيف يتم التحقق من سلامة الناسور (الرعشة واللغط) وما هي علامات الإنذار الواجب كشفها؟',
      },
    },
    {
      id: 'neph-surveillance-seance',
      shortLabel: {
        fr: 'Surveillance pendant l’hémodialyse',
        ar: 'المراقبة أثناء جلسة تصفية الدم',
      },
      prompt: {
        fr: 'Quels paramètres surveiller pendant une séance d’hémodialyse pour prévenir les incidents intradialytiques ?',
        ar: 'ما هي المؤشرات الواجب مراقبتها خلال جلسة تصفية الدم للوقاية من المضاعفات؟',
      },
    },
  ],
  'dom-oncologie': [
    {
      id: 'onco-chambre-implantable-pac',
      shortLabel: {
        fr: 'Surveillance chambre implantable (PAC)',
        ar: 'مراقبة الحجرة المزروعة (PAC)',
      },
      prompt: {
        fr: 'Quelles précautions d’asepsie et de surveillance s’appliquent à la chambre implantable (PAC) et à l’aiguille de Huber ?',
        ar: 'ما هي احتياطات التعقيم والمراقبة المطبقة على الحجرة المزروعة (PAC) وإبرة هوبر؟',
      },
    },
    {
      id: 'onco-prevention-extravasation',
      shortLabel: {
        fr: 'Prévention des extravasations',
        ar: 'الوقاية من التسرب الوريدي',
      },
      prompt: {
        fr: 'Comment prévenir et repérer précocement une extravasation lors de la perfusion de cytotoxiques ?',
        ar: 'كيف تتم الوقاية والكشف المبكر عن التسرب الوريدي أثناء تسريب الأدوية السامة للخلايا؟',
      },
    },
    {
      id: 'onco-securite-cytotoxiques',
      shortLabel: {
        fr: 'Manipulation sécurisée cytotoxiques',
        ar: 'التعامل الآمن مع السامة للخلايا',
      },
      prompt: {
        fr: 'Quels équipements de protection et règles d’élimination protègent le soignant lors de la manipulation des cytotoxiques ?',
        ar: 'ما هي معدات الوقاية وقواعد التخلص التي تحمي الممرض عند التعامل مع الأدوية السامة للخلايا؟',
      },
    },
  ],
  'dom-psychiatrie': [
    {
      id: 'psy-desescalade-verbale',
      shortLabel: {
        fr: 'Techniques de désescalade verbale',
        ar: 'تقنيات التهدئة اللفظية',
      },
      prompt: {
        fr: 'Quels principes guident la désescalade verbale pour apaiser une tension émotionnelle ou une agitation aiguë ?',
        ar: 'ما هي المبادئ التي توجه التهدئة اللفظية لتخفيف التوتر أو الهياج الحاد؟',
      },
    },
    {
      id: 'psy-communication-therapeutique',
      shortLabel: {
        fr: 'Posture et communication thérapeutique',
        ar: 'الوضعية والتواصل العلاجي',
      },
      prompt: {
        fr: 'Quelle posture physique et quelles attitudes d’écoute favorisent la communication thérapeutique en psychiatrie ?',
        ar: 'ما هي الوضعية الجسدية ومواقف الإصغاء التي تعزز التواصل العلاجي في الطب النفسي؟',
      },
    },
    {
      id: 'psy-prevention-agitation',
      shortLabel: {
        fr: 'Repérage précoce de l’agitation',
        ar: 'الرصد المبكر لعلامات الهياج',
      },
      prompt: {
        fr: 'Quels signes précurseurs permettent d’intervenir précocement avant l’escalade d’une agitation aiguë ?',
        ar: 'ما هي العلامات التحذيرية المبكرة للتدخل قبل تفاقم حالة الهياج الحاد؟',
      },
    },
  ],
  'dom-hygiene-prevention': [
    {
      id: 'hyg-friction-fha',
      shortLabel: {
        fr: '7 temps et 5 indications OMS',
        ar: 'مراحل الفرك ومؤشرات منظمة الصحة',
      },
      prompt: {
        fr: 'Quelles sont les 5 indications OMS et les étapes de la friction hydro-alcoolique contre les infections nosocomiales ?',
        ar: 'ما هي المؤشرات الخمس لمنظمة الصحة العالمية ومراحل الفرك الكحولي للوقاية من العدوى المستشفياتية؟',
      },
    },
    {
      id: 'hyg-constantes-vitales',
      shortLabel: {
        fr: 'Seuils des constantes vitales',
        ar: 'مراقبة العلامات الحيوية',
      },
      prompt: {
        fr: 'Quels repères de surveillance infirmière s’appliquent aux constantes vitales (TA, FC, FR, SpO2, température) ?',
        ar: 'ما هي معالم المراقبة التمريضية للعلامات الحيوية (الضغط، النبض، التنفس، SpO2، الحرارة)؟',
      },
    },
    {
      id: 'hyg-precautions-standard',
      shortLabel: {
        fr: 'Précautions standard et DASRI',
        ar: 'الاحتياطات القياسية والنفايات الطبية',
      },
      prompt: {
        fr: 'Quels sont les piliers des précautions standard et du tri des déchets d’activités de soins (DASRI) ?',
        ar: 'ما هي ركائز الاحتياطات القياسية وفرز نفايات النشاطات العلاجية (DASRI)؟',
      },
    },
  ],
  'dom-soins-primaires': [
    {
      id: 'epsp-chaine-froid-pev',
      shortLabel: {
        fr: 'Chaîne du froid vaccinale (+2/+8 °C)',
        ar: 'سلسلة التبريد للقاحات',
      },
      prompt: {
        fr: 'Quelles règles garantissent le respect de la chaîne du froid (+2 °C à +8 °C) pour les vaccins en EPSP ?',
        ar: 'ما هي القواعد التي تضمن احترام سلسلة التبريد (+2 إلى +8 درجات مئوية) للقاحات في العلاج القاعدي؟',
      },
    },
    {
      id: 'epsp-pastille-pcv',
      shortLabel: {
        fr: 'Lecture de la pastille PCV',
        ar: 'قراءة مؤشر حرارة اللقاح PCV',
      },
      prompt: {
        fr: 'Comment interpréter la pastille de contrôle du vaccin (PCV) avant une séance de vaccination PEV ?',
        ar: 'كيف تُقرأ لاصقة مراقبة حرارة اللقاح (PCV) قبل الشروع في جلسة التلقيح؟',
      },
    },
    {
      id: 'epsp-education-preventive',
      shortLabel: {
        fr: 'Traçabilité et éducation PEV',
        ar: 'التوثيق والتثقيف في التلقيح',
      },
      prompt: {
        fr: 'Quels repères vérifier après l’administration d’un vaccin et quelles informations remettre aux familles en EPSP ?',
        ar: 'ما هي النقاط الواجب التحقق منها بعد إعطاء اللقاح وما الإرشادات المقدمة للعائلات في EPSP؟',
      },
    },
  ],
};

/**
 * Returns 3 grounded, non-clinical quick-prompt suggestions tailored to the nurse's pinned hospital service,
 * falling back to balanced cross-service defaults when no service is pinned or recognized.
 */
export function getServiceAwarePromptSuggestions(
  pinnedServiceId: string | null | undefined,
  locale: 'fr' | 'ar',
): readonly ServicePromptSuggestion[] {
  const entries =
    pinnedServiceId && Object.prototype.hasOwnProperty.call(SERVICE_PROMPT_CATALOG, pinnedServiceId)
      ? SERVICE_PROMPT_CATALOG[pinnedServiceId]
      : DEFAULT_PROMPT_ENTRIES;

  return entries.map((entry) => ({
    id: entry.id,
    shortLabel: entry.shortLabel[locale],
    prompt: entry.prompt[locale],
  }));
}
