import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../core/i18n';
import {
  formatColonLabel,
  formatLocaleDate,
  formatLocaleDateTime,
  formatLocalizedBytes,
} from '../utils/locale-format';
import { ToastProvider } from './ToastProvider';
import { useToast } from './toast-context';

function ToastHarness() {
  const { showToast } = useToast();
  return (
    <div>
      <button
        type="button"
        onClick={() => showToast({ message: 'Ressource publiée.', variant: 'success' })}
      >
        Déclencher succès
      </button>
      <button
        type="button"
        onClick={() => showToast({ message: 'Erreur simulée.', variant: 'error' })}
      >
        Déclencher erreur
      </button>
    </div>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ToastProvider & locale-format utilities', () => {
  it('affiche un toast accessible, le ferme manuellement et l’efface automatiquement après délai', () => {
    vi.useFakeTimers();

    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Déclencher succès' }));
    const statusToast = screen.getByRole('status');
    expect(statusToast).toHaveTextContent('Ressource publiée.');

    fireEvent.click(screen.getByRole('button', { name: 'Fermer la notification' }));
    expect(screen.queryByText('Ressource publiée.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Déclencher erreur' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Erreur simulée.');

    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.queryByText('Erreur simulée.')).not.toBeInTheDocument();
  });

  it('formate correctement les deux-points, tailles de fichiers et dates en FR et AR', () => {
    expect(formatColonLabel('Score', 'fr')).toBe('Score :');
    expect(formatColonLabel('النتيجة', 'ar')).toBe('النتيجة:');

    expect(formatLocalizedBytes(512, 'fr')).toBe('512 o');
    expect(formatLocalizedBytes(2048, 'fr')).toBe('2 Ko');
    expect(formatLocalizedBytes(2 * 1024 * 1024, 'fr')).toBe('2.00 Mo');

    expect(formatLocalizedBytes(512, 'ar')).toBe('512 ب');
    expect(formatLocalizedBytes(2048, 'ar')).toBe('2 ك.ب');
    expect(formatLocalizedBytes(2 * 1024 * 1024, 'ar')).toBe('2.00 م.ب');

    expect(formatLocaleDate('2026-12-12T10:00:00.000Z', 'fr')).toContain('2026');
    expect(formatLocaleDateTime('2026-12-12T10:00:00.000Z', 'ar').length).toBeGreaterThan(0);
  });
});
