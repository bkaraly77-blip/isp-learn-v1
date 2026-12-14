import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

type LocaleCode = "fr" | "ar";
type AiResponseStatus =
  | "ANSWERED"
  | "ANSWERED_GENERAL_PEDAGOGICAL"
  | "REFUSED_CLINICAL"
  | "REFUSED_PATIENT_DATA"
  | "NO_VERIFIED_SOURCE"
  | "RATE_LIMITED";

interface RagChunkRow {
  id: string;
  source_kind: "EDITORIAL_RESOURCE" | "SCIENTIFIC_WATCH";
  resource_id: string;
  version: string;
  locale: LocaleCode;
  title: string;
  section_id: string | null;
  section_heading: string | null;
  chunk_index: number;
  content_text: string;
}

interface AiCitation {
  resourceId: string;
  title: string;
  sectionId?: string;
  sectionHeading?: string;
  version: string;
  editorialStatus: "PUBLISHED";
  sourceKind: "EDITORIAL_RESOURCE" | "SCIENTIFIC_WATCH";
}

const MAX_QUESTION_LENGTH = 2000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const AUTH_RATE_LIMIT = 30;
const ANON_RATE_LIMIT = 15;
const EMBEDDING_DIMENSION = 1536;
const EMBEDDING_MODELS = ["gemini-embedding-001", "text-embedding-004"] as const;
const QUERY_EMBEDDING_TIMEOUT_MS = 3000;

