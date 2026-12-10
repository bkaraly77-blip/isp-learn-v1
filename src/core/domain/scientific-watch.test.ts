import { describe, expect, it } from 'vitest';
import {
  IspLearnError,
  assertSafeWatchCacheItem,
  assertValidWatchIngestionItem,
  extractWatchSourceNames,
  filterWatchItems,
  isVerifiableWatchSourceUrl,
  isWatchItemCacheable,
  isWatchItemWithdrawn,
  validateEditorialTransition,
  validateWatchIngestionItem,
  type WatchIngestionCandidate,
  type WatchItemCache,
} from './index';

const NOW = '2026-12-10T10:00:00.000Z';

function makeValidWatchCandidate(
  overrides: Partial<WatchIngestionCandidate> = {},
): WatchIngestionCandidate {
  return {
    title: {
      fr: 'Prévention des infections associées aux cathéters veineux périphériques',
      ar: 'الوقاية من العدوى المرتبطة بالقساطر الوريدية المحيطية',
    },
    summary: {
      fr: 'Synthèse documentaire des recommandations OMS 2024 pour l’asepsie lors de la pose et la surveillance.',
      ar: 'ملخص وثائقي لتوصيات منظمة الصحة العالمية 2024 حول التعقيم والمراقبة.',
    },
    sourceName: 'OMS — Organisation mondiale de la Santé',
    sourceUrl: 'https://www.who.int/publications/guidelines-catheter-2024',
    references: [
      {
        citation: 'WHO Guidelines for the prevention of bloodstream infections, 2024',
        url: 'https://www.who.int/publications/i/item/9789240093829',
      },
    ],
    publishedAt: '2026-12-01T08:00:00.000Z',
    domainIds: ['dom-hygiene'],
    status: 'DRAFT',
    actorType: 'N8N_AUTOMATION',
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
    ...overrides,
  };
}

function makeCachedWatchItem(overrides: Partial<WatchItemCache> = {}): WatchItemCache {
  return {
    id: 'watch-1',
    title: {
      fr: 'Hygiène des mains : mise à jour documentaire OMS',
      ar: 'نظافة اليدين: تحديث وثائقي لمنظمة الصحة العالمية',
    },
    summary: {
      fr: 'Rappel des cinq moments et des critères de friction hydro-alcoolique.',
      ar: 'تذكير باللحظات الخمس ومعايير الفرك الكحولي.',
    },
    sourceName: 'OMS',
    sourceUrl: 'https://www.who.int/campaigns/world-hand-hygiene-day',
    publishedAt: '2026-12-05T09:00:00.000Z',
    domainIds: ['dom-hygiene'],
    status: 'PUBLISHED',
    reviewedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
    cachedAt: NOW,
    ...overrides,
  };
}

