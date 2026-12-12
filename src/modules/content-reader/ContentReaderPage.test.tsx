import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { buildLocalizedResourceContent, mapPublishedEditorialResource } from '../../core/infrastructure/remote/sync-published-catalog';
import { getCurrentIsoWeek } from '../../shared/utils/iso-week';

const readerPageSources = import.meta.glob<string>('./ContentReaderPage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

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
        screen.getByText('Validé · Double relecture humaine'),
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
        screen.getByText('معتمد · مراجعة بشرية مزدوجة'),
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
        screen.getByText('Validé · Double relecture humaine'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Contenu détaillé en français sur la prévention.'),
      ).toBeInTheDocument();
    } finally {
      db.close();
      await db.delete();
    }
  });

  it('gère la barre d’outils collante, A-/A/A+ (localStorage), le sommaire, les signets BR-04, les callouts et le tiroir Notes', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-reader-p3-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);

    await repos.catalog.saveResource({
      id: 'res-p3',
      slug: 'soins-aseptiques',
      kind: 'LESSON',
      title: { fr: 'Soins aseptiques', ar: 'الرعاية المعقمة' },
      summary: { fr: 'Protocole de formation continue.' },
      learningObjectives: [{ fr: 'Maîtriser les étapes.' }],
      domainIds: [],
      competencyIds: [],
      estimatedMinutes: 15,
      status: 'PUBLISHED',
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });

    await repos.catalog.saveResourceContent({
      resourceId: 'res-p3',
      version: '1.0.0',
      locale: 'fr',
      sections: [
        {
          id: 'sec-1',
          heading: 'Préparation du matériel',
          bodyMarkdown: [
            '> Attention : vérifier la date de péremption avant ouverture.',
            '',
            '> À retenir : hygiène des mains préalable.',
            '',
            '| Étape | Action |',
            '| --- | --- |',
            '| 1 | Préparer le plateau |',
          ].join('\n'),
          order: 1,
        },
        {
          id: 'sec-2',
          heading: 'Réalisation du soin',
          bodyMarkdown: 'Maintenir le champ stérile durant toute la procédure.',
          order: 2,
        },
      ],
      references: [],
      keyTakeaways: ['Toujours respecter l’asepsie progressive.'],
      updatedAt: NOW,
    });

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
      window.location.hash = '#/lecteur/res-p3';
      render(<App service={service} />);

      const firstHeading = await screen.findByRole('heading', {
        level: 3,
        name: 'Préparation du matériel',
      });
      expect(firstHeading).toHaveClass('scroll-mt-36');

      // Aucune écriture localStorage par défaut au montage
      expect(window.localStorage.getItem('isp-learn:reader-font-size')).toBeNull();

      // Bascule A+ puis A− avec persistance localStorage
      fireEvent.click(screen.getByRole('button', { name: 'Agrandir la taille du texte' }));
      expect(window.localStorage.getItem('isp-learn:reader-font-size')).toBe('lg');
      expect(
        screen.getByText('Maintenir le champ stérile durant toute la procédure.').parentElement,
      ).toHaveClass('text-lg');

      // Sommaire popover
      fireEvent.click(screen.getByRole('button', { name: /Sommaire/i }));
      expect(screen.getByRole('navigation', { name: 'Sommaire de la ressource' })).toBeInTheDocument();

      // Signet de section + séparation stricte BR-04
      const bookmarkButtons = screen.getAllByRole('button', {
        name: 'Placer le repère sur cette section',
      });
      fireEvent.click(bookmarkButtons[0]!);
      expect(await screen.findByText(/Repère enregistré : 50% \(sec-1\)/i)).toBeInTheDocument();
      expect(bookmarkButtons[0]).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(/Non commencé \(0%\)/i)).toBeInTheDocument();

      // Callouts & tableau
      expect(screen.getByRole('region', { name: 'Tableau défilable horizontalement' })).toBeInTheDocument();
      expect(screen.getByText(/vérifier la date de péremption/i)).toBeInTheDocument();
      expect(screen.getByText(/hygiène des mains préalable/i)).toBeInTheDocument();

      // Tiroir Notes : création, édition inline, suppression + blocage D-18
      fireEvent.click(screen.getByRole('button', { name: /Notes \(0\)/i }));
      const noteInput = await screen.findByLabelText('Nouvelle note personnelle');
      fireEvent.change(noteInput, { target: { value: 'Mémo initial' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la note' }));
      expect(await screen.findByText('Note personnelle enregistrée localement.')).toBeInTheDocument();
      expect(await screen.findByRole('button', { name: 'Modifier la note' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Modifier la note' }));
      const editTextarea = screen.getByRole('textbox', { name: 'Modifier la note' });
      fireEvent.change(editTextarea, { target: { value: 'Mémo révisé anonymisé' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect(await screen.findByText('Note personnelle mise à jour.')).toBeInTheDocument();
      expect(await screen.findByText('Mémo révisé anonymisé')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Supprimer la note' }));
      expect(await screen.findByText('Aucune note enregistrée pour cette ressource.')).toBeInTheDocument();

      // Barre de progression fine 2px (h-0.5) & propriétés logiques strictes C-10
      const progressBar = screen.getByRole('progressbar', { name: 'Avancement de lecture' });
      expect(progressBar).toHaveClass('h-0.5');

      const readerSource = Object.values(readerPageSources)[0] ?? '';
      expect(readerSource.length).toBeGreaterThan(0);
      expect(readerSource).not.toMatch(
        /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|origin-left|origin-right)-/,
      );

      // Planifier cette semaine en 1 tap sans doublon
      fireEvent.click(screen.getByRole('button', { name: 'Planifier cette semaine' }));
      expect(await screen.findByText('Ajouté à votre plan hebdomadaire.')).toBeInTheDocument();
      expect(
        await screen.findByRole('button', { name: 'Planifié cette semaine' }),
      ).toBeInTheDocument();

      const weeklyBeforeNav = await service.getWeeklyPlanOverview(getCurrentIsoWeek());
      expect(weeklyBeforeNav.items).toHaveLength(1);
      expect(weeklyBeforeNav.items[0]?.resourceId).toBe('res-p3');

      fireEvent.click(screen.getByRole('button', { name: 'Planifié cette semaine' }));
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Plan hebdomadaire' }),
      ).toBeInTheDocument();
    } finally {
      db.close();
      await db.delete();
    }
  });
});
