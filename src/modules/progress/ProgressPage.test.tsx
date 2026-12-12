import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { mapPublishedEditorialResource } from '../../core/infrastructure/remote/sync-published-catalog';

const progressPageSources = import.meta.glob<string>('./ProgressPage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-12T08:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  window.location.hash = '#/';
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('ProgressPage — Bilan imprimable / Export PDF & propriétés logiques C-10', () => {
  it('déclenche window.print(), affiche le disclaimer non certificatif FR/AR et respecte strictement C-10', async () => {
    const source = Object.values(progressPageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);
    expect(source).not.toMatch(
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|origin-left|origin-right)-/,
    );

    const db = new IspLearnDatabase(
      `isp-learn-progress-print-${Math.random().toString(36).slice(2, 10)}`,
    );
    activeDbs.push(db);
    const repos = createDexieRepositories(db);
    await repos.catalog.saveResource(
      mapPublishedEditorialResource(
        {
          id: 'res-print-1',
          canonical_slug: 'hygiene-mains-print',
          version: '1.0.0',
          kind: 'LESSON',
          status: 'PUBLISHED',
          title_fr: 'Hygiène des mains',
          title_ar: 'نظافة اليدين',
          summary_fr: 'Synthèse.',
          summary_ar: 'ملخص.',
          body_markdown_fr: 'Contenu.',
          body_markdown_ar: 'محتوى.',
          estimated_minutes: 10,
          published_at: NOW,
          updated_at: NOW,
        },
        NOW,
      ),
    );

    const service = createLocalApplicationService({
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });
    await service.markResourceStatus({ resourceId: 'res-print-1', action: 'COMPLETE' });

    const printSpy = vi.fn();
    Object.defineProperty(window, 'print', {
      configurable: true,
      value: printSpy,
    });

    window.location.hash = '#/plus/progression';
    render(<App service={service} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Progression locale' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Hygiène des mains')).toBeInTheDocument();
    expect(
      screen.getByText(/Synthèse informative d’auto-formation continue locale/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Imprimer / Exporter en PDF' }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await changeAppLanguage('ar');
    });

    expect(
      await screen.findByRole('button', { name: 'طباعة / تصدير PDF' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ملخص إرشادي للتكوين الذاتي المستمر المحلي/i),
    ).toBeInTheDocument();
  });
});
