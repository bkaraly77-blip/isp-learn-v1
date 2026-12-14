import { describe, expect, it } from 'vitest';
import { HOSPITAL_SERVICES } from '../../core/domain/hospital-services';
import { getServiceAwarePromptSuggestions } from './service-prompts';

describe('getServiceAwarePromptSuggestions', () => {
  it('fournit exactement 3 suggestions valides en FR et AR pour chacun des 16 services hospitaliers', () => {
    expect(HOSPITAL_SERVICES).toHaveLength(16);

    for (const service of HOSPITAL_SERVICES) {
      for (const locale of ['fr', 'ar'] as const) {
        const suggestions = getServiceAwarePromptSuggestions(service.id, locale);
        expect(suggestions).toHaveLength(3);

        const ids = new Set(suggestions.map((item) => item.id));
        expect(ids.size).toBe(3);

        for (const item of suggestions) {
          expect(item.shortLabel.trim().length).toBeGreaterThan(3);
          expect(item.prompt.trim().length).toBeGreaterThan(15);
          // Garde-fou D-18 : aucune donnée patient fictive ou nominative
          expect(item.prompt).not.toMatch(/\b(?:M\.|Mme|Monsieur|Madame)\s+[A-Z]/);
          expect(item.prompt).not.toMatch(/\b\d{18}\b/);
          expect(item.prompt).not.toMatch(/mon patient|ce patient|cette patiente/i);
        }
      }
    }
  });

  it('retourne les 3 suggestions transversales par défaut sans service épinglé ou inconnu', () => {
    for (const candidate of [null, undefined, '', 'dom-inconnu']) {
      const fr = getServiceAwarePromptSuggestions(candidate, 'fr');
      const ar = getServiceAwarePromptSuggestions(candidate, 'ar');

      expect(fr).toHaveLength(3);
      expect(ar).toHaveLength(3);
      expect(fr[0]?.id).toBe('default-rag-fha');
      expect(ar[0]?.id).toBe('default-rag-fha');
      expect(fr[0]?.shortLabel).toBe('Étapes friction hydro-alcoolique');
      expect(ar[0]?.shortLabel).toBe('مراحل الفرك الكحولي');
    }
  });
});
