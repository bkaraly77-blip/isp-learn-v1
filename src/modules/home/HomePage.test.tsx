import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import type { LocalDataExportBundle } from '../../core/domain';
import { changeAppLanguage } from '../../core/i18n';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';
import { PINNED_SERVICE_STORAGE_KEY } from '../../shared/hooks/usePinnedHospitalService';
import { ONBOARDING_DISMISSED_STORAGE_KEY } from './HomePage';

const homePageSources = import.meta.glob<string>('./HomePage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-12T08:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

async function seedHomeBundle(): Promise<ReturnType<typeof createLocalApplicationService>> {
  const db = new IspLearnDatabase(
    `isp-learn-home-${Math.random().toString(36).slice(2, 10)}`,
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
          title: { fr: 'Parcours Triage UMC', ar: 'مسار الفرز الاستعجالي' },
          summary: { fr: 'Accueil et évaluation initiale.', ar: 'الاستقبال والتقييم.' },
          learningObjectives: [{ fr: 'Maîtriser le triage.' }],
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
          slug: 'protocole-triage-umc',
          kind: 'PROCEDURE',
          title: { fr: 'Protocole de triage UMC', ar: 'بروتوكول الفرز الاستعجالي' },
          summary: { fr: 'Repères de priorisation aux urgences.' },
          learningObjectives: [{ fr: 'Prioriser les situations.' }],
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
          title: { fr: 'Lecture systématique ECG', ar: 'القراءة المنهجية لتخطيط القلب' },
          summary: { fr: 'Repères ECG infirmiers.' },
          learningObjectives: [{ fr: 'Lire un tracé.' }],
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

describe('HomePage — Tableau de bord infirmier actionnable (Phase 2)', () => {
  it('affiche la carte de démarrage rapide puis la carte Reprendre ma lecture après début de lecture', async () => {
    const service = await seedHomeBundle();
    render(<App service={service} />);

    // Aucune ressource commencée -> carte d'accueil calme
    expect(await screen.findByText('Prêt à apprendre')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explorer les formations' })).toBeInTheDocument();

    // Démarrer une ressource et enregistrer un repère de lecture
    await act(async () => {
      await service.markResourceStatus({
        resourceId: 'res-umc-1',
        learningPathId: 'path-umc',
        action: 'START',
      });
      await service.updateReadingPosition({
        resourceId: 'res-umc-1',
        scrollPercent: 65,
      });
    });

    // Recharger Accueil via navigation
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Formations' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Formations' }),
    ).toBeInTheDocument();
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Accueil' }));

    expect(await screen.findByText('65%')).toBeInTheDocument();
    expect(screen.getByText('Repère de lecture')).toBeInTheDocument();

    const resumeBtn = screen.getByRole('button', { name: 'Reprendre' });
    fireEvent.click(resumeBtn);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Protocole de triage UMC' }),
    ).toBeInTheDocument();
  });

  it('permet d’épingler un service hospitalier, d’ouvrir Formations pré-filtré, et affiche les 4 accès rapides secondaires', async () => {
    const service = await seedHomeBundle();
    render(<App service={service} />);

    const strip = await screen.findByRole('region', { name: 'Par service hospitalier' });

    // Épingler Cardiologie en premier
    const pinCardioBtn = within(strip).getByRole('button', {
      name: /Épingler ce service en premier — Cardiologie/i,
    });
    fireEvent.click(pinCardioBtn);

    expect(window.localStorage.getItem(PINNED_SERVICE_STORAGE_KEY)).toBe('dom-cardiologie');
    expect(within(strip).getByText('Mon service')).toBeInTheDocument();

    // Cliquer sur Cardiologie -> Formations pré-filtré sur dom-cardiologie
    fireEvent.click(within(strip).getByRole('button', { name: /^Cardiologie/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Formations' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Lecture systématique ECG')).toBeInTheDocument();
    expect(screen.queryByText('Parcours Triage UMC')).not.toBeInTheDocument();

    // Retour Accueil et vérification des 4 accès rapides secondaires
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Accueil' }));

    const quickLinksCard = (await screen.findByText('Accès rapides')).closest('section');
    expect(quickLinksCard).not.toBeNull();
    const quickButtons = within(quickLinksCard!).getAllByRole('button');
    expect(quickButtons).toHaveLength(4);
    expect(quickButtons.map((btn) => btn.textContent)).toEqual([
      'Bibliothèque',
      'Évaluations formatives',
      'Plan hebdomadaire',
      'Guide d’utilisation',
    ]);

    // Ouverture & fermeture de la modale Guide d'utilisation depuis Accès rapides
    fireEvent.click(within(quickLinksCard!).getByRole('button', { name: /Guide d’utilisation/i }));
    const guideDialog = await screen.findByRole('dialog');
    expect(
      within(guideDialog).getByRole('heading', { name: 'Guide d’utilisation' }),
    ).toBeInTheDocument();
    fireEvent.click(within(guideDialog).getByRole('button', { name: 'Fermer le guide' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('n’affiche jamais "Toutes les ressources locales sont terminées" lorsqu’un parcours existe sans aucune ressource locale (0/0)', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-home-zero-res-${Math.random().toString(36).slice(2, 10)}`,
    );
    activeDbs.push(db);
    const repos = createDexieRepositories(db);
    await repos.catalog.saveLearningPath({
      id: 'path-empty',
      slug: 'parcours-sans-ressources',
      title: { fr: 'Parcours test sans ressources' },
      summary: { fr: 'Résumé' },
      learningObjectives: [],
      completionCriteria: { minRequiredResourceRatio: 1 },
      domainIds: ['dom-hygiene-prevention'],
      competencyIds: [],
      items: [{ resourceId: 'missing-res', order: 1, requirement: 'REQUIRED' }],
      estimatedMinutes: 15,
      status: 'PUBLISHED',
      version: '1.0.0',
      updatedAt: NOW,
    });

    const service = createLocalApplicationService({
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });

    render(<App service={service} />);

    expect(await screen.findByText('Parcours test sans ressources')).toBeInTheDocument();
    expect(
      screen.queryByText('Toutes les ressources locales sont terminées'),
    ).not.toBeInTheDocument();
  });

  it('affiche la carte d’accueil rapide sans service épinglé, configure le service au clic ou respecte Passer/تخطي (C-10)', async () => {
    const homeSource = Object.values(homePageSources)[0] ?? '';
    expect(homeSource.length).toBeGreaterThan(0);
    expect(homeSource).not.toMatch(
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|rounded-l|rounded-r|origin-left|origin-right)-/,
    );

    const service = await seedHomeBundle();
    const { unmount } = render(<App service={service} />);

    // Carte de bienvenue non bloquante visible, avec Reprendre / Accès rapides toujours accessibles
    const welcomeHeading = await screen.findByRole('heading', {
      level: 2,
      name: 'Bienvenue sur SoinNum',
    });
    const welcomeCard = welcomeHeading.closest('section');
    expect(welcomeCard).not.toBeNull();
    expect(screen.getByText('Accès rapides')).toBeInTheDocument();

    // Cliquer sur Cardiologie dans la carte d'accueil rapide -> épingle, toast, masque et persiste
    fireEvent.click(within(welcomeCard!).getByRole('button', { name: 'Cardiologie' }));

    expect(window.localStorage.getItem(PINNED_SERVICE_STORAGE_KEY)).toBe('dom-cardiologie');
    expect(window.localStorage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1');
    expect(await screen.findByText('Service principal configuré : Cardiologie')).toBeInTheDocument();
    expect(screen.queryByText('Bienvenue sur SoinNum')).not.toBeInTheDocument();

    unmount();

    // Scénario Passer / تخطي sans épingler de service
    window.localStorage.clear();
    const { unmount: unmountSecond } = render(<App service={service} />);

    const welcomeCard2 = (
      await screen.findByRole('heading', { level: 2, name: 'Bienvenue sur SoinNum' })
    ).closest('section');
    expect(welcomeCard2).not.toBeNull();

    fireEvent.click(within(welcomeCard2!).getByRole('button', { name: 'Passer' }));
    expect(window.localStorage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1');
    expect(window.localStorage.getItem(PINNED_SERVICE_STORAGE_KEY)).toBeNull();
    expect(screen.queryByText('Bienvenue sur SoinNum')).not.toBeInTheDocument();

    unmountSecond();

    // Vérification en AR (RTL) pour تخطي
    window.localStorage.clear();
    await act(async () => {
      await changeAppLanguage('ar');
    });
    render(<App service={service} />);
    expect(document.documentElement.dir).toBe('rtl');
    expect(await screen.findByText('مرحباً بك في سوان نوم (SoinNum)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'تخطي' }));
    expect(screen.queryByText('مرحباً بك في سوان نوم (SoinNum)')).not.toBeInTheDocument();
  });

  it('lance la Révision express (3 questions) depuis Accueil, enregistre sans altérer BR-04 et revient à Accueil', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-home-express-${Math.random().toString(36).slice(2, 10)}`,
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
        learning_paths: [],
        resources_catalog: [
          {
            id: 'res-umc-1',
            slug: 'protocole-triage-umc',
            kind: 'PROCEDURE',
            title: { fr: 'Protocole de triage UMC' },
            summary: { fr: 'Repères de priorisation aux urgences.' },
            learningObjectives: [{ fr: 'Prioriser les situations.' }],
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
        ],
        resource_contents: [],
        assessments_catalog: [
          {
            id: 'assess-umc-express',
            resourceId: 'res-umc-1',
            format: 'MCQ',
            title: { fr: 'QCM Triage UMC' },
            instructions: { fr: 'Répondez aux questions.' },
            passingScorePercent: 70,
            isCertifying: false,
            questions: [
              {
                id: 'q1',
                prompt: { fr: 'Question express 1 ?' },
                options: [
                  { id: 'a', label: { fr: 'Réponse 1A' } },
                  { id: 'b', label: { fr: 'Réponse 1B' } },
                ],
                correctOptionIds: ['a'],
                rationale: { fr: 'Justification 1.' },
              },
              {
                id: 'q2',
                prompt: { fr: 'Question express 2 ?' },
                options: [
                  { id: 'a', label: { fr: 'Réponse 2A' } },
                  { id: 'b', label: { fr: 'Réponse 2B' } },
                ],
                correctOptionIds: ['a'],
                rationale: { fr: 'Justification 2.' },
              },
              {
                id: 'q3',
                prompt: { fr: 'Question express 3 ?' },
                options: [
                  { id: 'a', label: { fr: 'Réponse 3A' } },
                  { id: 'b', label: { fr: 'Réponse 3B' } },
                ],
                correctOptionIds: ['a'],
                rationale: { fr: 'Justification 3.' },
              },
            ],
            status: 'PUBLISHED',
            version: '1.0.0',
            updatedAt: NOW,
          },
        ],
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
    render(<App service={service} />);

    expect(await screen.findByText('Révision express · 2 min (3 questions)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Démarrer' }));

    expect(await screen.findByText('Question 1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Réponse [123]A/i }));
    expect(screen.getByText(/Justification [123]\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question suivante' }));

    expect(screen.getByText('Question 2 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Réponse [123]A/i }));
    expect(screen.getByText(/Justification [123]\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question suivante' }));

    expect(screen.getByText('Question 3 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Réponse [123]A/i }));
    expect(screen.getByText(/Justification [123]\./)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Voir le bilan' }));
    });

    expect(await screen.findByText('Série express terminée')).toBeInTheDocument();
    expect(screen.getByText('3 / 3 réponses justes')).toBeInTheDocument();
    expect(screen.getByText(/Rappel formatif \(BR-13\)/i)).toBeInTheDocument();

    const attempts = await repos.progress.listAssessmentAttempts();
    expect(attempts).toHaveLength(1);
    expect(attempts[0].isCertifying).toBe(false);
    expect(attempts[0].scorePercent).toBe(100);
    expect(await repos.progress.listReadingPositions()).toHaveLength(0);

    const runnerCard = screen.getByText('Série express terminée').closest('section');
    expect(runnerCard).not.toBeNull();
    fireEvent.click(within(runnerCard!).getByRole('button', { name: 'Retour' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Accueil' })).toBeInTheDocument();
  });
});
