import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { createLocalApplicationService } from '../core/application';
import { IspLearnError, type LocalDataExportBundle } from '../core/domain';
import { IspLearnDatabase, createDexieRepositories } from '../core/infrastructure';

const NOW = '2026-12-10T11:00:00.000Z';

function buildValidTestBundle(): LocalDataExportBundle {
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
          summary: { fr: 'Fondamentaux de prévention des infections.' },
          learningObjectives: [{ fr: 'Maîtriser les précautions standard.' }],
          completionCriteria: { minRequiredResourceRatio: 1 },
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          items: [
            { resourceId: 'res-hands', order: 1, requirement: 'REQUIRED' },
            { resourceId: 'res-memo', order: 2, requirement: 'OPTIONAL' },
          ],
          estimatedMinutes: 30,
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
          title: { fr: 'Précautions standard et hygiène des mains', ar: 'الاحتياطات القياسية ونظافة اليدين' },
          summary: { fr: 'Les 5 indications OMS.' },
          learningObjectives: [{ fr: 'Identifier les indications de friction.' }],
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
        {
          id: 'res-memo',
          slug: 'fiche-memo-sha',
          kind: 'SHEET',
          title: { fr: 'Fiche mémo SHA (facultative)' },
          summary: { fr: 'Repères complémentaires.' },
          learningObjectives: [{ fr: 'Consulter la fiche.' }],
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          estimatedMinutes: 10,
          status: 'PUBLISHED',
          version: '1.0.0',
          publishedAt: NOW,
          updatedAt: NOW,
          nonClinicalDisclaimer: true,
          containsRealPatientData: false,
        },
        {
          id: 'res-suspended',
          slug: 'contenu-retire',
          kind: 'LESSON',
          title: { fr: 'Ressource suspendue masquée' },
          summary: { fr: 'Doit être invisible.' },
          learningObjectives: [{ fr: 'Invisible.' }],
          domainIds: ['dom-hygiene'],
          competencyIds: [],
          estimatedMinutes: 15,
          status: 'SUSPENDED',
          version: '1.0.0',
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
              id: 'sec-indications',
              heading: 'Les 5 indications',
              bodyMarkdown: 'Avant le contact patient fictif et après exposition.',
              order: 1,
            },
          ],
          references: [{ id: 'ref-oms', citation: 'OMS Hygiène des mains', year: 2009 }],
          keyTakeaways: ['Friction hydro-alcoolique 20 à 30 secondes.'],
          updatedAt: NOW,
        },
      ],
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
}

