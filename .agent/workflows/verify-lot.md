---
description: Vérification complète (TypeScript, Lint, Build, Tests) et rapport honnête de fin de lot
---
# Workflow /verify-lot (Vérification & Rapport)

1. Exécuter les vérifications réelles :
   - Vérification TypeScript (`tsc --noEmit`)
   - Lint (`npm run lint`)
   - Tests (`npm run test`)
   - Build de production (`npm run build`)
2. Produire un rapport structuré indiquant honnêtement :
   - **Fichiers créés / modifiés** (liste exacte).
   - **Commandes exécutées et résultats réels** (succès / échecs).
   - **Tests automatisés passés**.
   - **Éléments NON testés** (ex. navigateur réel, NVDA/TalkBack/VoiceOver, mode avion physique).
   - **Limites connues ou anomalies restantes**.
3. Ne jamais déclarer une conformité WCAG ou Offline complète sans vérification réelle sur navigateur/appareil.