describe('Veille scientifique Domain — Garde-fous BR-11, D-02 & D-18/BR-15', () => {
  it('autorise N8N_AUTOMATION uniquement sur DRAFT et IN_REVIEW sans revue humaine (BR-11)', () => {
    expect(validateWatchIngestionItem(makeValidWatchCandidate({ status: 'DRAFT' })).valid).toBe(true);
    expect(validateWatchIngestionItem(makeValidWatchCandidate({ status: 'IN_REVIEW' })).valid).toBe(
      true,
    );

    const draftToReview = validateEditorialTransition({
      from: 'DRAFT',
      to: 'IN_REVIEW',
      actorType: 'N8N_AUTOMATION',
    });
    expect(draftToReview.ok).toBe(true);

    for (const forbiddenStatus of [
      'READY_FOR_PUBLICATION',
      'PUBLISHED',
      'UPDATE_NEEDED',
      'SUSPENDED',
      'ARCHIVED',
    ] as const) {
      const result = validateWatchIngestionItem(
        makeValidWatchCandidate({ status: forbiddenStatus }),
      );
      expect(result.valid).toBe(false);
      expect(result.issues.some((i) => i.code === 'INVALID_EDITORIAL_TRANSITION')).toBe(true);

      const transition = validateEditorialTransition({
        from: 'IN_REVIEW',
        to: forbiddenStatus,
        actorType: 'N8N_AUTOMATION',
      });
      expect(transition.ok).toBe(false);
    }

    const withHumanReviewer = validateWatchIngestionItem(
      makeValidWatchCandidate({
        status: 'IN_REVIEW',
        scientificReviewerId: 'rev-1',
        reviewedAt: NOW,
      }),
    );
    expect(withHumanReviewer.valid).toBe(false);
    expect(withHumanReviewer.issues[0]?.code).toBe('INVALID_EDITORIAL_TRANSITION');
  });

  it('impose nonClinicalDisclaimer = true (D-02) et des sources HTTPS vérifiables', () => {
    expect(isVerifiableWatchSourceUrl('https://www.who.int/news')).toBe(true);
    expect(isVerifiableWatchSourceUrl('http://www.who.int/news')).toBe(false);
    expect(isVerifiableWatchSourceUrl('javascript:alert(1)')).toBe(false);
    expect(isVerifiableWatchSourceUrl('https://localhost')).toBe(false);

    const missingDisclaimer = validateWatchIngestionItem(
      makeValidWatchCandidate({ nonClinicalDisclaimer: false }),
    );
    expect(missingDisclaimer.valid).toBe(false);
    expect(missingDisclaimer.issues[0]?.code).toBe('NON_CLINICAL_VIOLATION');

    const badUrl = validateWatchIngestionItem(
      makeValidWatchCandidate({ sourceUrl: 'http://insecure.example.com/item' }),
    );
    expect(badUrl.valid).toBe(false);
    expect(badUrl.issues[0]?.code).toBe('VALIDATION_ERROR');
  });

  it('bloque toute donnée patient réelle (D-18 / BR-15) dans les champs texte et références', () => {
    const withNin = validateWatchIngestionItem(
      makeValidWatchCandidate({
        summary: {
          fr: 'Cas observé sur le NIN 199001001234567890 lors de la garde.',
        },
      }),
    );
    expect(withNin.valid).toBe(false);
    expect(withNin.issues.some((i) => i.code === 'PATIENT_DATA_DETECTED')).toBe(true);

    const withPhoneInAr = validateWatchIngestionItem(
      makeValidWatchCandidate({
        title: {
          fr: 'Note de veille',
          ar: 'رقم المريض 0550123456 للمتابعة',
        },
      }),
    );
    expect(withPhoneInAr.valid).toBe(false);
    expect(withPhoneInAr.issues.some((i) => i.code === 'PATIENT_DATA_DETECTED')).toBe(true);

    expect(() =>
      assertValidWatchIngestionItem(
        makeValidWatchCandidate({
          containsRealPatientData: true,
        }),
      ),
    ).toThrowError(IspLearnError);

    expect(() =>
      assertSafeWatchCacheItem(
        makeCachedWatchItem({
          summary: { fr: 'Dossier patient CNAS 12345678 à vérifier.' },
        }),
      ),
    ).toThrowError(IspLearnError);
  });

  it('filtre et trie le cache uniquement sur les fiches PUBLISHED sans modifier le statut retiré', () => {
    expect(isWatchItemCacheable('PUBLISHED')).toBe(true);
    expect(isWatchItemCacheable('DRAFT')).toBe(false);
    expect(isWatchItemCacheable('SUSPENDED')).toBe(false);
    expect(isWatchItemWithdrawn('SUSPENDED')).toBe(true);
    expect(isWatchItemWithdrawn('ARCHIVED')).toBe(true);
    expect(isWatchItemWithdrawn('PUBLISHED')).toBe(false);

    const items: WatchItemCache[] = [
      makeCachedWatchItem({
        id: 'w-old',
        title: {
          fr: 'Prise en charge des urgences',
          ar: 'التكفل بالحالات الاستعجالية',
        },
        summary: {
          fr: 'Synthèse documentaire sur les soins urgents.',
          ar: 'ملخص وثائقي حول الرعاية الاستعجالية.',
        },
        sourceName: 'MSP Algérie',
        publishedAt: '2026-11-01T08:00:00.000Z',
        domainIds: ['dom-urgence'],
      }),
      makeCachedWatchItem({
        id: 'w-new',
        sourceName: 'OMS',
        publishedAt: '2026-12-08T08:00:00.000Z',
        domainIds: ['dom-hygiene'],
      }),
      makeCachedWatchItem({
        id: 'w-suspended',
        sourceName: 'Revue X',
        status: 'SUSPENDED',
        publishedAt: '2026-12-09T08:00:00.000Z',
      }),
    ];

    expect(extractWatchSourceNames(items)).toEqual(['MSP Algérie', 'OMS']);

    const allPublished = filterWatchItems(items);
    expect(allPublished.map((i) => i.id)).toEqual(['w-new', 'w-old']);

    const byDomain = filterWatchItems(items, { domainId: 'dom-urgence' });
    expect(byDomain.map((i) => i.id)).toEqual(['w-old']);

    const bySource = filterWatchItems(items, { sourceName: 'OMS' });
    expect(bySource.map((i) => i.id)).toEqual(['w-new']);

    const byArabicQuery = filterWatchItems(items, { query: 'نظافة' });
    expect(byArabicQuery.map((i) => i.id)).toEqual(['w-new']);
  });
});