describe('ISP-Learn Phase 3 — Écrans métier locaux (UI + IndexedDB)', () => {
  it('affiche un état vide honnête sur base vierge et rejette un JSON invalide avec retour clair', async () => {
    render(<App />);

    expect(
      await screen.findByText('Aucune formation locale enregistrée pour le moment'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('0 / 0')).toHaveLength(3);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Formations' }));
    expect(await screen.findByText('Catalogue local vide')).toBeInTheDocument();

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Bibliothèque/i }));
    expect(await screen.findByText('Aucun favori local')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Sauvegarde & Import/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode avancé/i }));

    const pasteInput = screen.getByLabelText('Ou coller un contenu JSON ISP-Learn v1');
    fireEvent.change(pasteInput, { target: { value: '{ json invalide' } });
    fireEvent.click(screen.getByRole('button', { name: 'Importer le JSON saisi' }));

    const malformedAlert = await screen.findByRole('alert');
    expect(malformedAlert).toHaveTextContent(/mal formé/i);

    const badSchema = buildValidTestBundle() as unknown as Record<string, unknown>;
    badSchema.schemaVersion = 99;
    fireEvent.change(pasteInput, { target: { value: JSON.stringify(badSchema) } });
    fireEvent.click(screen.getByRole('button', { name: 'Importer le JSON saisi' }));

    const schemaAlert = await screen.findByRole('alert');
    expect(schemaAlert).toHaveTextContent(/invalide/i);
  });

  it('exécute le parcours complet : import JSON Zod -> catalogue -> lecteur dédié -> progression BR-04 -> favoris/notes -> plan hebdo BR-05 -> AR RTL', async () => {
    render(<App />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Bibliothèque/i }));

    fireEvent.click(await screen.findByRole('tab', { name: /Sauvegarde & Import/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mode avancé/i }));

    const pasteInput = await screen.findByLabelText('Ou coller un contenu JSON ISP-Learn v1');
    fireEvent.change(pasteInput, {
      target: { value: JSON.stringify(buildValidTestBundle()) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Importer le JSON saisi' }));

    expect(await screen.findByRole('status')).toHaveTextContent(/Importation validée/i);

    // Catalogue : ressource publiée visible, ressource SUSPENDED masquée
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Formations' }));
    expect(
      await screen.findByText('Précautions standard et hygiène des mains'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Ressource suspendue masquée')).not.toBeInTheDocument();

    // Ouvrir dans le lecteur dédié via la carte de leçon cliquable
    fireEvent.click(
      screen.getByRole('button', {
        name: /Précautions standard et hygiène des mains/i,
      }),
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Précautions standard et hygiène des mains',
      }),
    ).toBeInTheDocument();

    // Navigation principale masquée dans le lecteur dédié (D-08..10)
    expect(
      screen.queryByRole('navigation', { name: 'Navigation principale' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Navigation mobile' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    // BR-04 : enregistrer une position de lecture laisse la progression à Non commencé
    fireEvent.click(screen.getByRole('button', { name: 'Placer le repère sur cette section' }));
    await waitFor(() => {
      expect(screen.getByText(/Repère enregistré : 100% \(sec-indications\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Non commencé \(0%\)/i)).toBeInTheDocument();

    // Marquer comme terminée
    fireEvent.click(screen.getByRole('button', { name: 'Marquer comme terminée' }));
    expect(await screen.findByText(/Terminé \(100%\)/i)).toBeInTheDocument();

    // Favori
    const favButton = screen.getByRole('button', { name: 'Ajouter aux favoris' });
    fireEvent.click(favButton);
    expect(await screen.findByRole('button', { name: 'Retirer des favoris' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Ouvrir le tiroir Notes + blocage D-18 / BR-15 sur note patient
    fireEvent.click(screen.getByRole('button', { name: /Notes \(0\)/i }));
    const noteInput = await screen.findByLabelText('Nouvelle note personnelle');
    fireEvent.change(noteInput, {
      target: { value: 'Patient: Amine K., tel 0550112233' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la note' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Aucune donnée patient réelle/i);

    // Note propre enregistrée
    fireEvent.change(noteInput, {
      target: { value: 'Mémo anonymisé : friction 20-30s.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la note' }));
    expect(await screen.findByText('Mémo anonymisé : friction 20-30s.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    // Quitter le lecteur : la navigation 5 onglets réapparaît
    fireEvent.click(screen.getByRole('button', { name: 'Quitter le lecteur' }));
    const restoredMobileNav = await screen.findByRole('navigation', {
      name: 'Navigation mobile',
    });

    // Vérifier Accueil (progression réelle 1/1 parcours, 1/2 ressources)
    fireEvent.click(within(restoredMobileNav).getByRole('link', { name: 'Accueil' }));
    expect(await screen.findByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    // Vérifier Bibliothèque (favori + note visibles via onglets)
    fireEvent.click(within(restoredMobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Bibliothèque/i }));
    expect(await screen.findByText('Favoris locaux (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Mes notes/i }));
    expect(await screen.findByText('Notes personnelles (1)')).toBeInTheDocument();

    // Vérifier Plus -> Progression locale
    fireEvent.click(within(restoredMobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Progression locale/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Progression locale' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Positions de lecture enregistrées \(séparées\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/100% · sec-indications/i)).toBeInTheDocument();

    // Vérifier Plus -> Plan hebdomadaire (BR-05)
    fireEvent.click(screen.getByRole('button', { name: 'Retour à Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Plan hebdomadaire/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Plan hebdomadaire' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Aucun objectif pour cette semaine')).toBeInTheDocument();

    const planLabelInput = screen.getByLabelText('Intitulé de la session');
    fireEvent.change(planLabelInput, { target: { value: 'Revoir les 5 indications' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au plan' }));
    expect(await screen.findByText('Revoir les 5 indications')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ignoré' }));
    expect(await screen.findByText('Pénalités : 0')).toBeInTheDocument();

    // Bascule AR (RTL) sur les nouveaux écrans
    fireEvent.click(screen.getByRole('button', { name: 'Retour à Plus' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /العربية/i }));
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('heading', { level: 1, name: 'المزيد' })).toBeInTheDocument();
  });

  it('affiche explicitement une erreur IndexedDB sans la masquer (D-23)', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-ui-err-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);
    const service = createLocalApplicationService({
      preferences: repos.preferences,
      catalog: repos.catalog,
      progress: repos.progress,
      personalWorkspace: repos.personalWorkspace,
      backup: repos.backup,
      serializer: repos.serializer,
    });

    vi.spyOn(service, 'saveWeeklyPlanItem').mockRejectedValueOnce(
      new IspLearnError('STORAGE_WRITE_ERROR', 'Échec d’écriture IndexedDB simulé.'),
    );

    render(<App service={service} />);

    expect(
      await screen.findByText('Aucune formation locale enregistrée pour le moment'),
    ).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    fireEvent.click(screen.getByRole('button', { name: /Plan hebdomadaire/i }));

    expect(await screen.findByText('Aucun objectif pour cette semaine')).toBeInTheDocument();
    const labelInput = screen.getByLabelText('Intitulé de la session');
    fireEvent.change(labelInput, { target: { value: 'Session test erreur' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au plan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Échec d’écriture IndexedDB simulé.',
    );

    db.close();
    await db.delete();
  });
});