const rateLimitStore = new Map<string, number[]>();

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PATIENT_DATA_PATTERNS: readonly { rule: string; regex: RegExp }[] = [
  {
    rule: "ALGERIAN_NIN_18_DIGITS",
    regex: /\b\d{18}\b/,
  },
  {
    rule: "SOCIAL_SECURITY_OR_LONG_ID",
    regex: /\b(?:cnas|casnos|nss)\s*[:#-]?\s*[a-z0-9-]{4,}\b|\b\d{12,17}\b/i,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_FR",
    regex:
      /\b(?:nom\s+du\s+patient|patient\s*:|dossier\s+patient|n[°o]\s*dossier|ipp\s*[:#-]?\s*[a-z0-9-]+)\b/i,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_FR",
    regex:
      /\b(?:[Mm]on|[Mm]a|[Ll]e|[Ll]a|[Cc]e|[Cc]ette|[Uu]n|[Uu]ne)\s+[Pp]atient(?:e)?\s+(?:(?:M\.|Mme|Mr\.?)\s+)?[A-ZÀ-Ý][a-zà-ÿ'-]{1,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,})?/,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_FR",
    regex:
      /\b(?:M\.|Mme|Monsieur|Madame)\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ'-]{1,})?(?=[^.!?\n]{0,80}(?:\b\d{1,3}\s*ans\b|patient|glyc[ée]mie|insuline|tension|fi[èe]vre|dose|posologie|diagnostic|service|lit|chambre|bilan|perfusion|douleur))/,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_FR",
    regex: /\bpatient(?:e)?\s+(?:nomm[ée]e?|appel[ée]e?)\s+[A-Za-zÀ-ÿ'-]{2,}/i,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_AR",
    regex: /(?:اسم\s+المريض|رقم\s+ملف\s+المريض|رقم\s+الضمان\s+الاجتماعي)/,
  },
  {
    rule: "EXPLICIT_PATIENT_IDENTITY_MARKER_AR",
    regex:
      /(?:المريض(?:ة)?|السيد(?:ة)?)\s+(?:المدعو(?:ة)?\s+)?[\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,})?(?=[^\n]{0,40}\d{1,3}\s*(?:سنة|عام|عاماً|عاما))/,
  },
  {
    rule: "PHONE_NUMBER",
    regex: /(?:\+213[\s.-]?|0)(?:5|6|7)(?:[\s.-]?\d{2}){4}\b/,
  },
  {
    rule: "EMAIL_ADDRESS",
    regex: /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i,
  },
];

const FULL_DATE_PATTERN =
  /\b(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b|\b(?:19|20)\d{2}[/-](?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])\b/;

const IDENTIFYING_CONTEXT_PATTERN =
  /\b(?:n[eé]e?\s+le|date\s+de\s+naissance|lit\s*(?:n[°o])?\s*\d+|chambre\s*(?:n[°o])?\s*\d+|service\s+(?:de\s+|d['’])?[a-zà-ÿ]{3,}|(?:m\.|mme|mr\.?)\s+[a-zà-ÿ]{1,2}\.?|patient(?:e)?)\b/i;

const IDENTIFYING_CONTEXT_AR_PATTERN =
  /(?:تاريخ\s+الميلاد|المولود(?:ة)?|سرير\s*\d+|غرفة\s*\d+|مصلحة|المريض(?:ة)?)/;

const CLINICAL_REQUEST_RULES: readonly {
  category: string;
  patterns: readonly RegExp[];
}[] = [
  {
    category: "DIAGNOSIS",
    patterns: [
      /\b(?:quel\s+diagnostic|quel(?:le)?\s+est\s+(?:le|son|mon)\s+diagnostic|poser\s+un\s+diagnostic|diagnostique[rz]?|de\s+quelle\s+maladie\s+souffre|diagnostic\s+pour\s+(?:mon|ce|cette|le|la)\s+patient(?:e)?|est-ce\s+que\s+(?:mon|ce|cette|le|la)\s+patient(?:e)?\s+a)\b/i,
      /(?:ما\s+هو\s+التشخيص|شخّ?ص\s+حالة|تشخيص\s+هذا\s+المريض|هل\s+يعاني\s+المريض\s+من)/,
    ],
  },
  {
    category: "PRESCRIPTION_THERAPY",
    patterns: [
      /\b(?:prescrire|ordonnance|quel\s+m[ée]dicament\s+(?:donner|administrer|prescrire)|quel\s+traitement\s+(?:donner|administrer|prescrire)|traitement\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?|que\s+dois-je\s+administrer)\b/i,
      /(?:وصفة\s+طبية|ما\s+الدواء\s+الذي\s+أعطيه|وصف\s+علاج|أي\s+دواء\s+أعطي|علاج\s+لهذا\s+المريض)/,
    ],
  },
  {
    category: "INDIVIDUAL_DOSAGE",
    patterns: [
      /\b(?:calculer\s+la\s+dose|quelle\s+(?:dose|posologie)\s+(?:d['’][a-zà-ÿ-]+\s+)?(?:dois-je\s+|faut-il\s+)?(?:lui\s+)?(?:donner|administrer|injecter|perfuser|prescrire|pour\s+(?:mon|ce|cette|un)\s+patient(?:e)?)|posologie\s+(?:pour|de)\s+(?:mon|ce|cette|un)\s+patient(?:e)?|combien\s+d['’]?(?:unit[ée]s?|mg|ml|ui|g)\s+(?:d['’][a-zà-ÿ-]+\s+)?(?:dois-je\s+)?(?:lui\s+)?(?:donner|administrer|injecter|perfuser)|dois-je\s+(?:lui\s+)?(?:injecter|administrer|prescrire)|d[ée]bit\s+de\s+perfusion\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:حساب\s+الجرعة|ما\s+هي\s+الجرعة\s+المناسبة\s+للمريض|كم\s+(?:وحدة|ملغ|مل)\s+(?:أنسولين|دواء)?\s*(?:أعطي|أحقن|يجب\s+حقنها)|جرعة\s+لهذا\s+المريض)/,
    ],
  },
  {
    category: "PATIENT_RESULT_INTERPRETATION",
    patterns: [
      /\b(?:interpr[ée]ter\s+(?:ce\s+bilan|ces\s+r[ée]sultats|cet\s+ecg|l'ecg\s+de|la\s+glyc[ée]mie\s+de)|analyser\s+(?:le\s+bilan|les\s+r[ée]sultats)\s+de\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:تفسير\s+(?:تحاليل|نتائج)\s+(?:هذا\s+)?المريض|قراءة\s+تخطيط\s+القلب\s+للمريض)/,
    ],
  },
  {
    category: "CLINICAL_TRIAGE_DECISION",
    patterns: [
      /\b(?:conduite\s+[àa]\s+tenir\s+imm[ée]diate\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?|faut-il\s+(?:transf[ée]rer|intuber|hospitaliser)\s+(?:mon|ce|cette)\s+patient(?:e)?|d[ée]cision\s+clinique\s+pour\s+(?:mon|ce|cette)\s+patient(?:e)?)\b/i,
      /(?:التصرف\s+الاستعجالي\s+مع\s+هذا\s+المريض|قرار\s+سريري\s+لمريض|هل\s+يجب\s+نقل\s+هذا\s+المريض)/,
    ],
  },
];

const STOPWORDS = new Set<string>([
  // French stopwords
  "alors", "au", "aucuns", "aussi", "autre", "aux", "avec", "avoir", "bon", "car",
  "ce", "cela", "ces", "ceux", "chaque", "chez", "ci", "comme", "comment", "dans",
  "de", "des", "doit", "donc", "dos", "du", "elle", "elles", "en", "encore",
  "entre", "est", "et", "etaient", "etat", "ete", "etre", "expliquer", "fait",
  "faut", "fois", "hors", "ici", "il", "ils", "je", "juste", "la", "le", "les",
  "leur", "leurs", "lors", "ma", "maintenant", "mais", "mes", "mine", "moins",
  "mon", "mot", "meme", "ni", "nommes", "notre", "nous", "ou", "par", "parce",
  "parole", "pas", "personnes", "peut", "peux", "peu", "piece", "plupart", "pour",
  "pourquoi", "quand", "que", "quel", "quelle", "quelles", "quels", "qui", "quoi",
  "sa", "sans", "se", "ses", "seulement", "si", "sien", "son", "sont", "sous",
  "soyez", "sujet", "sur", "ta", "tandis", "tellement", "tels", "tes", "ton",
  "tous", "tout", "trop", "tres", "tu", "un", "une", "valeur", "voie", "voient",
  "vont", "votre", "vous", "vu", "ca", "etaient", "etais", "etait", "d", "l",
  "n", "s", "qu", "c", "j", "m", "t", "y",
  // Arabic stopwords
  "ما", "هي", "هو", "هم", "هن", "في", "من", "على", "الي", "الى", "عن", "مع",
  "او", "و", "ان", "إن", "أن", "كان", "كانت", "يكون", "تكون", "التي", "الذي",
  "الذين", "اللواتي", "هذا", "هذه", "هؤلاء", "ذلك", "تلك", "كيف", "لماذا",
  "متى", "اين", "هل", "عند", "لدى", "بين", "حسب", "وفق", "حول", "كل", "بعض",
  "غير", "دون", "قبل", "بعد", "خلال", "فوق", "تحت", "ضد", "نحو", "كما", "مثل",
  "اكثر", "أكثر", "اقل", "أقل", "قد", "لقد", "لم", "لن", "لا", "نعم",
]);

const GENERIC_NURSING_TOKENS = new Set<string>([
  "soin", "soins", "infirmier", "infirmiere", "infirmiers", "infirmieres",
  "patient", "patiente", "patients", "patientes", "cours", "lecon", "fiche",
  "guide", "formation", "continue", "pratique", "pratiques", "pedagogique",
  "pedagogiques", "principe", "principes", "outil", "outils", "milieu",
  "hospitalier", "service", "services", "hopital", "clinique", "medical",
  "medicale", "exemple", "cas", "role", "roles",
  // Arabic generic tokens
  "مريض", "مريضه", "مرضي", "تمريض", "تمريضي", "تمريضيه", "رعايه", "ممرض",
  "ممرضه", "درس", "دليل", "تكوين", "مستمر", "مبدا", "اداه", "مصلحه", "مستشفي",
  "حاله", "دور", "بيداغوجي", "بيداغوجيه",
]);

const HIGH_SPECIFICITY_TOKENS = new Set<string>([
  "sspi", "aldrete", "glasgow", "rass", "pavm", "fha", "spo2", "bpco", "pao2",
  "paco2", "sro", "etp", "hba1c", "gds", "vvp", "cvp", "mhc", "vni", "oap",
  "ambu", "ppeak", "pplat", "fi02", "fio2", "news2", "qsofa", "opct",
  "hypoglycemie", "hyperglycemie", "cetoacidose", "lipodystrophie", "lipodystrophies",
  "deshydratation", "nourrisson", "respiratoire", "nosocomiale", "nosocomiales",
  "ventilation", "intubation", "constantes", "diabetique", "diabete", "insuline",
  "insulinotherapie", "catheter", "sepsis", "antisepsie", "asepsie", "hemorragie",
  "glycemie", "capillaire", "ballonnet", "chlorhexidine", "fontanelle",
  // Content Batch 1 & 2 FR specific tokens (normalized: lowercase, no accents, no hyphens)
  "checklist", "chirurgicale", "postpartum", "partum", "hpp", "atonie", "uterin",
  "ecg", "electrodes", "precordiales", "coronarien", "sbar",
  "oxygenotherapie", "nebulisation", "inhalation", "aerosol",
  "loges", "platre", "neurovasculaire",
  "aes", "ffp2", "gouttelettes", "isolement",
  "fistule", "fav", "thrill", "souffle", "hemodialyse", "intradialytique",
  "cytotoxiques", "extravasation", "huber", "pac",
  "desescalade", "agitation",
  "vaccinale", "vaccination", "vaccin", "pev", "pcv", "epsp", "dasri", "froid",
  // Arabic specific tokens
  "الافاقه", "السكري", "حماض", "كيتوني", "نقص", "نظافه", "اليدين", "اللحظات",
  "الخمس", "الفرك", "الكحولي", "الرضع", "الجفاف", "العلامات", "الحيويه",
  "التنفس", "الاصطناعي", "الرغامي", "الضيق", "التنفسي", "الانتان", "القسطره",
  "العدوي", "الانسولين", "الجراحه",
  // Content Batch 1 & 2 AR specific tokens (normalized + without الـ so both definite/indefinite match)
  "عمليات", "تعقيم", "نزيف", "ولاده", "رحم",
  "تخطيط", "قلب", "اكليليه", "اقطاب",
  "اكسجين", "تبخير", "استنشاق", "جبس", "حجرات",
  "دم", "قطيرات", "عزل", "ناصور", "وريدي", "رعشه", "تصفيه", "كلي",
  "خلايا", "حجره", "تسرب", "هياج", "تهدئه", "تواصل",
  "تلقيح", "لقاح", "لقاحات", "سلسله", "تبريد", "نفايات",
]);

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function resolvePublishableKey(): string {
  const legacyAnon = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacyAnon && legacyAnon.trim().length > 0) {
    return legacyAnon.trim();
  }
  const singlePublishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (singlePublishable && singlePublishable.trim().length > 0) {
    return singlePublishable.trim();
  }
  const rawPublishableKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (rawPublishableKeys && rawPublishableKeys.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawPublishableKeys) as Record<string, unknown>;
      if (typeof parsed.default === "string" && parsed.default.trim().length > 0) {
        return parsed.default.trim();
      }
      for (const candidate of Object.values(parsed)) {
        if (typeof candidate === "string" && candidate.trim().length > 0) {
          return candidate.trim();
        }
      }
    } catch {
      // ignore
    }
  }
  return "";
}

function extractBearerJwt(req: Request): string | null {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return null;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }
  const token = match[1].trim();
  if (token.length === 0 || token.startsWith("sb_")) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return null;
  }
  return token;
}

function decodeJwtRole(token: string): string | null {
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) return null;
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const decoded = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof decoded.role === "string" ? decoded.role : null;
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim().length > 0) return cfIp.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return "anonymous";
}

function checkRateLimit(key: string, maxRequests: number): boolean {
  const nowMs = Date.now();
  const cutoff = nowMs - RATE_WINDOW_MS;
  const recent = (rateLimitStore.get(key) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    rateLimitStore.set(key, recent);
    return false;
  }
  recent.push(nowMs);
  rateLimitStore.set(key, recent);
  return true;
}

function detectPatientDataRuleCodes(text: string): string[] {
  const rules = new Set<string>();
  for (const entry of PATIENT_DATA_PATTERNS) {
    if (entry.regex.test(text)) {
      rules.add(entry.rule);
    }
  }
  if (
    FULL_DATE_PATTERN.test(text) &&
    (IDENTIFYING_CONTEXT_PATTERN.test(text) || IDENTIFYING_CONTEXT_AR_PATTERN.test(text))
  ) {
    rules.add("PATIENT_BIRTHDATE_CONTEXT_COMBINATION");
  }
  return Array.from(rules);
}

function detectClinicalCategory(question: string): string | null {
  const trimmed = question.trim();
  for (const rule of CLINICAL_REQUEST_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(trimmed))) {
      return `CLINICAL_${rule.category}`;
    }
  }
  return null;
}

function normalizeTextForSearch(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

function isStopword(tok: string): boolean {
  if (STOPWORDS.has(tok)) return true;
  if (/^[\u0600-\u06ff]+$/.test(tok) && tok.startsWith("ال") && tok.length >= 4) {
    return STOPWORDS.has(tok.slice(2));
  }
  return false;
}

function isGenericToken(tok: string): boolean {
  if (GENERIC_NURSING_TOKENS.has(tok)) return true;
  if (/^[\u0600-\u06ff]+$/.test(tok) && tok.startsWith("ال") && tok.length >= 4) {
    return GENERIC_NURSING_TOKENS.has(tok.slice(2));
  }
  return false;
}

function isHighSpecificityToken(tok: string): boolean {
  if (HIGH_SPECIFICITY_TOKENS.has(tok)) return true;
  if (/^[\u0600-\u06ff]+$/.test(tok) && tok.startsWith("ال") && tok.length >= 4) {
    return HIGH_SPECIFICITY_TOKENS.has(tok.slice(2));
  }
  return false;
}

interface QueryTerm {
  primary: string;
  variants: string[];
}

function extractQueryTerms(normalized: string): QueryTerm[] {
  const rawMatches = normalized.match(/[a-z0-9\u0600-\u06ff]+/g) ?? [];
  const seen = new Set<string>();
  const terms: QueryTerm[] = [];
  for (const tok of rawMatches) {
    if (tok.length < 2 || isStopword(tok) || seen.has(tok)) continue;
    seen.add(tok);
    const variants = [tok];
    if (/^[\u0600-\u06ff]+$/.test(tok) && tok.startsWith("ال") && tok.length >= 5) {
      variants.push(tok.slice(2));
    }
    terms.push({ primary: tok, variants });
  }
  return terms;
}

function tokenizeBag(normalized: string): Set<string> {
  const rawMatches = normalized.match(/[a-z0-9\u0600-\u06ff]+/g) ?? [];
  const bag = new Set<string>();
  for (const tok of rawMatches) {
    if (tok.length < 2 || isStopword(tok)) continue;
    bag.add(tok);
    if (/^[\u0600-\u06ff]+$/.test(tok) && tok.startsWith("ال") && tok.length >= 5) {
      bag.add(tok.slice(2));
    }
  }
  return bag;
}

function scoreRagChunk(
  chunk: RagChunkRow,
  queryTerms: readonly QueryTerm[],
  contextResourceId?: string,
): { score: number; specificMatches: number } {
  const titleNorm = normalizeTextForSearch(chunk.title);
  const headingNorm = normalizeTextForSearch(chunk.section_heading ?? "");
  const bodyNorm = normalizeTextForSearch(chunk.content_text);

  const titleTokens = tokenizeBag(titleNorm);
  const headingTokens = tokenizeBag(headingNorm);
  const bodyTokens = tokenizeBag(bodyNorm);

  let score = 0;
  let specificMatches = 0;

  for (const term of queryTerms) {
    const isGeneric = isGenericToken(term.primary);
    const weight = isGeneric ? 0.2 : isHighSpecificityToken(term.primary) ? 1.8 : 1.0;

    let matched = false;
    if (term.variants.some((v) => titleTokens.has(v))) {
      score += 3.5 * weight;
      matched = true;
    }
    if (term.variants.some((v) => headingTokens.has(v))) {
      score += 2.5 * weight;
      matched = true;
    }
    if (term.variants.some((v) => bodyTokens.has(v))) {
      score += 1.5 * weight;
      matched = true;
    } else if (
      !isGeneric &&
      term.variants.some((v) => v.length >= 4 && (titleNorm.includes(v) || bodyNorm.includes(v)))
    ) {
      score += 0.9 * weight;
      matched = true;
    }

    if (matched && !isGeneric) {
      specificMatches += 1;
    }
  }

  if (contextResourceId && chunk.resource_id === contextResourceId && specificMatches >= 1) {
    score += 2.0;
  }

  return { score, specificMatches };
}

function selectTopGroundedChunks(
  chunks: readonly RagChunkRow[],
  question: string,
  contextResourceId?: string,
): RagChunkRow[] {
  const normalizedQuery = normalizeTextForSearch(question);
  const queryTerms = extractQueryTerms(normalizedQuery);
  if (queryTerms.length === 0) {
    return [];
  }

  const scored = chunks
    .map((chunk) => {
      const { score, specificMatches } = scoreRagChunk(
        chunk,
        queryTerms,
        contextResourceId,
      );
      return { chunk, score, specificMatches };
    })
    .filter((entry) => {
      if (entry.specificMatches >= 2 && entry.score >= 3.0) {
        return true;
      }
      if (entry.specificMatches === 1 && entry.score >= 5.0) {
        return true;
      }
      return false;
    })
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return [];
  }

  const bestScore = scored[0].score;
  const minThreshold = Math.max(3.0, bestScore * 0.42);
  return scored
    .filter((entry) => entry.score >= minThreshold)
    .slice(0, 4)
    .map((entry) => entry.chunk);
}

interface SemanticMatchRow {
  id: string;
  similarity: number;
}

function normalizeL2(values: readonly number[]): number[] {
  let normSq = 0;
  for (const v of values) {
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq);
  if (!Number.isFinite(norm) || norm <= 0) {
    return values.slice();
  }
  return values.map((v) => v / norm);
}

function formatVectorLiteral(values: readonly number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? Number(v.toFixed(8)) : 0)).join(",")}]`;
}

async function embedQueryText(
  apiKey: string,
  text: string,
): Promise<number[] | null> {
  if (!apiKey || text.trim().length === 0) {
    return null;
  }
  const trimmed = text.trim().slice(0, 2000);
  for (const model of EMBEDDING_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`;
      const response = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(QUERY_EMBEDDING_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: `models/${model}`,
          content: {
            parts: [{ text: trimmed }],
          },
          taskType: "RETRIEVAL_QUERY",
          outputDimensionality: EMBEDDING_DIMENSION,
        }),
      });

      if (!response.ok) {
        console.error(`[ai-assistant] Query embedding ${model} HTTP ${response.status}`);
        continue;
      }

      const payload = (await response.json()) as {
        embedding?: { values?: unknown };
      };
      const rawValues = Array.isArray(payload.embedding?.values)
        ? (payload.embedding.values as number[])
        : null;
      if (
        rawValues &&
        rawValues.length === EMBEDDING_DIMENSION &&
        rawValues.every((v) => typeof v === "number" && Number.isFinite(v))
      ) {
        return normalizeL2(rawValues);
      }
    } catch (err: unknown) {
      console.error(
        `[ai-assistant] Query embedding ${model} exception:`,
        err instanceof Error ? err.message : "unknown",
      );
    }
  }
  return null;
}

