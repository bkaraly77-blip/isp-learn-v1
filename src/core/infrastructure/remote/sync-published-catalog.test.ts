import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveLocalizedResourceContent } from '../../../shared/utils/localized-text';
import { IspLearnDatabase } from '../database';
import { resourceContentSchema } from '../schemas';
import {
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
});
