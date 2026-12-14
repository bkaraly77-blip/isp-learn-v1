import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { i18n } from '../../core/i18n';
import type { SpeechRecognitionInstanceLike } from '../../shared/hooks/useVoiceDictation';
import {
  createAiAssistantService,
  createLocalApplicationService,
  type AiAssistantPort,
  type AiPortQueryResult,
} from '../../core/application';
import {
  IspLearnDatabase,
  createDexieRepositories,
  createLocalNoopAiAdapter,
} from '../../core/infrastructure';

const aiPageSources = import.meta.glob<string>('./AiAssistantPage.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const NOW = '2026-12-10T18:30:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-ai-ui-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  return db;
}

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: online,
  });
}

async function seedPublishedResource(db: IspLearnDatabase) {
  const repos = createDexieRepositories(db);
  await repos.catalog.upsertTaxonomyNodes([
    {
      id: 'dom-hygiene',
      kind: 'DOMAIN',
      code: 'DOM-01',
      title: { fr: 'Hygiène hospitalière', ar: 'النظافة الاستشفائية' },
      order: 1,
      updatedAt: NOW,
    },
    {
      id: 'comp-asepsie',
      kind: 'COMPETENCY',
      code: 'COMP-01',
      title: { fr: 'Asepsie', ar: 'التعقيم' },
      parentId: 'dom-hygiene',
      order: 1,
      updatedAt: NOW,
    },
  ]);
  await repos.catalog.saveResource({
    id: 'res-hygiene-1',
    slug: 'friction-hydro-alcoolique',
    kind: 'PROCEDURE',
    title: {
      fr: 'Hygiène des mains par friction hydro-alcoolique',
      ar: 'نظافة اليدين بالفرك الكحولي',
    },
    summary: {
      fr: 'Procédure documentaire validée sur les 7 temps de la friction.',
      ar: 'إجراء وثائقي معتمد لمراحل الفرك الكحولي السبعة.',
    },
    learningObjectives: [{ fr: 'Identifier les 7 temps de friction.' }],
    domainIds: ['dom-hygiene'],
    competencyIds: ['comp-asepsie'],
    estimatedMinutes: 10,
    status: 'PUBLISHED',
    version: '1.2.0',
    publishedAt: NOW,
    updatedAt: NOW,
    nonClinicalDisclaimer: true,
    containsRealPatientData: false,
  });
  await repos.catalog.saveResourceContent({
    resourceId: 'res-hygiene-1',
    version: '1.2.0',
    locale: 'fr',
    sections: [
      {
        id: 'sec-technique',
        heading: 'Technique des 7 temps',
        bodyMarkdown: 'Appliquer une dose de solution hydro-alcoolique pendant 20 à 30 secondes.',
        order: 1,
      },
    ],
    references: [],
    keyTakeaways: ['Durée minimale : 20 à 30 secondes.'],
    updatedAt: NOW,
  });

  const localService = createLocalApplicationService({
    appMetadata: repos.appMetadata,
    preferences: repos.preferences,
    catalog: repos.catalog,
    progress: repos.progress,
    personalWorkspace: repos.personalWorkspace,
    backup: repos.backup,
    serializer: repos.serializer,
  });

  return { repos, localService };
}

