import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { createLocalApplicationService } from '../core/application';
import { IspLearnError, type LocalDataExportBundle } from '../core/domain';
import { IspLearnDatabase, createDexieRepositories } from '../core/infrastructure';

const NOW = '2026-12-10T13:00:00.000Z';

function buildPhase4Bundle(): LocalDataExportBundle {
  return {
    schemaVersion: 1,
    appName: 'ISP-Learn',
    milestone: 'J1',
    exportedAt: NOW,
    nonClinicalNotice:
      'ISP-Learn est exclusivement une plateforme de formation continue et documentaire.',
    data: {
      app_metadata: [],
      user_preferences: [],
      taxonomy_catalog: [
        {
          id: 'dom-hygiene',
          kind: 'DOMAIN',
          code: 'DOM-01',
          title: { fr: 'Hygiène et asepsie', ar: 'النظافة والتعقيم' },
          order: 1,
          updatedAt: NOW,
        },
      ],
      learning_paths: [
        {
          id: 'path-hygiene',
          slug: 'parcours-hygiene',
          title: { fr: 'Parcours Hygiène Hospitalière', ar: 'مسار النظافة الاستشفائية' },
          summary: { fr: 'Prévention des infections associées aux soins.' },
          learningObjectives: [{ fr: 'Appliquer les précautions standard.' }],
          completionCriteria: { minRequiredResourceRatio: 1 },
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          items: [{ resourceId: 'res-hands', order: 1, requirement: 'REQUIRED' }],
          estimatedMinutes: 25,
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
      ],
      resources_catalog: [
        {
          id: 'res-hands',
          slug: 'hygiene-des-mains',
          kind: 'LESSON',
          title: {
            fr: 'Précautions standard et hygiène des mains',
            ar: 'الاحتياطات القياسية ونظافة اليدين',
          },
          summary: { fr: 'Les 5 indications OMS de friction hydro-alcoolique.' },
          learningObjectives: [{ fr: 'Identifier les 5 indications.' }],
          domainIds: ['dom-hygiene'],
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
      resource_contents: [
        {
          resourceId: 'res-hands',
          version: '1.0.0',
          locale: 'fr',
          sections: [
            {
              id: 'sec-principes',
              heading: 'Principes fondamentaux',
              bodyMarkdown: [
                '## Règle de base',
                'Utiliser une **solution hydro-alcoolique** sur mains sèches.',
                '',
                '- Avant le contact',
                '- Après exposition',
                '',
                '> Rappel pédagogique : pas de donnée patient réelle.',
                '',
                '| Situation | Geste |',
                '| --- | --- |',
                '| Mains propres | Friction SHA |',
              ].join('\n'),
              order: 1,
            },
            {
              id: 'sec-etapes',
              heading: 'Étapes de friction',
              bodyMarkdown: '1. Paume contre paume\n2. Espaces interdigitaux',
              order: 2,
            },
          ],
          references: [
            {
              id: 'ref-oms',
              citation: 'OMS Hygiène des mains',
              url: 'https://www.who.int/',
              year: 2009,
            },
          ],
          keyTakeaways: ['Friction 20 à 30 secondes.'],
          updatedAt: NOW,
        },
      ],
      assessments_catalog: [
        {
          id: 'assess-mcq',
          resourceId: 'res-hands',
          learningPathId: 'path-hygiene',
          format: 'MCQ',
          title: { fr: 'QCM Hygiène des mains', ar: 'اختبار نظافة اليدين' },
          instructions: { fr: 'Choisissez la réponse exacte.' },
          passingScorePercent: 80,
          isCertifying: false,
          questions: [
            {
              id: 'q-mcq-1',
              prompt: { fr: 'Durée minimale de friction hydro-alcoolique ?' },
              options: [
                { id: 'opt-20', label: { fr: '20 à 30 secondes' } },
                { id: 'opt-5', label: { fr: '5 secondes' } },
              ],
              correctOptionIds: ['opt-20'],
              rationale: { fr: 'La friction dure 20 à 30 secondes jusqu’au séchage complet.' },
            },
          ],
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
        {
          id: 'assess-vignette',
          resourceId: 'res-hands',
          format: 'CASE_VIGNETTE',
          title: { fr: 'Vignette Service Médecine (cas fictif)' },
          instructions: { fr: 'Un patient fictif anonymisé attend un pansement propre.' },
          passingScorePercent: 100,
          isCertifying: false,
          questions: [
            {
              id: 'q-vig-1',
              prompt: { fr: 'Quel geste précède immédiatement le soin aseptique ?' },
              options: [
                { id: 'v-1', label: { fr: 'Friction hydro-alcoolique' } },
                { id: 'v-2', label: { fr: 'Aucun lavage' } },
              ],
              correctOptionIds: ['v-1'],
              rationale: { fr: 'Moment 2 OMS : avant un geste aseptique.' },
            },
          ],
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
        {
          id: 'assess-flashcards',
          resourceId: 'res-hands',
          format: 'FLASHCARD_SELF_CHECK',
          title: { fr: 'Flashcards 5 moments OMS' },
          instructions: { fr: 'Révélez la carte puis auto-évaluez votre maîtrise.' },
          passingScorePercent: 50,
          isCertifying: false,
          questions: [
            {
              id: 'q-fc-1',
              prompt: { fr: 'Moment 1 OMS ?' },
              options: [
                { id: 'fc-ok', label: { fr: 'Avant le contact patient (maîtrisé)' } },
                { id: 'fc-review', label: { fr: 'À revoir' } },
              ],
              correctOptionIds: ['fc-ok'],
              rationale: { fr: 'Le moment 1 intervient avant tout contact patient.' },
            },
            {
              id: 'q-fc-2',
              prompt: { fr: 'Moment 5 OMS ?' },
              options: [
                { id: 'fc2-ok', label: { fr: 'Après contact environnement (maîtrisé)' } },
                { id: 'fc2-review', label: { fr: 'À revoir' } },
              ],
              correctOptionIds: ['fc2-ok'],
              rationale: { fr: 'Le moment 5 suit le contact avec l’environnement du patient.' },
            },
          ],
          status: 'PUBLISHED',
          version: '1.0.0',
          updatedAt: NOW,
        },
        {
          id: 'assess-scenario',
          resourceId: 'res-hands',
          format: 'CLINICAL_REASONING_SCENARIO',
          title: { fr: 'Scénario Raisonnement Asepsie' },
          instructions: { fr: 'Avancez étape par étape dans le raisonnement infirmier fictif.' },
          passingScorePercent: 100,
          isCertifying: false,
          questions: [
            {
              id: 'q-sc-1',
              prompt: { fr: 'Étape 1 : mains visiblement souillées ?' },
              options: [
                { id: 'sc1-soap', label: { fr: 'Lavage eau et savon doux' } },
                { id: 'sc1-sha', label: { fr: 'SHA seule' } },
              ],
              correctOptionIds: ['sc1-soap'],
              rationale: { fr: 'Des mains visiblement souillées imposent eau + savon.' },
            },
            {
              id: 'q-sc-2',
              prompt: { fr: 'Étape 2 : séchage des mains ?' },
              options: [
                { id: 'sc2-towel', label: { fr: 'Essuie-mains à usage unique' } },
                { id: 'sc2-air', label: { fr: 'Sur la blouse' } },
              ],
              correctOptionIds: ['sc2-towel'],
              rationale: { fr: 'Séchage par tamponnement avec essuie-mains à usage unique.' },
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
}

async function importBundleViaLibrary(bundle: LocalDataExportBundle) {
  const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
  fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
  fireEvent.click(screen.getByRole('button', { name: /Bibliothèque/i }));
  fireEvent.click(await screen.findByRole('tab', { name: /Sauvegarde & Import/i }));
  fireEvent.click(screen.getByRole('button', { name: /Mode avancé/i }));
  const pasteInput = await screen.findByLabelText('Ou coller un contenu JSON ISP-Learn v1');
  fireEvent.change(pasteInput, { target: { value: JSON.stringify(bundle) } });
  fireEvent.click(screen.getByRole('button', { name: 'Importer le JSON saisi' }));
  expect(await screen.findByRole('status')).toHaveTextContent(/Importation validée/i);
}

describe('ISP-Learn Phase 4 — Évaluations EVA-01, Recommandations explicables, Recherche locale & Lecteur structuré', () => {
  it('exécute les 4 formats d’évaluation EVA-01 (y compris flashcards boutons WCAG), recommande avec motif explicable et recherche locale FR/AR sans réseau', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(<App />);

    expect(
      await screen.findByText('Aucune formation locale enregistrée pour le moment'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Recommandations explicables')).not.toBeInTheDocument();

    const sidebarNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(sidebarNav).getAllByRole('link')).toHaveLength(5);
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    await importBundleViaLibrary(buildPhase4Bundle());

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Accueil' }));
    expect(await screen.findByText('Recommandations explicables')).toBeInTheDocument();
    expect(screen.getByText('Pourquoi cette recommandation ?')).toBeInTheDocument();
    expect(screen.getByText(/Première ressource obligatoire pour démarrer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(await screen.findByText(/Recommandations ignorées/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }));
    expect(await screen.findByText('Pourquoi cette recommandation ?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir dans le lecteur' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Précautions standard et hygiène des mains',
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sommaire/i }));
    expect(screen.getByRole('navigation', { name: 'Sommaire de la ressource' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Règle de base')).toBeInTheDocument();
    expect(screen.getByText(/Rappel pédagogique : pas de donnée patient réelle/i)).toBeInTheDocument();
    expect(screen.getByText('Évaluations formatives associées')).toBeInTheDocument();

    const mcqLinkedItem = screen.getByText('QCM Hygiène des mains').closest('li');
    expect(mcqLinkedItem).not.toBeNull();
    fireEvent.click(
      within(mcqLinkedItem!).getByRole('button', { name: 'Lancer l’évaluation formative' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Évaluations formatives' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Évaluation strictement formative/i)).toBeInTheDocument();

    fireEvent.click(await screen.findByLabelText('20 à 30 secondes'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));
    expect(await screen.findByText(/Score formatif : 100%/i)).toBeInTheDocument();
    expect(screen.getByText(/ne certifie pas la maîtrise clinique/i)).toBeInTheDocument();
    expect(
      await screen.findByText(/Historique local des tentatives \(1\)/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toutes les évaluations' }));

    fireEvent.click(screen.getByRole('button', { name: 'Vignette de cas fictif' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir l’évaluation' }));
    expect(
      await screen.findByText(/Cas clinique fictif et anonymisé à but exclusivement pédagogique/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Friction hydro-alcoolique'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));
    expect(await screen.findByText(/Score formatif : 100%/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toutes les évaluations' }));
    fireEvent.click(screen.getByRole('button', { name: 'Auto-vérification par flashcards' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir l’évaluation' }));
    expect(await screen.findByText('Carte 1 / 2')).toBeInTheDocument();
    const revealBtn = screen.getByRole('button', { name: 'Révéler la réponse' });
    expect(revealBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(revealBtn);
    expect(screen.getByRole('button', { name: 'Masquer la réponse' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    fireEvent.click(screen.getByLabelText('Avant le contact patient (maîtrisé)'));
    fireEvent.click(screen.getByRole('button', { name: 'Carte suivante' }));
    expect(screen.getByText('Carte 2 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Après contact environnement (maîtrisé)'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));
    expect(await screen.findByText(/Score formatif : 100%/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toutes les évaluations' }));
    fireEvent.click(screen.getByRole('button', { name: 'Scénario de raisonnement infirmier' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir l’évaluation' }));
    expect(await screen.findByText('Étape 1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Lavage eau et savon doux'));
    fireEvent.click(screen.getByRole('button', { name: 'Étape suivante' }));
    expect(screen.getByText('Étape 2 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Essuie-mains à usage unique'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));
    expect(await screen.findByText(/Score formatif : 100%/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la recherche locale' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Recherche locale' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/historique de recherche est désactivé par défaut/i)).toBeInTheDocument();

    const searchInput = await screen.findByLabelText('Rechercher dans les contenus locaux');
    fireEvent.change(searchInput, { target: { value: 'hydro-alcoolique' } });
    expect(await screen.findByText(/résultat\(s\) local\(aux\)/i)).toBeInTheDocument();
    expect(screen.getByText('Précautions standard et hygiène des mains')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'نظافة اليدين' } });
    expect(await screen.findByText('Précautions standard et hygiène des mains')).toBeInTheDocument();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);

    const navAgain = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(navAgain).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    const mainRegion = screen.getByRole('main');
    expect(
      within(mainRegion).getByRole('button', { name: /التقييمات التكوينية/i }),
    ).toBeInTheDocument();
    expect(within(mainRegion).getByRole('button', { name: /البحث المحلي/i })).toBeInTheDocument();

    fetchSpy.mockRestore();
  }, 15000);

  it('affiche explicitement une erreur IndexedDB lors de la soumission d’une évaluation (D-23)', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-p4-err-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);
    const service = createLocalApplicationService({
      appMetadata: repos.appMetadata,
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });

    await service.importBackupJson(JSON.stringify(buildPhase4Bundle()), 'REPLACE');

    vi.spyOn(service, 'submitAssessmentAttempt').mockRejectedValueOnce(
      new IspLearnError('STORAGE_WRITE_ERROR', 'Échec d’écriture IndexedDB sur tentative.'),
    );

    render(<App service={service} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Évaluations formatives/i }));

    expect(await screen.findByText('QCM Hygiène des mains')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'QCM formatif' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir l’évaluation' }));

    fireEvent.click(await screen.findByLabelText('20 à 30 secondes'));
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’entraînement formatif' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Échec d’écriture IndexedDB sur tentative.',
    );

    db.close();
    await db.delete();
  });
});
