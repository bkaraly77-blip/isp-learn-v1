import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { createLocalApplicationService } from '../../core/application';
import { IspLearnDatabase, createDexieRepositories } from '../../core/infrastructure';

const NOW = '2026-12-12T10:00:00.000Z';

describe('LibraryPage — Phase 3 onglets, recherche locale, édition inline et confirmation suppression', () => {
  it('filtre favoris et notes, édite une note inline, confirme avant suppression et déplie le mode JSON avancé', async () => {
    const db = new IspLearnDatabase(
      `isp-learn-library-p3-${Math.random().toString(36).slice(2, 10)}`,
    );
    const repos = createDexieRepositories(db);

    await repos.catalog.saveResource({
      id: 'res-fav-1',
      slug: 'hygiene-mains',
      kind: 'LESSON',
      title: { fr: 'Hygiène des mains', ar: 'نظافة اليدين' },
      summary: { fr: 'Résumé.' },
      learningObjectives: [],
      domainIds: [],
      competencyIds: [],
      estimatedMinutes: 10,
      status: 'PUBLISHED',
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });

    await repos.catalog.saveResource({
      id: 'res-fav-2',
      slug: 'perfusion-securisee',
      kind: 'SHEET',
      title: { fr: 'Perfusion sécurisée', ar: 'التسريب الآمن' },
      summary: { fr: 'Résumé.' },
      learningObjectives: [],
      domainIds: [],
      competencyIds: [],
      estimatedMinutes: 12,
      status: 'PUBLISHED',
      version: '1.0.0',
      publishedAt: NOW,
      updatedAt: NOW,
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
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

    await service.toggleFavorite('res-fav-1');
    await service.toggleFavorite('res-fav-2');
    await service.savePersonalNote({
      resourceId: 'res-fav-1',
      body: 'Mémo SHA 30 secondes',
    });

    try {
      window.location.hash = '#/bibliotheque';
      render(<App service={service} />);

      // Onglet Favoris + recherche locale instantanée
      expect(await screen.findByText('Favoris locaux (2)')).toBeInTheDocument();
      const favSearch = screen.getByLabelText('Filtrer les favoris');
      fireEvent.change(favSearch, { target: { value: 'Perfusion' } });
      expect(screen.getByText('Perfusion sécurisée')).toBeInTheDocument();
      expect(screen.queryByText('Hygiène des mains')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Effacer le filtre' }));
      expect(screen.getByText('Hygiène des mains')).toBeInTheDocument();

      // Confirmation avant retrait d'un favori
      const removeButtons = screen.getAllByRole('button', { name: 'Retirer' });
      fireEvent.click(removeButtons[0]!);
      expect(screen.getByText('Confirmer ?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
      expect(await screen.findByText('Favoris locaux (1)')).toBeInTheDocument();

      // Onglet Mes notes + édition inline + garde-fou D-18 + suppression confirmée
      fireEvent.click(screen.getByRole('tab', { name: /Mes notes/i }));
      expect(await screen.findByText('Mémo SHA 30 secondes')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
      const editBox = screen.getByRole('textbox', { name: 'Modifier' });
      fireEvent.change(editBox, { target: { value: 'Patient: 0550112233' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/D-18 \/ BR-15/i);

      fireEvent.change(editBox, { target: { value: 'Mémo SHA mis à jour' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
      expect(await screen.findByText('Mémo SHA mis à jour')).toBeInTheDocument();

      // Onglet Sauvegarde & Import + tuiles + mode avancé replié par défaut
      fireEvent.click(screen.getByRole('tab', { name: /Sauvegarde & Import/i }));
      expect(await screen.findByText('État actuel de la base locale')).toBeInTheDocument();
      expect(screen.queryByLabelText('Ou coller un contenu JSON ISP-Learn v1')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Mode avancé/i }));
      expect(screen.getByLabelText('Ou coller un contenu JSON ISP-Learn v1')).toBeInTheDocument();
    } finally {
      db.close();
      await db.delete();
    }
  });
});
