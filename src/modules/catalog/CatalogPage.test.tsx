import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import type { LocalDataExportBundle } from '../../core/domain';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';

const catalogSources = import.meta.glob<string>(
  [
    './CatalogPage.tsx',
    '../home/HomePage.tsx',
    '../../shared/ui/AppShell.tsx',
    '../../shared/ui/HospitalServiceFilter.tsx',
    '../../shared/ui/HospitalServiceSelector.tsx',
    '../../shared/ui/hospital-service-icons.ts',
  ],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const NOW = '2026-12-12T08:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

async function seedCatalogBundle(): Promise<ReturnType<typeof createLocalApplicationService>> {
  const db = new IspLearnDatabase(
    `isp-learn-catalog-services-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  const repos = createDexieRepositories(db);
  const service = createLocalApplicationService({
    preferences: repos.preferences,
    catalog: repos.catalog,
    progress: repos.progress,
    personalWorkspace: repos.personalWorkspace,
    backup: repos.backup,
    serializer: repos.serializer,
  });

  const bundle: LocalDataExportBundle = {
    schemaVersion: 1,
    appName: 'ISP-Learn',
    milestone: 'J1',
    exportedAt: NOW,
    nonClinicalNotice:
      'ISP-Learn est exclusivement une plateforme de formation continue et documentaire.',
    data: {
      app_metadata: [],
      user_preferences: [],
      taxonomy_catalog: [],
      learning_paths: [
        {
          id: 'path-umc',
          slug: 'parcours-triage-umc',
          title: {
            fr: 'Parcours Triage aux Urgences',
            ar: 'مسار الفرز في الاستعجالات',
          },
          summary: {
            fr: 'Accueil et évaluation initiale aux UMC.',
            ar: 'الاستقبال والتقييم الأولي في الاستعجالات.',
          },
          learningObjectives: [{ fr: 'Maîtriser le triage.', ar: 'إتقان الفرز.' }],
          completionCriteria: { minRequiredResourceRatio: 1 },
          domainIds: ['dom-urgences'],
          competencyIds: [],
          items: [{ resourceId: 'res-umc-1', order: 1, requirement: 'REQUIRED' }],
          estimatedMinutes: 25,
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
      ],
      resources_catalog: [
        {
          id: 'res-umc-1',
          slug: 'triage-umc',
          kind: 'PROCEDURE',
          title: {
            fr: 'Protocole de triage UMC',
            ar: 'بروتوكول الفرز الاستعجالي',
          },
          summary: {
            fr: 'Repères de priorisation aux urgences.',
            ar: 'معالم تحديد الأولويات في الاستعجالات.',
          },
          learningObjectives: [{ fr: 'Prioriser.', ar: 'تحديد الأولويات.' }],
          domainIds: ['dom-urgences'],
          competencyIds: [],
          estimatedMinutes: 15,
          status: 'PUBLISHED',
          version: '1.0.0',
          publishedAt: NOW,
          updatedAt: NOW,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
        },
        {
          id: 'res-cardio-1',
          slug: 'surveillance-ecg',
          kind: 'LESSON',
          title: {
            fr: 'Lecture systématique ECG',
            ar: 'القراءة المنهجية لتخطيط القلب',
          },
          summary: {
            fr: 'Repères infirmiers en cardiologie.',
            ar: 'معالم تمريضية في أمراض القلب.',
          },
          learningObjectives: [{ fr: 'Identifier le rythme.', ar: 'تحديد النظم.' }],
          domainIds: ['dom-cardiologie'],
          competencyIds: [],
          estimatedMinutes: 20,
          status: 'PUBLISHED',
          version: '1.0.0',
          publishedAt: NOW,
          updatedAt: NOW,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
        },
      ],
      resource_contents: [],
      assessments_catalog: [],
      reading_positions: [],
      learning_events: [],
      progress_projections: [],
      assessment_attempts: [],
      favorites_and_plans: [],
      watch_items_cache: [],
      sync_outbox_meta: [],
    },
  };

  await service.importBackupJson(JSON.stringify(bundle), 'REPLACE');
  return service;
}

afterEach(async () => {
  window.location.hash = '#/';
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('CatalogPage — Filtrage par Services hospitaliers (FR/AR RTL)', () => {
  it('n’utilise aucune classe directionnelle Tailwind physique dans CatalogPage, HomePage, AppShell et les sélecteurs', () => {
    const sources = Object.values(catalogSources);
    expect(sources).toHaveLength(6);
    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    for (const source of sources) {
      expect(source).not.toMatch(physicalDirectionalRegex);
    }
  });

  it('liste les 16 services hospitaliers via la barre unifiée + modale et filtre proprement en FR puis en AR RTL', async () => {
    const service = await seedCatalogBundle();
    window.location.hash = '#/formations';
    render(<App service={service} />);

    const serviceGroup = await screen.findByRole('group', { name: 'Service hospitalier' });
    expect(
      within(serviceGroup).getByRole('button', { name: /Urgences Médico-Chirurgicales/i }),
    ).toBeInTheDocument();
    expect(
      within(serviceGroup).getByRole('button', { name: /Cardiologie/i }),
    ).toBeInTheDocument();

    expect(screen.getByText('Parcours Triage aux Urgences')).toBeInTheDocument();
    expect(screen.getByText('Lecture systématique ECG')).toBeInTheDocument();

    // Filtrage via pilule horizontale
    fireEvent.click(within(serviceGroup).getByRole('button', { name: /Cardiologie/i }));
    expect(screen.queryByText('Parcours Triage aux Urgences')).not.toBeInTheDocument();
    expect(screen.getByText('Lecture systématique ECG')).toBeInTheDocument();

    // Ouverture de la modale "Tous les services (16)"
    fireEvent.click(within(serviceGroup).getByRole('button', { name: 'Tous les services (16)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tous les services hospitaliers' });
    expect(
      within(dialog).getByRole('button', { name: /^Urgences Médico-Chirurgicales/i }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: /^Soins de Santé Primaires/i }),
    ).toBeInTheDocument();

    // Sélection d'un service vide depuis la modale
    fireEvent.click(within(dialog).getByRole('button', { name: /^Pédiatrie & Néonatologie/i }));
    expect(
      screen.getByText('Aucun parcours ni ressource ne correspond à ce filtre.'),
    ).toBeInTheDocument();

    // Réinitialisation via "Tous"
    fireEvent.click(within(serviceGroup).getByRole('button', { name: /^Tous\d*$/i }));
    expect(screen.getByText('Parcours Triage aux Urgences')).toBeInTheDocument();

    // Accordéon sur la carte parcours
    const toggleLessonsBtn = screen.getByRole('button', { name: 'Masquer les leçons' });
    expect(toggleLessonsBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggleLessonsBtn);
    expect(screen.queryByText('Protocole de triage UMC')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les leçons (1)' }));
    expect(screen.getByText('Protocole de triage UMC')).toBeInTheDocument();

    // Bascule en arabe (RTL)
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'التكوينات' }));
    const arGroup = await screen.findByRole('group', { name: 'المصلحة الاستشفائية' });
    fireEvent.click(within(arGroup).getByRole('button', { name: 'كل المصالح (16)' }));
    const arDialog = await screen.findByRole('dialog', { name: 'كل المصالح الاستشفائية' });
    expect(
      within(arDialog).getByRole('button', { name: /^الاستعجالات الطبية الجراحية/i }),
    ).toBeInTheDocument();
    expect(within(arDialog).getByRole('button', { name: /^أمراض القلب/i })).toBeInTheDocument();

    fireEvent.click(
      within(arDialog).getByRole('button', { name: /^الاستعجالات الطبية الجراحية/i }),
    );
    expect(await screen.findByText('مسار الفرز في الاستعجالات')).toBeInTheDocument();
    expect(screen.queryByText('القراءة المنهجية لتخطيط القلب')).not.toBeInTheDocument();
  });
});
