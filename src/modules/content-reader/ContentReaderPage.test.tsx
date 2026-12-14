import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { buildLocalizedResourceContent, mapPublishedEditorialResource } from '../../core/infrastructure/remote/sync-published-catalog';
import { getCurrentIsoWeek } from '../../shared/utils/iso-week';

const readerPageSources = import.meta.glob<string>(
  ['./ContentReaderPage.tsx', './StructuredContentRenderer.tsx'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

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

      for (const [path, source] of Object.entries(readerPageSources)) {
        expect(source.length, `Source empty: ${path}`).toBeGreaterThan(0);
        expect(source, `Physical CSS class found in ${path}`).not.toMatch(
          /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|rounded-l|rounded-r|origin-left|origin-right)-/,
        );
      }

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

  it('affiche Résumé express · 60 s repliable (FR/AR) et le CTA Tester mes connaissances (lié ou repli express)', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-reader-p2-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);

    await repos.catalog.saveResource({
      id: 'res-linked',
      slug: 'prevention-ias',
      kind: 'LESSON',
      title: { fr: 'Prévention IAS', ar: 'الوقاية من العدوى' },
      summary: { fr: 'Résumé.' },
      learningObjectives: [{ fr: 'Appliquer les 5 indications OMS.' }],
      domainIds: ['dom-hygiene-prevention'],
      competencyIds: [],
      estimatedMinutes: 12,
      status: 'PUBLISHED',
      version: '1.1.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });

    await repos.catalog.saveResourceContent({
      resourceId: 'res-linked',
      version: '1.1.0',
      locale: 'fr',
      sections: [
        {
          id: 'sec-1',
          heading: 'Hygiène des mains',
          bodyMarkdown: [
            '> **Attention :** Ne jamais remplacer le lavage simple par des gants.',
            '',
            '> **À retenir :** Friction hydro-alcoolique 20 à 30 secondes.',
          ].join('\n'),
          order: 1,
        },
      ],
      references: [],
      keyTakeaways: [],
      locales: {
        ar: {
          sections: [
            {
              id: 'sec-ar-1',
              heading: 'نظافة اليدين',
              bodyMarkdown: [
                '> **تنبيه:** لا تعوض القفازات نظافة اليدين أبداً.',
                '',
                '> **للتذكر:** الفرك الكحولي من 20 إلى 30 ثانية.',
              ].join('\n'),
              order: 1,
            },
          ],
        },
      },
      updatedAt: NOW,
    });

    await repos.catalog.saveResource({
      id: 'res-unlinked',
      slug: 'constantes-vitales',
      kind: 'LESSON',
      title: { fr: 'Surveillance des constantes vitales' },
      summary: { fr: 'Paramètres vitaux.' },
      learningObjectives: [{ fr: 'Reconnaître les seuils d’alerte.' }],
      domainIds: ['dom-hygiene-prevention'],
      competencyIds: [],
      estimatedMinutes: 12,
      status: 'PUBLISHED',
      version: '1.1.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });

    await repos.catalog.saveResourceContent({
      resourceId: 'res-unlinked',
      version: '1.1.0',
      locale: 'fr',
      sections: [
        {
          id: 'sec-u1',
          heading: 'SpO2',
          bodyMarkdown: '> **Attention :** SpO2 < 90 % impose une alerte immédiate.',
          order: 1,
        },
      ],
      references: [],
      keyTakeaways: [],
      updatedAt: NOW,
    });

    await repos.catalog.saveAssessment({
      id: 'assess-linked-1',
      resourceId: 'res-linked',
      format: 'MCQ',
      title: { fr: 'QCM Prévention IAS', ar: 'اختبار الوقاية' },
      instructions: { fr: 'Choisissez la bonne réponse.' },
      passingScorePercent: 75,
      isCertifying: false,
      questions: [
        {
          id: 'q1',
          prompt: { fr: 'Durée de la FHA ?' },
          options: [
            { id: 'a', label: { fr: '20 à 30 secondes' } },
            { id: 'b', label: { fr: '5 secondes' } },
          ],
          correctOptionIds: ['a'],
          rationale: { fr: '20 à 30 secondes selon l’OMS.' },
        },
      ],
      status: 'PUBLISHED',
      version: '1.0.0',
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
      // 1. Leçon avec évaluation liée : Résumé express replié -> déplié FR + AR, puis CTA Tester mes connaissances
      window.location.hash = '#/lecteur/res-linked';
      render(<App service={service} />);

      const summaryToggle = await screen.findByRole('button', { name: /Résumé express · 60 s/i });
      expect(summaryToggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByText('2 points clés')).toBeInTheDocument();
      expect(screen.queryByText('Vigilance')).not.toBeInTheDocument();

      fireEvent.click(summaryToggle);
      expect(summaryToggle).toHaveAttribute('aria-expanded', 'true');
      const summaryPanel = document.getElementById('reader-express-summary-panel');
      expect(summaryPanel).not.toBeNull();
      expect(within(summaryPanel!).getByText('Vigilance')).toBeInTheDocument();
      expect(within(summaryPanel!).getByText('À retenir')).toBeInTheDocument();
      expect(
        within(summaryPanel!).getByText(
          'Ne jamais remplacer le lavage simple par des gants.',
        ),
      ).toBeInTheDocument();

      // Bascule AR (RTL) sur Résumé express
      await act(async () => {
        await changeAppLanguage('ar');
      });
      expect(document.documentElement.dir).toBe('rtl');
      expect(screen.getByRole('button', { name: /ملخص سريع · 60 ثانية/i })).toBeInTheDocument();
      const summaryPanelAr = document.getElementById('reader-express-summary-panel');
      expect(summaryPanelAr).not.toBeNull();
      expect(within(summaryPanelAr!).getByText('تنبيه ويقظة')).toBeInTheDocument();
      expect(
        within(summaryPanelAr!).getByText('لا تعوض القفازات نظافة اليدين أبداً.'),
      ).toBeInTheDocument();

      await act(async () => {
        await changeAppLanguage('fr');
      });

      // CTA Tester mes connaissances -> ouvre directement l'évaluation liée + Retour vers leçon
      const testCta = screen.getByRole('button', {
        name: /Tester mes connaissances sur cette leçon/i,
      });
      expect(testCta).toHaveTextContent('QCM · 1 question');
      fireEvent.click(testCta);

      expect(await screen.findByText('QCM Prévention IAS')).toBeInTheDocument();
      expect(window.location.hash).toBe('#/plus/evaluations?assessmentId=assess-linked-1');

      fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Prévention IAS' }),
      ).toBeInTheDocument();

      // 2. Leçon sans évaluation dédiée -> CTA de repli vers Révision express
      window.location.hash = '#/lecteur/res-unlinked';
      fireEvent(window, new HashChangeEvent('hashchange'));

      const expressCta = await screen.findByRole('button', {
        name: /Lancer une révision express \(3 questions\)/i,
      });
      fireEvent.click(expressCta);

      expect(await screen.findByText('Question 1 / 1')).toBeInTheDocument();
      expect(window.location.hash).toBe('#/plus/evaluations?mode=express');
    } finally {
      db.close();
      await db.delete();
    }
  });
});