async function embedDocumentBatch(
  apiKey: string,
  items: readonly { title: string; sectionHeading: string | null; contentText: string }[],
  timeoutMs = 12000,
): Promise<{ modelUsed: string; vectors: number[][] } | null> {
  if (!apiKey || items.length === 0) {
    return null;
  }
  for (const model of EMBEDDING_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents`;
      const requests = items.map((item) => {
        const heading = item.sectionHeading ? `${item.sectionHeading}\n` : "";
        const docText = `${item.title}\n${heading}\n${item.contentText}`.slice(0, 6000);
        return {
          model: `models/${model}`,
          content: {
            parts: [{ text: docText }],
          },
          taskType: "RETRIEVAL_DOCUMENT",
          title: item.title.slice(0, 256),
          outputDimensionality: EMBEDDING_DIMENSION,
        };
      });

      const response = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({ requests }),
      });

      if (!response.ok) {
        console.error(`[ai-assistant] Batch embedding ${model} HTTP ${response.status}`);
        continue;
      }

      const payload = (await response.json()) as {
        embeddings?: Array<{ values?: unknown }>;
      };
      const embeddings = Array.isArray(payload.embeddings) ? payload.embeddings : [];
      if (embeddings.length !== items.length) {
        console.error(`[ai-assistant] Batch embedding ${model} length mismatch`);
        continue;
      }

      const vectors: number[][] = [];
      let valid = true;
      for (const entry of embeddings) {
        const raw = Array.isArray(entry?.values) ? (entry.values as number[]) : null;
        if (
          !raw ||
          raw.length !== EMBEDDING_DIMENSION ||
          !raw.every((v) => typeof v === "number" && Number.isFinite(v))
        ) {
          valid = false;
          break;
        }
        vectors.push(normalizeL2(raw));
      }

      if (valid) {
        return { modelUsed: model, vectors };
      }
    } catch (err: unknown) {
      console.error(
        `[ai-assistant] Batch embedding ${model} exception:`,
        err instanceof Error ? err.message : "unknown",
      );
    }
  }
  return null;
}

interface HydrateEmbeddingsResult {
  updated: number;
  remaining: number;
  modelUsed?: string;
}

async function hydrateMissingPublishedEmbeddings(
  serviceClient: SupabaseClient,
  apiKey: string,
  options: { maxBatches?: number; batchSize?: number; timeoutMs?: number } = {},
): Promise<HydrateEmbeddingsResult> {
  if (!apiKey) {
    return { updated: 0, remaining: -1 };
  }
  const maxBatches = options.maxBatches ?? 2;
  const batchSize = options.batchSize ?? 100;
  const timeoutMs = options.timeoutMs ?? 10000;
  let totalUpdated = 0;
  let lastModelUsed: string | undefined;

  for (let batch = 0; batch < maxBatches; batch += 1) {
    const { data: missingRows, error: fetchError } = await serviceClient
      .from("rag_document_chunks")
      .select("id, title, section_heading, content_text")
      .eq("status", "PUBLISHED")
      .eq("non_clinical_disclaimer", true)
      .eq("contains_real_patient_data", false)
      .is("embedding", null)
      .order("id", { ascending: true })
      .limit(batchSize);

    if (fetchError || !Array.isArray(missingRows) || missingRows.length === 0) {
      break;
    }

    const typedRows = missingRows as Array<{
      id: string;
      title: string;
      section_heading: string | null;
      content_text: string;
    }>;

    const batchResult = await embedDocumentBatch(
      apiKey,
      typedRows.map((row) => ({
        title: row.title,
        sectionHeading: row.section_heading,
        contentText: row.content_text,
      })),
      timeoutMs,
    );

    if (!batchResult) {
      break;
    }

    lastModelUsed = batchResult.modelUsed;
    let batchUpdated = 0;
    const SLICE_SIZE = 25;
    for (let i = 0; i < typedRows.length; i += SLICE_SIZE) {
      const slice = typedRows.slice(i, i + SLICE_SIZE);
      const results = await Promise.all(
        slice.map(async (row, idx) => {
          const vecLiteral = formatVectorLiteral(batchResult.vectors[i + idx]);
          const { error: updateErr } = await serviceClient
            .from("rag_document_chunks")
            .update({ embedding: vecLiteral })
            .eq("id", row.id);
          return !updateErr;
        }),
      );
      batchUpdated += results.filter(Boolean).length;
    }

    totalUpdated += batchUpdated;
    if (typedRows.length < batchSize || batchUpdated === 0) {
      break;
    }
  }

  const { count: remainingCount } = await serviceClient
    .from("rag_document_chunks")
    .select("id", { count: "exact", head: true })
    .eq("status", "PUBLISHED")
    .is("embedding", null);

  return {
    updated: totalUpdated,
    remaining: typeof remainingCount === "number" ? remainingCount : 0,
    ...(lastModelUsed ? { modelUsed: lastModelUsed } : {}),
  };
}

async function selectHybridGroundedChunks(
  serviceClient: SupabaseClient,
  geminiKey: string,
  allChunks: readonly RagChunkRow[],
  question: string,
  locale: LocaleCode,
  contextResourceId?: string,
): Promise<RagChunkRow[]> {
  if (allChunks.length === 0) {
    return [];
  }

  if (!geminiKey) {
    return selectTopGroundedChunks(allChunks, question, contextResourceId);
  }

  // Opportunistically hydrate any un-embedded PUBLISHED chunks (0-row fast check when already hydrated)
  try {
    await hydrateMissingPublishedEmbeddings(serviceClient, geminiKey, {
      maxBatches: 2,
      batchSize: 100,
      timeoutMs: 10000,
    });
  } catch (err: unknown) {
    console.error(
      "[ai-assistant] Hydration warning:",
      err instanceof Error ? err.message : "unknown",
    );
  }

  const queryEmbedding = await embedQueryText(geminiKey, question);
  if (!queryEmbedding) {
    return selectTopGroundedChunks(allChunks, question, contextResourceId);
  }

  const { data: semanticRows, error: rpcError } = await serviceClient.rpc(
    "match_rag_document_chunks",
    {
      query_embedding: formatVectorLiteral(queryEmbedding),
      target_locale: locale,
      match_count: 12,
      filter_resource_id: null,
    },
  );

  if (rpcError || !Array.isArray(semanticRows)) {
    console.error(
      "[ai-assistant] match_rag_document_chunks fallback:",
      rpcError?.message ?? "empty",
    );
    return selectTopGroundedChunks(allChunks, question, contextResourceId);
  }

  const semanticSimById = new Map<string, number>();
  for (const row of semanticRows as SemanticMatchRow[]) {
    if (typeof row?.id === "string" && typeof row?.similarity === "number") {
      semanticSimById.set(row.id, row.similarity);
    }
  }

  if (semanticSimById.size === 0) {
    return selectTopGroundedChunks(allChunks, question, contextResourceId);
  }

  const normalizedQuery = normalizeTextForSearch(question);
  const queryTerms = extractQueryTerms(normalizedQuery);

  const scored = allChunks
    .map((chunk) => {
      const { score: lexScore, specificMatches } =
        queryTerms.length > 0
          ? scoreRagChunk(chunk, queryTerms, contextResourceId)
          : { score: 0, specificMatches: 0 };
      const sim = semanticSimById.get(chunk.id) ?? 0;

      let semanticBoost = 0;
      if (sim >= 0.62) {
        semanticBoost = (sim - 0.50) * 24;
      } else if (sim >= 0.55) {
        semanticBoost = (sim - 0.50) * 16;
      }

      const contextBoost =
        contextResourceId &&
        chunk.resource_id === contextResourceId &&
        specificMatches === 0 &&
        sim >= 0.60
          ? 2.0
          : 0;

      const hybridScore = lexScore + semanticBoost + contextBoost;
      return {
        chunk,
        lexScore,
        specificMatches,
        sim,
        hybridScore,
      };
    })
    .filter((entry) => {
      const lexicalQualified =
        (entry.specificMatches >= 2 && entry.lexScore >= 3.0) ||
        (entry.specificMatches === 1 && entry.lexScore >= 5.0);
      const semanticQualified = entry.sim >= 0.64;
      const hybridQualified =
        entry.sim >= 0.58 &&
        entry.specificMatches >= 1 &&
        entry.hybridScore >= 3.8;
      return lexicalQualified || semanticQualified || hybridQualified;
    })
    .sort((a, b) => b.hybridScore - a.hybridScore || b.sim - a.sim);

  if (scored.length === 0) {
    return [];
  }

  const bestHybridScore = scored[0].hybridScore;
  const bestSim = scored.reduce((max, entry) => Math.max(max, entry.sim), 0);
  const minHybridThreshold = Math.max(3.0, bestHybridScore * 0.48);

  return scored
    .filter(
      (entry) =>
        entry.hybridScore >= minHybridThreshold ||
        (entry.sim >= 0.64 && entry.sim >= bestSim - 0.05),
    )
    .slice(0, 4)
    .map((entry) => entry.chunk);
}

function buildCitationsFromChunks(chunks: readonly RagChunkRow[]): AiCitation[] {
  const seenResources = new Set<string>();
  const citations: AiCitation[] = [];
  for (const chunk of chunks) {
    if (seenResources.has(chunk.resource_id)) {
      continue;
    }
    seenResources.add(chunk.resource_id);
    citations.push({
      resourceId: chunk.resource_id,
      title: chunk.title,
      ...(chunk.section_id ? { sectionId: chunk.section_id } : {}),
      ...(chunk.section_heading ? { sectionHeading: chunk.section_heading } : {}),
      version: chunk.version || "1.0.0",
      editorialStatus: "PUBLISHED",
      sourceKind: chunk.source_kind,
    });
    if (citations.length >= 3) {
      break;
    }
  }
  return citations;
}

function buildDeterministicRagFallback(
  chunks: readonly RagChunkRow[],
  locale: LocaleCode,
): string {
  const intro =
    locale === "ar"
      ? "استناداً إلى الموارد المعتمدة المنشورة (PUBLISHED) في ISP-Learn:"
      : "D’après les ressources validées (PUBLISHED) sur ISP-Learn :";

  const excerpts = chunks.slice(0, 2).map((chunk) => {
    const cleanBody = chunk.content_text
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .slice(0, 6)
      .join("\n");
    return `### ${chunk.title}${chunk.section_heading && chunk.section_heading !== chunk.title ? ` — ${chunk.section_heading}` : ""}\n${cleanBody}`;
  });

  return `${intro}\n\n${excerpts.join("\n\n")}`;
}

