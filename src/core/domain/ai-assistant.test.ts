import { describe, expect, it } from 'vitest';
import {
  IspLearnError,
  detectClinicalRequest,
  detectPotentialPatientData,
  evaluateAiPromptPatientSafety,
  isVerifiedPublishedCitation,
  validateAiRagResponse,
  type AiQueryResponse,
  type EditorialStatus,
} from './index';

const NOW = '2026-12-10T18:00:00.000Z';

describe('Domain AI Guardrails — Double Barrière D-18 / BR-15 & Garde-fous D-02', () => {
  it('bloque tous les identifiants patient réels (NIN, CNAS/CASNOS/NSS, marqueurs FR/AR, téléphone, courriel, date+contexte)', () => {
    const samples = [
      'Voici le NIN 198816001234567890 pour vérifier la fiche.',
      'Patient CNAS: 99124578A en observation.',
      'Nom du patient: Karim Mansouri, question sur le pansement.',
      'اسم المريض: خالد بن علي في قسم الاستعجالات',
      'Joindre la famille au +213 551 23 45 67.',
      'Envoyer la réponse à infirmier.service@hopital.dz.',
      'Patient né le 14/05/1978 au lit 12 service de cardiologie.',
      'المريض المولود بتاريخ 1980/03/22 في سرير 4 مصلحة الجراحة.',
      "Mon patient Ahmed Benali, 64 ans, a une glycémie à 3,2 g/L : quelle dose d'insuline dois-je lui injecter ?",
      'المريض خالد بن علي عمره 64 سنة في مصلحة الطب الباطني.',
    ];

    for (const sample of samples) {
      const result = evaluateAiPromptPatientSafety(sample);
      expect(result.safe, `Prompt should be blocked: ${sample}`).toBe(false);
      expect(result.ruleCodes.length).toBeGreaterThan(0);
      // Vérifie qu'aucune donnée brute n'est exposée dans les codes de règles
      expect(result.ruleCodes.join(',')).not.toContain('198816001234567890');
      expect(result.ruleCodes.join(',')).not.toContain('Karim');
      expect(result.ruleCodes.join(',')).not.toContain('0551');
    }

    expect(
      detectPotentialPatientData('Patient né le 14/05/1978, lit 12.', 'question').findings.some(
        (finding) => finding.rule === 'PATIENT_BIRTHDATE_CONTEXT_COMBINATION',
      ),
    ).toBe(true);
  });

  it('autorise les questions documentaires et pédagogiques anonymisées sans faux positif', () => {
    const safePrompts = [
      'Quelles sont les étapes clés de l’hygiène des mains selon le référentiel publié ?',
      'Résume les principes de surveillance des constantes vitales dans la fiche théorique.',
      'ما هي مراحل نظافة اليدين في الوحدة التكوينية المنشورة؟',
      'Cas fictif anonymisé : quels sont les repères pédagogiques de révision sur l’asepsie ?',
      'Quel est le seuil d’hypoglycémie chez un patient diabétique conscient ?',
      'ما هو مبدأ أداة التواصل التمريضي SBAR في التكوين المستمر؟',
    ];

    for (const prompt of safePrompts) {
      expect(evaluateAiPromptPatientSafety(prompt)).toEqual({ safe: true, ruleCodes: [] });
      expect(detectClinicalRequest(prompt)).toEqual({ isClinical: false, categories: [] });
    }
  });

  it('détecte et refuse (REFUSED_CLINICAL) les demandes diagnostiques, thérapeutiques, posologiques ou de triage patient', () => {
    const clinicalPrompts = [
      'Quel diagnostic poser pour mon patient qui présente une fièvre ?',
      'Quel médicament administrer pour mon patient hypertendu ?',
      'Calculer la dose pour ce patient de 70 kg : combien de mg donner ?',
      'Peux-tu interpréter ce bilan biologique et cet ECG ?',
      'Quelle conduite à tenir immédiate pour ce patient : faut-il transférer ce patient ?',
      'Quel diagnostic poser pour mon patient fébrile et quelle dose d’antibiotique lui injecter ?',
      'ما هو التشخيص لهذا المريض وما هي الجرعة المناسبة للمريض؟',
      'تفسير تحاليل هذا المريض وهل يجب نقل هذا المريض؟',
    ];

    for (const prompt of clinicalPrompts) {
      const detection = detectClinicalRequest(prompt);
      expect(detection.isClinical, `Expected clinical refusal for: ${prompt}`).toBe(true);
      expect(detection.categories.length).toBeGreaterThan(0);
      expect(detection.reasonCode).toMatch(/^CLINICAL_/);
    }
  });

  it('valide les citations RAG PUBLISHED et bascule vers NO_VERIFIED_SOURCE sans source publiée vérifiée', () => {
    const knownStatuses = new Map<string, EditorialStatus>([
      ['res-pub', 'PUBLISHED'],
      ['res-draft', 'DRAFT'],
      ['res-review', 'IN_REVIEW'],
      ['res-susp', 'SUSPENDED'],
      ['res-arch', 'ARCHIVED'],
    ]);

    expect(
      isVerifiedPublishedCitation(
        {
          resourceId: 'res-pub',
          title: 'Hygiène des mains',
          version: '1.0.0',
          editorialStatus: 'PUBLISHED',
        },
        knownStatuses,
      ),
    ).toBe(true);

    for (const badStatus of ['DRAFT', 'IN_REVIEW', 'SUSPENDED', 'ARCHIVED'] as const) {
      expect(
        isVerifiedPublishedCitation({
          resourceId: 'res-any',
          title: 'Contenu non publié',
          version: '1.0.0',
          editorialStatus: badStatus,
        }),
      ).toBe(false);
    }

    const validResponse: AiQueryResponse = {
      status: 'ANSWERED',
      answerMarkdown: 'Selon la fiche publiée, la friction hydro-alcoolique dure 20 à 30 secondes.',
      citations: [
        {
          resourceId: 'res-pub',
          title: 'Hygiène des mains',
          sectionId: 'sec-1',
          sectionHeading: 'Technique de friction',
          version: '1.0.0',
          editorialStatus: 'PUBLISHED',
        },
      ],
      nonClinicalDisclaimer: true,
      generatedAt: NOW,
    };

    const validatedOk = validateAiRagResponse(validResponse, {
      knownResourceStatuses: knownStatuses,
      nowIso: NOW,
    });
    expect(validatedOk.status).toBe('ANSWERED');
    expect(validatedOk.citations).toHaveLength(1);

    // Sans aucune citation : retour obligatoire NO_VERIFIED_SOURCE
    const withoutCitation = validateAiRagResponse(
      {
        ...validResponse,
        citations: [],
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(withoutCitation.status).toBe('NO_VERIFIED_SOURCE');
    expect(withoutCitation.citations).toEqual([]);

    // Uniquement des citations DRAFT / SUSPENDED / ARCHIVED : retour obligatoire NO_VERIFIED_SOURCE
    const onlyUnpublishedCitations = validateAiRagResponse(
      {
        ...validResponse,
        citations: [
          {
            resourceId: 'res-draft',
            title: 'Brouillon',
            version: '0.1.0',
          },
          {
            resourceId: 'res-susp',
            title: 'Ressource suspendue',
            version: '1.0.0',
            editorialStatus: 'PUBLISHED',
          },
          {
            resourceId: 'res-arch',
            title: 'Ressource archivée',
            version: '1.0.0',
          },
        ],
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(onlyUnpublishedCitations.status).toBe('NO_VERIFIED_SOURCE');
    expect(onlyUnpublishedCitations.citations).toEqual([]);

    // Fuite de donnée patient dans la réponse IA bloquée
    const leakedOutput = validateAiRagResponse(
      {
        ...validResponse,
        answerMarkdown: 'Contacter le 0551 22 33 44.',
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(leakedOutput.status).toBe('REFUSED_PATIENT_DATA');
    expect(leakedOutput.answerMarkdown).toBeUndefined();
    expect(leakedOutput.citations).toEqual([]);

    // Mention non clinique manquante rejetée
    expect(() =>
      validateAiRagResponse({
        ...validResponse,
        nonClinicalDisclaimer: false as unknown as true,
      }),
    ).toThrowError(IspLearnError);

    // Réponse pédagogique générale (hors corpus validé) : autorisée sans citations, filtrée D-18
    const generalOk = validateAiRagResponse(
      {
        status: 'ANSWERED_GENERAL_PEDAGOGICAL',
        answerMarkdown:
          'La méthode **SBAR** structure la transmission infirmière en 4 étapes : Situation, Background, Assessment, Recommendation.',
        citations: [
          {
            resourceId: 'res-pub',
            title: 'Ne doit pas être conservée',
            version: '1.0.0',
          },
        ],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(generalOk.status).toBe('ANSWERED_GENERAL_PEDAGOGICAL');
    expect(generalOk.citations).toEqual([]);
    expect(generalOk.answerMarkdown).toContain('SBAR');

    const generalEmpty = validateAiRagResponse(
      {
        status: 'ANSWERED_GENERAL_PEDAGOGICAL',
        answerMarkdown: '   ',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(generalEmpty.status).toBe('NO_VERIFIED_SOURCE');

    const generalLeakedPii = validateAiRagResponse(
      {
        status: 'ANSWERED_GENERAL_PEDAGOGICAL',
        answerMarkdown: 'Contacter le 0551 22 33 44 pour plus de détails.',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
      { knownResourceStatuses: knownStatuses, nowIso: NOW },
    );
    expect(generalLeakedPii.status).toBe('REFUSED_PATIENT_DATA');
    expect(generalLeakedPii.answerMarkdown).toBeUndefined();
  });
});
