---
description: Implémentation strictement bornée d'un lot validé selon ISP-Learn v1.0
---
# Workflow /implement-lot (Implémentation bornée)

1. Vérifier que le lot respecte `.agent/rules/01-isp-learn-core-rules.md` (zéro Backend J1, 4 couches, Tailwind logique RTL, WCAG 2.2 AA).
2. Implémenter **uniquement** le périmètre défini dans le prompt du lot (aucune refactorisation opportuniste hors périmètre).
3. Écrire les tests unitaires (`Vitest`) et/ou composants (`React Testing Library`) exigés par le lot.
4. Enchaîner immédiatement avec `/verify-lot`.