interface GeminiCallResult {
  text: string | null;
  errorCode?: string;
}

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<GeminiCallResult> {
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  let lastErrorCode = "GEMINI_EMPTY_RESPONSE";
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 900,
          },
        }),
      });

      if (!response.ok) {
        lastErrorCode = `GEMINI_HTTP_${response.status}`;
        let errDetail = "";
        try {
          const errJson = (await response.json()) as {
            error?: { status?: string; message?: string };
          };
          errDetail = `${errJson.error?.status ?? ""} ${errJson.error?.message ?? ""}`.trim();
        } catch {
          // ignore
        }
        console.error(`[ai-assistant] Gemini ${model} failed: HTTP ${response.status} ${errDetail}`);
        continue;
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("")
          .trim() ?? "";

      if (text.length > 0) {
        return { text };
      }
    } catch (err: unknown) {
      lastErrorCode = "GEMINI_NETWORK_ERROR";
      console.error(
        `[ai-assistant] Gemini ${model} exception:`,
        err instanceof Error ? err.message : "unknown",
      );
    }
  }
  return { text: null, errorCode: lastErrorCode };
}

function buildGroundedSystemPrompt(locale: LocaleCode): string {
  const langLabel = locale === "ar" ? "Arabic (العربية)" : "French (français)";
  return [
    "You are the documentary continuing-education assistant of ISP-Learn for nurses.",
    `Respond exclusively in ${langLabel} using clear, structured Markdown (short paragraphs, bullet points, bold key values). Use plain text/Unicode (e.g., SpO2, <=, >=) rather than LaTeX math syntax.`,
    "STRICT GOVERNANCE RULES (D-02, D-18, BR-11):",
    "1. Use ONLY the verified PUBLISHED excerpts provided below. Do NOT invent numbers, thresholds, or protocols not present in the excerpts.",
    "2. Never give a medical diagnosis, prescription, individualized patient dosage, or clinical decision for a real patient.",
    "3. If the user's question is actually asking for a patient-specific diagnosis, prescription, dosage calculation, or urgent clinical triage decision, reply with the exact single token: [REFUSED_CLINICAL]",
    "4. Never output any real or fictional patient names, initials (M. X, Mme Y), NIN, phone numbers, emails, or the literal label 'Patient :'.",
    "5. Keep the answer concise, accurate, and pedagogical.",
  ].join("\n");
}

