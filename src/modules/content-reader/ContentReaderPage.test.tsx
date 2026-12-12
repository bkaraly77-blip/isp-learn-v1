import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { buildLocalizedResourceContent, mapPublishedEditorialResource } from '../../core/infrastructure/remote/sync-published-catalog';

const NOW = '2026-12-12T08:00:00.000Z';

describe('ContentReaderPage — bascule de langue FR / AR sur ressource publiée', () => {
  it('affiche le contenu en français en mode FR, bascule en arabe en mode AR, puis revient en français', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-reader-i18n-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);

    const row = {
      id: 'res-bilingual-1',
      canonical_slug: 'prevention-infections-nosocomiales',
      version: '1.0.0',
      kind: 'LESSON' as const,
      status: 'PUBLISHED' as const,
      title_fr: 'Prévention des infections nosocomiales',
      title_ar: 'الوقاية من العدوى المرتبطة بالرعاية الصحية',
      summary_fr: 'Guide complet en français.',
      summary_ar: 'دليل شامل بالعربية.',
      body_markdown_fr: 'Contenu détaillé en français sur la prévention.',
      body_markdown_ar: 'محتوى تفصيلي باللغة العربية حول الوقاية.',
      learning_objectives: [],
      domain_ids: [],
      competency_ids: [],
      estimated_minutes: 15,
      published_at: NOW,
      updated_at: NOW,
    };

    await repos.catalog.saveResource(mapPublishedEditorialResource(row, NOW));
    await repos.catalog.saveResourceContent(buildLocalizedResourceContent(row, NOW));

    const service = createLocalApplicationService({
      appMetadata: repos.appMetadata,
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });

    try {
      render(<App service={service} />);

      const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
      fireEvent.click(within(mobileNav).getByRole('link', { name: 'Formations' }));

      expect(
        await screen.findByText('Prévention des infections nosocomiales'),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: /Prévention des infections nosocomiales/i }),
      );

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Prévention des infections nosocomiales',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Contenu détaillé en français sur la prévention.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('محتوى تفصيلي باللغة العربية حول الوقاية.'),
      ).not.toBeInTheDocument();

      await act(async () => {
        await changeAppLanguage('ar');
      });

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'الوقاية من العدوى المرتبطة بالرعاية الصحية',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('محتوى تفصيلي باللغة العربية حول الوقاية.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Contenu détaillé en français sur la prévention.'),
      ).not.toBeInTheDocument();

      await act(async () => {
        await changeAppLanguage('fr');
      });

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Prévention des infections nosocomiales',
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Contenu détaillé en français sur la prévention.'),
      ).toBeInTheDocument();
    } finally {
      db.close();
      await db.delete();
    }
  });
});
