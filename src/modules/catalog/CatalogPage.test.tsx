import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import {
  HOSPITAL_SERVICES,
  createLocalApplicationService,
} from '../../core/application';
import type { LocalDataExportBundle } from '../../core/domain';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';

const catalogSources = import.meta.glob<string>(
  [
    './CatalogPage.tsx',
    '../../shared/ui/HospitalServiceFilter.tsx',
    '../../shared/ui/HospitalServiceSelector.tsx',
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
  it('n’utilise aucune classe directionnelle Tailwind physique dans CatalogPage et les sélecteurs', () => {
    const sources = Object.values(catalogSources);
    expect(sources).toHaveLength(3);
    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    for (const source of sources) {
      expect(source).not.toMatch(physicalDirectionalRegex);
    }
  });

  it('liste les 16 services hospitaliers et filtre proprement en FR puis en AR RTL', async () => {
    const service = await seedCatalogBundle();
    window.location.hash = '#/formations';
    render(<App service={service} />);

    const serviceSelect = await screen.findByLabelText('Service hospitalier');
    const options = within(serviceSelect).getAllByRole('option');
    expect(options).toHaveLength(1 + HOSPITAL_SERVICES.length);
    expect(options[1]).toHaveTextContent('Urgences Médico-Chirurgicales (UMC)');
    expect(options[16]).toHaveTextContent('Soins de Santé Primaires (EPSP)');

    expect(screen.getByText('Parcours Triage aux Urgences')).toBeInTheDocument();
    expect(screen.getByText('Lecture systématique ECG')).toBeInTheDocument();

    fireEvent.change(serviceSelect, { target: { value: 'dom-cardiologie' } });
    expect(screen.queryByText('Parcours Triage aux Urgences')).not.toBeInTheDocument();
    expect(screen.getByText('Lecture systématique ECG')).toBeInTheDocument();

    fireEvent.change(serviceSelect, { target: { value: 'dom-pediatrie' } });
    expect(
      screen.getByText('Aucun parcours ni ressource ne correspond à ce filtre.'),
    ).toBeInTheDocument();

    fireEvent.change(serviceSelect, { target: { value: 'ALL' } });
    expect(screen.getByText('Parcours Triage aux Urgences')).toBeInTheDocument();

    // Bascule en arabe (RTL)
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'التكوينات' }));
    const arSelect = await screen.findByLabelText('المصلحة الاستشفائية');
    const arOptions = within(arSelect).getAllByRole('option');
    expect(arOptions).toHaveLength(1 + HOSPITAL_SERVICES.length);
    expect(arOptions[1]).toHaveTextContent('الاستعجالات الطبية الجراحية');
    expect(arOptions[8]).toHaveTextContent('أمراض القلب');

    fireEvent.change(arSelect, { target: { value: 'dom-urgences' } });
    expect(await screen.findByText('مسار الفرز في الاستعجالات')).toBeInTheDocument();
    expect(screen.queryByText('القراءة المنهجية لتخطيط القلب')).not.toBeInTheDocument();
  });
});