afterEach(async () => {
  await i18n.changeLanguage('fr');
  setNavigatorOnline(true);
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = '#/';
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('AiAssistantPage (M07) — Garde-fous D-02/D-18, Citations M04, Hors-ligne & FR/AR RTL', () => {
  it('utilise exclusivement des propriétés logiques Tailwind (zéro classe directionnelle physique)', () => {
    const source = Object.values(aiPageSources)[0] ?? '';
    expect(source.length).toBeGreaterThan(0);

    const physicalDirectionalRegex =
      /\b(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r)-/;
    expect(source).not.toMatch(physicalDirectionalRegex);
  });

  it('conserve exactement 5 onglets, affiche NonClinicalNotice et fournit le repli M15/M05 en mode local', async () => {
    render(<App aiPort={createLocalNoopAiAdapter()} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Assistant IA' }));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant IA' })).toBeInTheDocument();
    expect(screen.getByText('Disponible en version connectée')).toBeInTheDocument();
    expect(
      screen.getByText(/aucune aide à la décision clinique, aucun diagnostic/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Protection stricte des données/i)).toBeInTheDocument();

    // Repli direct vers Recherche locale (M15)
    fireEvent.click(screen.getByRole('button', { name: 'Recherche locale (M15)' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Recherche/i })).toBeInTheDocument();
  });

  it('affiche HonestStateCard hors-ligne, désactive le formulaire et propose le repli vers M05 et M15', async () => {
    setNavigatorOnline(false);

    const remotePort: AiAssistantPort = {
      mode: 'REMOTE_SUPABASE',
      query: vi.fn(),
    };

    render(<App aiPort={remotePort} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Assistant IA' }));

    expect(screen.getByText('Assistant IA indisponible hors ligne')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Interroger le corpus validé' })).toBeDisabled();
    expect(remotePort.query).not.toHaveBeenCalled();

    // Repli direct vers Bibliothèque (M05)
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir la bibliothèque (M05)' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bibliothèque' }),
    ).toBeInTheDocument();
  });

  it('gère le flux RAG connecté : citation cliquable vers M04, accès contextuel M04→M07, blocages D-18/D-02/422/D-23, historique volatile et FR/AR RTL', async () => {
    const db = createTestDb('connected-full');
    const { repos, localService } = await seedPublishedResource(db);

    let nextPortResult: AiPortQueryResult = {
      kind: 'RESPONSE',
      response: {
        status: 'ANSWERED',
        answerMarkdown:
          'Selon la fiche validée, **la friction hydro-alcoolique** dure entre 20 et 30 secondes.',
        citations: [
          {
            resourceId: 'res-hygiene-1',
            title: 'Hygiène des mains par friction hydro-alcoolique',
            sectionId: 'sec-technique',
            sectionHeading: 'Technique des 7 temps',
            version: '1.2.0',
            editorialStatus: 'PUBLISHED',
          },
        ],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    };

    const querySpy = vi.fn(async () => nextPortResult);
    const remotePort: AiAssistantPort = {
      mode: 'REMOTE_SUPABASE',
      query: querySpy,
    };

    const aiService = createAiAssistantService({
      port: remotePort,
      catalog: repos.catalog,
      isOnline: () => true,
      now: () => NOW,
    });

    render(<App service={localService} aiService={aiService} />);

    // 1. Accès contextuel discret depuis le lecteur M04 -> M07
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Formations' }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Hygiène des mains par friction hydro-alcoolique/i,
      }),
    );
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Hygiène des mains par friction hydro-alcoolique',
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Assistant IA' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Assistant IA' })).toBeInTheDocument();
    expect(screen.getByText(/Contexte de lecture actif/i)).toBeInTheDocument();

    const writeTextSpy = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    // 2. Question documentaire valide -> ANSWERED + mention compacte D-02 + copie + citation vers M04
    const input = screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)');
    fireEvent.change(input, {
      target: { value: 'Quelle est la durée recommandée de la friction ?' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/Rappel D-02 : réponse strictement documentaire/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Technique des 7 temps · v1.2.0')).toBeInTheDocument();

    // Copie en 1 tap avec toast
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copier la réponse de l’assistant' }));
    });
    expect(writeTextSpy).toHaveBeenCalledWith(
      'Selon la fiche validée, **la friction hydro-alcoolique** dure entre 20 et 30 secondes.',
    );
    expect(await screen.findByText('Réponse copiée dans le presse-papiers.')).toBeInTheDocument();

    // Clic sur la citation -> ouvre M04 sur la ressource citée
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir dans le lecteur' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Hygiène des mains par friction hydro-alcoolique',
      }),
    ).toBeInTheDocument();

    // Retour vers Assistant IA via la barre de navigation -> l'historique reste présent en mémoire volatile uniquement
    fireEvent.click(screen.getByRole('button', { name: 'Quitter le lecteur' }));
    const mobileNavAfterReader = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNavAfterReader).getByRole('link', { name: 'Assistant IA' }));
    expect(
      await screen.findByText('Quelle est la durée recommandée de la friction ?'),
    ).toBeInTheDocument();

    // 3. Blocage client D-18 avant requête réseau (0 appel supplémentaire)
    fireEvent.change(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
      { target: { value: 'Patient NIN 198816001234567890, quel soin ?' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('Envoi bloqué côté navigateur avant toute requête réseau'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/198816001234567890/)).not.toBeInTheDocument();

    // 4. Refus REFUSED_CLINICAL côté client
    fireEvent.change(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
      { target: { value: 'Quel diagnostic poser pour mon patient ?' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });
    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('Demande clinique ou thérapeutique refusée (D-02)'),
    ).toBeInTheDocument();

    // 5. Rejet serveur 422 (Barrière 2)
    nextPortResult = {
      kind: 'RESPONSE',
      response: {
        status: 'REFUSED_PATIENT_DATA',
        citations: [],
        refusalReasonCode: 'SERVER_PATIENT_DATA_DETECTED',
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    };
    fireEvent.change(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
      { target: { value: 'Question test rejet serveur 422' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });
    expect(querySpy).toHaveBeenCalledTimes(2);
    expect(
      await screen.findByText('Requête rejetée par le filtre serveur (HTTP 422)'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Question test rejet serveur 422')).not.toBeInTheDocument();

    // 6. Réponse NO_VERIFIED_SOURCE
    nextPortResult = {
      kind: 'RESPONSE',
      response: {
        status: 'NO_VERIFIED_SOURCE',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    };
    fireEvent.change(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
      { target: { value: 'Sujet absent du corpus publié' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });
    expect(
      await screen.findByText('Aucune source publiée vérifiée pour répondre'),
    ).toBeInTheDocument();

    // 7. Erreur explicite D-23
    nextPortResult = {
      kind: 'ERROR',
      code: 'AI_ASSISTANT_ERROR',
      message: 'Service Assistant IA momentanément indisponible (503).',
      retryable: true,
    };
    fireEvent.change(
      screen.getByLabelText('Votre question documentaire ou pédagogique (anonymisée)'),
      { target: { value: 'Autre question documentaire' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
    });
    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByText('Service Assistant IA momentanément indisponible (503).'),
    ).toBeInTheDocument();

    // 8. Effacement explicite de l'historique volatile + zéro écriture localStorage
    expect(window.localStorage.length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Effacer l’échange' }));
    expect(screen.getByText('Historique de session effacé de la mémoire.')).toBeInTheDocument();
    expect(aiService.getHistory()).toHaveLength(0);

    // 9. Bascule AR (RTL) complète
    fireEvent.click(within(mobileNavAfterReader).getByRole('link', { name: 'Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');

    fireEvent.click(within(mobileNavAfterReader).getByRole('link', { name: 'المساعد الذكي' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'المساعد الذكي' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('حماية صارمة للبيانات (D-18 / BR-15)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'استعلام الرصيد المعتمد' })).toBeInTheDocument();

    // 10. Réponse pédagogique générale (ANSWERED_GENERAL_PEDAGOGICAL) en AR puis redirection vers Veille (SCIENTIFIC_WATCH)
    nextPortResult = {
      kind: 'RESPONSE',
      response: {
        status: 'ANSWERED_GENERAL_PEDAGOGICAL',
        answerMarkdown: 'أداة **SBAR** تنظم التواصل المهني بين الفرق التمريضية والطبية.',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    };
    fireEvent.change(screen.getByLabelText('سؤالك الوثائقي أو البيداغوجي (مجهول الهوية)'), {
      target: { value: 'ما هو مبدأ أداة SBAR في التكوين المستمر؟' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'استعلام الرصيد المعتمد' }));
    });
    expect(
      await screen.findByText('مرجع بيداغوجي عام (خارج الرصيد المعتمد)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('شرح بيداغوجي عام (غير مستمد من بطاقة معتمدة في ISP-Learn)'),
    ).toBeInTheDocument();

    nextPortResult = {
      kind: 'RESPONSE',
      response: {
        status: 'ANSWERED',
        answerMarkdown: 'توصية **OMS** تؤكد أهمية الفرك الكحولي لمدة 20 إلى 30 ثانية.',
        citations: [
          {
            resourceId: 'watch-oms-1',
            title: 'تحديث توصيات منظمة الصحة العالمية حول نظافة اليدين',
            sectionId: 'watch-oms-1',
            sectionHeading: 'OMS (WHO)',
            version: '1.0.0',
            editorialStatus: 'PUBLISHED',
            sourceKind: 'SCIENTIFIC_WATCH',
          },
        ],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    };
    fireEvent.change(screen.getByLabelText('سؤالك الوثائقي أو البيداغوجي (مجهول الهوية)'), {
      target: { value: 'ما هي توصيات منظمة الصحة العالمية لنظافة اليدين؟' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'استعلام الرصيد المعتمد' }));
    });
    const watchCitationBtn = await screen.findByRole('button', { name: 'عرض في اليقظة العلمية' });
    fireEvent.click(watchCitationBtn);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'اليقظة العلمية' }),
    ).toBeInTheDocument();
  });

  it('adapte les questions rapides au service hospitalier épinglé (FR/AR) sans auto-soumission', async () => {
    window.localStorage.setItem('isp-learn:pinned-service', 'dom-cardiologie');

    const db = createTestDb('pinned-prompts');
    const { repos, localService } = await seedPublishedResource(db);

    const queryMock = vi.fn<AiAssistantPort['query']>().mockResolvedValue({
      kind: 'RESPONSE',
      response: {
        status: 'NO_VERIFIED_SOURCE',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    });

    const remotePort: AiAssistantPort = {
      mode: 'REMOTE_SUPABASE',
      query: queryMock,
    };

    const aiService = createAiAssistantService({
      port: remotePort,
      catalog: repos.catalog,
      isOnline: () => true,
      now: () => NOW,
    });

    render(<App service={localService} aiService={aiService} />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Assistant IA' }));

    expect(
      await screen.findByText(/Questions rapides · Cardiologie/),
    ).toBeInTheDocument();

    const ecgChip = screen.getByRole('button', { name: 'Placement électrodes ECG 12' });
    expect(ecgChip).toHaveClass('min-h-11');
    fireEvent.click(ecgChip);

    const textarea = screen.getByLabelText(
      'Votre question documentaire ou pédagogique (anonymisée)',
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain('ECG 12 dérivations');
    expect(queryMock).not.toHaveBeenCalled();

    // Bascule AR RTL -> label et suggestions Cardiologie en arabe
    await act(async () => {
      await i18n.changeLanguage('ar');
    });

    expect(await screen.findByText(/أسئلة سريعة · أمراض القلب/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تثبيت أقطاب تخطيط القلب 12' })).toBeInTheDocument();
  });

  it('gère la dictée vocale (masquée sans support, insère pour relecture sans auto-envoi, et notifie les erreurs)', async () => {
    const originalSR = window.SpeechRecognition;
    const originalWebkitSR = window.webkitSpeechRecognition;

    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;

    const db1 = createTestDb('voice-unsupported');
    const seeded1 = await seedPublishedResource(db1);

    const queryMock = vi.fn<AiAssistantPort['query']>().mockResolvedValue({
      kind: 'RESPONSE',
      response: {
        status: 'ANSWERED',
        answerMarkdown: 'Réponse validée sur la chaîne du froid.',
        citations: [],
        nonClinicalDisclaimer: true,
        generatedAt: NOW,
      },
    });

    const remotePort: AiAssistantPort = {
      mode: 'REMOTE_SUPABASE',
      query: queryMock,
    };

    const aiService1 = createAiAssistantService({
      port: remotePort,
      catalog: seeded1.repos.catalog,
      isOnline: () => true,
      now: () => NOW,
    });

    const firstRender = render(<App service={seeded1.localService} aiService={aiService1} />);
    const nav1 = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(nav1).getByRole('link', { name: 'Assistant IA' }));

    expect(
      screen.queryByRole('button', { name: /dictée vocale/i }),
    ).not.toBeInTheDocument();
    firstRender.unmount();

    const instances: SpeechRecognitionInstanceLike[] = [];
    class MockSpeechRecognition implements SpeechRecognitionInstanceLike {
      lang = '';
      continuous = true;
      interimResults = false;
      maxAlternatives = 0;
      onresult: SpeechRecognitionInstanceLike['onresult'] = null;
      onerror: SpeechRecognitionInstanceLike['onerror'] = null;
      onend: SpeechRecognitionInstanceLike['onend'] = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();

      constructor() {
        instances.push(this);
      }
    }

    window.SpeechRecognition =
      MockSpeechRecognition as unknown as typeof window.SpeechRecognition;

    try {
      const db2 = createTestDb('voice-supported');
      const seeded2 = await seedPublishedResource(db2);
      const aiService2 = createAiAssistantService({
        port: remotePort,
        catalog: seeded2.repos.catalog,
        isOnline: () => true,
        now: () => NOW,
      });

      render(<App service={seeded2.localService} aiService={aiService2} />);
      const nav2 = screen.getByRole('navigation', { name: 'Navigation mobile' });
      fireEvent.click(within(nav2).getByRole('link', { name: 'Assistant IA' }));

      const micButton = await screen.findByRole('button', {
        name: 'Démarrer la dictée vocale',
      });
      expect(micButton).toHaveClass('min-h-11', 'min-w-11');
      expect(micButton).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(micButton);

      expect(instances).toHaveLength(1);
      expect(instances[0].lang).toBe('fr-FR');
      expect(
        screen.getByRole('button', { name: 'Arrêter la dictée' }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        screen.getByText(/Écoute en cours… Vérifiez le texte avant l’envoi/),
      ).toBeInTheDocument();

      act(() => {
        instances[0].onresult?.({
          results: {
            length: 1,
            0: {
              isFinal: true,
              length: 1,
              0: { transcript: 'Comment surveiller la chaîne du froid ?' },
            },
          },
        });
      });

      const textarea = screen.getByLabelText(
        'Votre question documentaire ou pédagogique (anonymisée)',
      ) as HTMLTextAreaElement;
      expect(textarea.value).toBe('Comment surveiller la chaîne du froid ?');
      // Confidentialité D-18 : aucune auto-soumission sans validation de l'infirmier
      expect(queryMock).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Interroger le corpus validé' }));
      });
      expect(queryMock).toHaveBeenCalledTimes(1);
      expect(queryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Comment surveiller la chaîne du froid ?',
          locale: 'fr',
        }),
      );

      // Simulation d'une erreur micro (not-allowed) -> arrêt propre + toast explicite
      fireEvent.click(screen.getByRole('button', { name: 'Démarrer la dictée vocale' }));
      act(() => {
        instances[1].onerror?.({ error: 'not-allowed' });
      });
      expect(
        await screen.findByText(/Accès au microphone refusé/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Démarrer la dictée vocale' }),
      ).toHaveAttribute('aria-pressed', 'false');
    } finally {
      window.SpeechRecognition = originalSR;
      window.webkitSpeechRecognition = originalWebkitSR;
    }
  });
});
