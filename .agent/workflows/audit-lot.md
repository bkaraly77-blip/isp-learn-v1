---
description: Inspection en lecture seule avant toute modification de code pour un lot donné
---
# Workflow /audit-lot (Lecture seule)

1. Lire attentivement le périmètre du lot demandé et consulter `docs/reference/ISP-Learn_v1.0_Quick_Reference.md`.
2. Inspecter uniquement les fichiers existants concernés par le lot, **sans modifier aucun fichier**.
3. Lister :
   - Les fichiers qui devront être créés ou modifiés.
   - Les règles métier (BR-xx) et contraintes (WCAG, FR/AR RTL, 4 couches) applicables.
   - Les risques ou ambiguïtés éventuels.
4. S'arrêter et attendre la validation explicite avant d'exécuter `/implement-lot`.
