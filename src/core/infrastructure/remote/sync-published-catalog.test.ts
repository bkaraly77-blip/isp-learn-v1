import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveLocalizedResourceContent } from '../../../shared/utils/localized-text';
import { IspLearnDatabase } from '../database';
import { resourceContentSchema } from '../schemas';
import {
  applyPublishedCatalogSnapshotToLocalDb,
  buildLocalizedResourceContent,
  mapPublishedEditorialResource,
  type PublishedEditorialRow,
} from './sync-published-catalog';

const NOW = '2026-12-12T08:00:00.000Z';

let activeDbs: IspLearnDatabase[] = [];

afterEach(async () => {
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

function makeRow(overrides: Partial<PublishedEditorialRow> = {}): PublishedEditorialRow {
  return {
    id: '5b1cc03e-c5fd-4200-a7b1-20690dce103a',
    canonical_slug: 'prevention-infections-nosocomiales',
    version: '1.0.0',
    kind: 'LESSON',
    status: 'PUBLISHED',
    title_fr: 'Prévention des infections nosocomiales',
    title_ar: 'الوقاية من العدوى المرتبطة بالرعاية الصحية',
    summary_fr: 'Guide complet en français.',
    summary_ar: 'دليل شامل بالعربية.',
    body_markdown_fr: '# Prévention des Infections Nosocomiales\n\nContenu en français.',
    body_markdown_ar: '# الوقاية من العدوى\n\nمحتوى باللغة العربية.',
    learning_objectives: [],
    domain_ids: ['dom-hygiene-prevention'],
    competency_ids: [],
    estimated_minutes: 15,
    published_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

describe('sync-published-catalog — préservation bilingue FR/AR', () => {
  it('conserve les contenus FR et AR dans un unique enregistrement ResourceContent valide sans écrasement de clé primaire', async () => {
    const row = makeRow();
    const content = buildLocalizedResourceContent(row, NOW);

    expect(() => resourceContentSchema.parse(content)).not.toThrow();
    expect(content.locale).toBe('fr');
    expect(content.sections[0]?.bodyMarkdown).toContain('Contenu en français');
    expect(content.locales?.fr?.sections[0]?.heading).toBe(
      'Prévention des infections nosocomiales',
    );
    expect(content.locales?.fr?.sections[0]?.bodyMarkdown).toContain('Contenu en français');
    expect(content.locales?.ar?.sections[0]?.heading).toBe(
      'الوقاية من العدوى المرتبطة بالرعاية الصحية',
    );
    expect(content.locales?.ar?.sections[0]?.bodyMarkdown).toContain('محتوى باللغة العربية');

    const db = new IspLearnDatabase(
      `isp-learn-sync-cat-${Math.random().toString(36).slice(2, 10)}`,
    );
    activeDbs.push(db);
    await db.resource_contents.bulkPut([content]);

    const stored = await db.resource_contents.get(row.id);
    expect(stored).toBeDefined();
    expect(resolveLocalizedResourceContent(stored!, 'fr').sections[0]?.bodyMarkdown).toContain(
      'Contenu en français',
    );
    expect(resolveLocalizedResourceContent(stored!, 'fr-FR').sections[0]?.heading).toBe(
      'Prévention des infections nosocomiales',
    );
    expect(resolveLocalizedResourceContent(stored!, 'ar').sections[0]?.bodyMarkdown).toContain(
      'محتوى باللغة العربية',
    );
    expect(resolveLocalizedResourceContent(stored!, 'ar-DZ').sections[0]?.heading).toBe(
      'الوقاية من العدوى المرتبطة بالرعاية الصحية',
    );
  });

  it('gère les ressources FR uniquement, AR uniquement et sans corps markdown', () => {
    const frOnly = buildLocalizedResourceContent(
      makeRow({ id: 'res-fr-only', body_markdown_ar: null }),
      NOW,
    );
    expect(frOnly.locale).toBe('fr');
    expect(frOnly.locales?.fr?.sections).toHaveLength(1);
    expect(frOnly.locales?.ar).toBeUndefined();
    expect(resolveLocalizedResourceContent(frOnly, 'ar').sections[0]?.bodyMarkdown).toContain(
      'Contenu en français',
    );

    const arOnly = buildLocalizedResourceContent(
      makeRow({ id: 'res-ar-only', body_markdown_fr: null }),
      NOW,
    );
    expect(arOnly.locale).toBe('ar');
    expect(arOnly.locales?.fr).toBeUndefined();
    expect(arOnly.locales?.ar?.sections).toHaveLength(1);
    expect(resolveLocalizedResourceContent(arOnly, 'fr').sections[0]?.bodyMarkdown).toContain(
      'محتوى باللغة العربية',
    );

    const emptyBodies = buildLocalizedResourceContent(
      makeRow({ id: 'res-empty', body_markdown_fr: null, body_markdown_ar: '   ' }),
      NOW,
    );
    expect(emptyBodies.sections).toEqual([]);
    expect(emptyBodies.locales).toBeUndefined();
    expect(() => resourceContentSchema.parse(emptyBodies)).not.toThrow();
  });

  it('préserve le statut UPDATE_NEEDED et omet les champs *_ar vides ou nuls', () => {
    const resource = mapPublishedEditorialResource(
      makeRow({
        status: 'UPDATE_NEEDED',
        title_ar: null,
        summary_ar: '   ',
      }),
      NOW,
    );

    expect(resource.status).toBe('UPDATE_NEEDED');
    expect(resource.title).toEqual({ fr: 'Prévention des infections nosocomiales' });
    expect(resource.summary).toEqual({ fr: 'Guide complet en français.' });
  });

  it('purge les ressources et évaluations archivées du cache IndexedDB lors de la synchro sans toucher aux données apprenant', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-sync-prune-${Math.random().toString(36).slice(2, 10)}`,
    );
    activeDbs.push(db);

    const archivedTestRow = makeRow({
      id: '1e5a52cd-fc29-4be0-bbe6-cdc68357fcc6',
      canonical_slug: 'test-hygiene-mains',
      title_fr: 'Hygiène des mains (Test)',
      title_ar: 'نظافة اليدين (تجريبي)',
      body_markdown_fr: null,
      body_markdown_ar: null,
    });
    const publishedRow = makeRow();

    await db.resources_catalog.bulkPut([
      mapPublishedEditorialResource(archivedTestRow, NOW),
      mapPublishedEditorialResource(publishedRow, NOW),
    ]);
    await db.resource_contents.bulkPut([
      buildLocalizedResourceContent(archivedTestRow, NOW),
      buildLocalizedResourceContent(publishedRow, NOW),
    ]);
    await db.assessments_catalog.bulkPut([
      {
        id: 'assess-hygiene-mains-1',
        resourceId: archivedTestRow.id,
        format: 'MCQ',
        title: { fr: 'Auto-évaluation : Hygiène des mains' },
        instructions: { fr: 'Choisissez la bonne réponse.' },
        passingScorePercent: 70,
        isCertifying: false,
        questions: [],
        status: 'PUBLISHED',
        version: '1.0.0',
        updatedAt: NOW,
      },
      {
        id: 'assess-prevention-infections-nosocomiales-1',
        resourceId: publishedRow.id,
        format: 'MCQ',
        title: { fr: 'Évaluation : Prévention des infections nosocomiales' },
        instructions: { fr: 'Choisissez la bonne réponse.' },
        passingScorePercent: 70,
        isCertifying: false,
        questions: [],
        status: 'PUBLISHED',
        version: '1.0.0',
        updatedAt: NOW,
      },
    ]);
    await db.favorites_and_plans.put({
      id: 'fav-1',
      entryType: 'FAVORITE',
      resourceId: publishedRow.id,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await applyPublishedCatalogSnapshotToLocalDb(db, {
      taxonomyNodes: null,
      learningPaths: null,
      resources: [mapPublishedEditorialResource(publishedRow, NOW)],
      contents: [buildLocalizedResourceContent(publishedRow, NOW)],
      assessments: [
        {
          id: 'assess-prevention-infections-nosocomiales-1',
          resourceId: publishedRow.id,
          format: 'MCQ',
          title: { fr: 'Évaluation : Prévention des infections nosocomiales' },
          instructions: { fr: 'Choisissez la bonne réponse.' },
          passingScorePercent: 70,
          isCertifying: false,
          questions: [],
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
      ],
    });

    await expect(db.resources_catalog.get(archivedTestRow.id)).resolves.toBeUndefined();
    await expect(db.resource_contents.get(archivedTestRow.id)).resolves.toBeUndefined();
    await expect(db.assessments_catalog.get('assess-hygiene-mains-1')).resolves.toBeUndefined();
    await expect(db.resources_catalog.get(publishedRow.id)).resolves.toBeDefined();
    await expect(
      db.assessments_catalog.get('assess-prevention-infections-nosocomiales-1'),
    ).resolves.toBeDefined();
    await expect(db.favorites_and_plans.get('fav-1')).resolves.toBeDefined();
  });
});