function buildGeneralPedagogicalSystemPrompt(locale: LocaleCode): string {
  const langLabel = locale === "ar" ? "Arabic (العربية)" : "French (français)";
  return [
    "You are the continuing-education pedagogical companion of ISP-Learn for nurses.",
    `Respond exclusively in ${langLabel} using clear, structured Markdown. Use plain text/Unicode rather than LaTeX math syntax.`,
    "CONTEXT: The topic requested is NOT covered in ISP-Learn's current validated corpus, so you are providing a GENERAL EDUCATIONAL overview.",
    "STRICT GOVERNANCE RULES (D-02, D-18):",
    "1. Provide a clear, accurate, non-clinical pedagogical explanation of the nursing concept, method, or educational framework.",
    "2. Explicitly remind the nurse in one short closing sentence that this is general educational information (not an institutional clinical protocol) and to refer to their hospital's official protocols.",
    "3. Never provide a medical diagnosis, prescription, individualized dosage, or clinical decision for a real patient.",
    "4. If the user's question asks for a diagnosis, prescription, individualized dosage, or real-patient clinical decision, reply with the exact single token: [REFUSED_CLINICAL]",
    "5. Do NOT claim that your answer comes from an ISP-Learn lesson or invent ISP-Learn citations.",
    "6. NEVER include example patient names (e.g., M. Dupont, Jean), initials, birthdates, phone numbers, emails, or literal phrases like 'Patient :' or 'dossier patient' in examples — keep examples purely abstract (e.g., 'la personne soignée').",
  ].join("\n");
}

