import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('ISP-Learn Phase 1 — Navigation, accessibilité et états honnêtes J1', () => {
  it('affiche exactement les 5 destinations officielles sur mobile et desktop sans 6e onglet', () => {
    render(<App />);

    const expectedLabels = [
      'Accueil',
      'Formations',
      'Bibliothèque',
      'Veille scientifique',
      'Plus',
    ];

    const sidebarNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });

    const sidebarLinks = within(sidebarNav).getAllByRole('link');
    const mobileLinks = within(mobileNav).getAllByRole('link');

    expect(sidebarLinks).toHaveLength(5);
    expect(mobileLinks).toHaveLength(5);

    expect(sidebarLinks.map((link) => link.textContent)).toEqual(expectedLabels);
    expect(mobileLinks.map((link) => link.textContent)).toEqual(expectedLabels);
    expect(within(mobileNav).queryByText(/Assistant IA/i)).not.toBeInTheDocument();
  });

  it('fournit un lien d’évitement, un seul h1 par écran et un menu latéral réductible', () => {
    render(<App />);

    const skipLink = screen.getByRole('link', { name: 'Aller au contenu principal' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Accueil' })).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', { name: 'Réduire le menu latéral' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(toggleButton);

    const expandButton = screen.getByRole('button', { name: 'Développer le menu latéral' });
    expect(expandButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('affiche les états honnêtes sur Veille scientifique (cache vide) et Assistant IA (via Plus)', async () => {
    render(<App />);

    const mobileNav = screen.getByRole('navigation', { name: 'Navigation mobile' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Veille scientifique' }));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Veille scientifique' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Aucune fiche de veille en cache local')).toBeInTheDocument();

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Plus' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Plus' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Assistant IA/i }));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Assistant IA' })).toBeInTheDocument();
    expect(screen.getByText('Disponible en version connectée')).toBeInTheDocument();
    expect(
      screen.getByText(/aucune aide à la décision clinique, aucun diagnostic/i),
    ).toBeInTheDocument();
  });
});
