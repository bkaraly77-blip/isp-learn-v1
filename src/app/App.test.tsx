import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('ISP-Learn Phase 0 Socle', () => {
  it('affiche le titre technique minimal du socle', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { level: 1, name: /ISP-Learn — Socle Phase 0 prêt/i }),
    ).toBeInTheDocument();
  });
});