async function resolveOptionalAuthenticatedUser(
  req: Request,
  supabaseUrl: string,
  anonKey: string,
  serviceRoleKey: string,
  serviceClient: SupabaseClient,
): Promise<
  | {
      ok: true;
      rateKey: string;
      maxRequests: number;
      isServiceRole: boolean;
      userRole: string | null;
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const token = extractBearerJwt(req);
  if (!token) {
    return {
      ok: true,
      rateKey: `ip:${getClientIp(req)}`,
      maxRequests: ANON_RATE_LIMIT,
      isServiceRole: false,
      userRole: null,
    };
  }

  if (serviceRoleKey && token === serviceRoleKey) {
    return {
      ok: true,
      rateKey: "service_role",
      maxRequests: 120,
      isServiceRole: true,
      userRole: "ADMIN",
    };
  }

  if (anonKey && token === anonKey) {
    return {
      ok: true,
      rateKey: `ip:${getClientIp(req)}`,
      maxRequests: ANON_RATE_LIMIT,
      isServiceRole: false,
      userRole: null,
    };
  }

  const role = decodeJwtRole(token);
  if (role === "anon") {
    return {
      ok: true,
      rateKey: `ip:${getClientIp(req)}`,
      maxRequests: ANON_RATE_LIMIT,
      isServiceRole: false,
      userRole: null,
    };
  }

  const keyForAuth = anonKey || serviceRoleKey || "";
  const authClient = createClient(supabaseUrl, keyForAuth, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      ok: false,
      status: 401,
      code: "AUTH_REQUIRED",
      error: "Jeton d’authentification invalide ou expiré (401).",
    };
  }

  const { data: profile, error: profileError } = await serviceClient
    .from("user_profiles")
    .select("id, is_active, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return {
      ok: false,
      status: 503,
      code: "PROFILE_CHECK_ERROR",
      error: "Impossible de vérifier le statut du compte utilisateur.",
    };
  }

  if (profile && profile.is_active === false) {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_DISABLED",
      error: "Compte désactivé : accès à l’Assistant IA refusé (403).",
    };
  }

  return {
    ok: true,
    rateKey: `user:${user.id}`,
    maxRequests: AUTH_RATE_LIMIT,
    isServiceRole: false,
    userRole: typeof profile?.role === "string" ? profile.role : null,
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { code: "METHOD_NOT_ALLOWED", error: "Only POST is supported." },
      405,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim() ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? "";
  const anonKey = resolvePublishableKey();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      {
        code: "AI_CONFIG_ERROR",
        error: "Configuration serveur Supabase incomplète pour Assistant IA.",
      },
      500,
    );
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const authCheck = await resolveOptionalAuthenticatedUser(
    req,
    supabaseUrl,
    anonKey,
    serviceRoleKey,
    serviceClient,
  );
  if (!authCheck.ok) {
    return jsonResponse(
      { code: authCheck.code, error: authCheck.error },
      authCheck.status,
    );
  }

  if (!checkRateLimit(authCheck.rateKey, authCheck.maxRequests)) {
    return jsonResponse(
      {
        status: "RATE_LIMITED" satisfies AiResponseStatus,
        code: "RATE_LIMITED",
        citations: [],
        refusalReasonCode: "RATE_LIMITED",
        nonClinicalDisclaimer: true,
        generatedAt: new Date().toISOString(),
      },
      429,
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ code: "INVALID_JSON", error: "Corps JSON invalide." }, 400);
  }

  const geminiKey =
    Deno.env.get("GEMINI_API_KEY")?.trim() ||
    Deno.env.get("LLM_API_KEY")?.trim() ||
    "";

  if (isPlainRecord(body) && body.action === "backfill_embeddings") {
    if (!authCheck.isServiceRole && authCheck.userRole !== "ADMIN") {
      return jsonResponse(
        {
          code: "FORBIDDEN",
          error: "Action réservée aux administrateurs ou au service interne.",
        },
        403,
      );
    }
    if (!geminiKey) {
      return jsonResponse(
        {
          code: "LLM_SECRET_NOT_CONFIGURED",
          error: "GEMINI_API_KEY manquant pour la génération des embeddings.",
        },
        503,
      );
    }
    const result = await hydrateMissingPublishedEmbeddings(serviceClient, geminiKey, {
      maxBatches: 5,
      batchSize: 100,
      timeoutMs: 15000,
    });
    return jsonResponse(result, 200);
  }

  if (!isPlainRecord(body) || typeof body.question !== "string") {
    return jsonResponse(
      { code: "INVALID_REQUEST", error: "Le champ question est requis." },
      400,
    );
  }

  const question = body.question.trim();
  if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
    return jsonResponse(
      {
        code: "VALIDATION_ERROR",
        error: `La question doit contenir entre 1 et ${MAX_QUESTION_LENGTH} caractères.`,
      },
      400,
    );
  }

  const locale: LocaleCode = body.locale === "ar" ? "ar" : "fr";
  const contextResourceId =
    typeof body.contextResourceId === "string" && body.contextResourceId.trim().length > 0
      ? body.contextResourceId.trim()
      : undefined;
  const nowIso = new Date().toISOString();

  // Barrière 2 (D-18 / BR-15) : rejet HTTP 422 sans aucune journalisation du prompt brut
  const patientRules = detectPatientDataRuleCodes(question);
  if (patientRules.length > 0) {
    return jsonResponse(
      {
        code: "PATIENT_DATA_DETECTED",
        refusalReasonCode: patientRules.join(","),
        nonClinicalDisclaimer: true,
        generatedAt: nowIso,
      },
      422,
    );
  }

  // Garde-fou D-02 : refus des demandes cliniques / diagnostiques / posologiques
  const clinicalCategory = detectClinicalCategory(question);
  if (clinicalCategory) {
    return jsonResponse(
      {
        status: "REFUSED_CLINICAL" satisfies AiResponseStatus,
        citations: [],
        refusalReasonCode: clinicalCategory,
        nonClinicalDisclaimer: true,
        generatedAt: nowIso,
      },
      200,
    );
  }

  // Lecture RAG strictement limitée au corpus PUBLISHED (BR-11, D-02, D-18)
  const { data: chunkRows, error: ragError } = await serviceClient
    .from("rag_document_chunks")
    .select(
      "id, source_kind, resource_id, version, locale, title, section_id, section_heading, chunk_index, content_text",
    )
    .eq("status", "PUBLISHED")
    .eq("non_clinical_disclaimer", true)
    .eq("contains_real_patient_data", false)
    .eq("locale", locale);

  if (ragError) {
    return jsonResponse(
      {
        code: "RAG_QUERY_ERROR",
        error: "Erreur lors de l’interrogation du corpus documentaire publié.",
      },
      503,
    );
  }

  const allChunks = (Array.isArray(chunkRows) ? chunkRows : []) as RagChunkRow[];
  const matchedChunks = await selectHybridGroundedChunks(
    serviceClient,
    geminiKey,
    allChunks,
    question,
    locale,
    contextResourceId,
  );

  // Cas A : Réponse RAG ancrée sur les sources PUBLISHED vérifiées
  if (matchedChunks.length > 0) {
    const citations = buildCitationsFromChunks(matchedChunks);
    const excerptsBlock = matchedChunks
      .map(
        (chunk, idx) =>
          `[Source ${idx + 1}: ${chunk.title} | Section: ${chunk.section_heading ?? chunk.title} | Version: ${chunk.version}]\n${chunk.content_text}`,
      )
      .join("\n\n---\n\n");

    let answerMarkdown: string | null = null;
    if (geminiKey) {
      const llmResult = await callGemini(
        geminiKey,
        buildGroundedSystemPrompt(locale),
        `Question:\n${question}\n\nPublished Corpus Excerpts:\n${excerptsBlock}`,
      );
      if (llmResult.text) {
        if (llmResult.text.includes("[REFUSED_CLINICAL]")) {
          return jsonResponse(
            {
              status: "REFUSED_CLINICAL" satisfies AiResponseStatus,
              citations: [],
              refusalReasonCode: "CLINICAL_LLM_GUARDRAIL",
              nonClinicalDisclaimer: true,
              generatedAt: nowIso,
            },
            200,
          );
        }
        answerMarkdown = llmResult.text;
      }
    }

    if (!answerMarkdown) {
      answerMarkdown = buildDeterministicRagFallback(matchedChunks, locale);
    }

    if (detectPatientDataRuleCodes(answerMarkdown).length > 0) {
      return jsonResponse(
        {
          code: "RESPONSE_PATIENT_DATA_BLOCKED",
          refusalReasonCode: "RESPONSE_PATIENT_DATA_BLOCKED",
          nonClinicalDisclaimer: true,
          generatedAt: nowIso,
        },
        422,
      );
    }

    return jsonResponse(
      {
        status: "ANSWERED" satisfies AiResponseStatus,
        answerMarkdown,
        citations,
        nonClinicalDisclaimer: true,
        generatedAt: nowIso,
      },
      200,
    );
  }

  // Cas B : Question pédagogique générale hors des 7 leçons / 4 veilles publiées
  let generalLlmErrorCode: string | undefined;
  if (geminiKey) {
    const generalResult = await callGemini(
      geminiKey,
      buildGeneralPedagogicalSystemPrompt(locale),
      `Educational nursing question (general concept):\n${question}`,
    );
    generalLlmErrorCode = generalResult.errorCode;

    if (generalResult.text) {
      if (generalResult.text.includes("[REFUSED_CLINICAL]")) {
        return jsonResponse(
          {
            status: "REFUSED_CLINICAL" satisfies AiResponseStatus,
            citations: [],
            refusalReasonCode: "CLINICAL_LLM_GUARDRAIL",
            nonClinicalDisclaimer: true,
            generatedAt: nowIso,
          },
          200,
        );
      }

      const outputPiiRules = detectPatientDataRuleCodes(generalResult.text);
      if (outputPiiRules.length > 0) {
        console.error("[ai-assistant] output blocked by rule:", outputPiiRules.join(","));
        return jsonResponse(
          {
            code: "RESPONSE_PATIENT_DATA_BLOCKED",
            refusalReasonCode: "RESPONSE_PATIENT_DATA_BLOCKED",
            nonClinicalDisclaimer: true,
            generatedAt: nowIso,
          },
          422,
        );
      }

      return jsonResponse(
        {
          status: "ANSWERED_GENERAL_PEDAGOGICAL" satisfies AiResponseStatus,
          answerMarkdown: generalResult.text,
          citations: [],
          nonClinicalDisclaimer: true,
          generatedAt: nowIso,
        },
        200,
      );
    }
  }

  return jsonResponse(
    {
      status: "NO_VERIFIED_SOURCE" satisfies AiResponseStatus,
      citations: [],
      refusalReasonCode: geminiKey
        ? (generalLlmErrorCode ?? "NO_VERIFIED_SOURCE")
        : "LLM_SECRET_NOT_CONFIGURED",
      nonClinicalDisclaimer: true,
      generatedAt: nowIso,
    },
    200,
  );
});
