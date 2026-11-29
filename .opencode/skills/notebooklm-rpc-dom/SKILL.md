---
name: notebooklm-rpc-dom
description: Couche RPC Google et repli DOM pour la Phase 2 de NotebookLM Violet (batchexecute, tokens, mappers Zod 4, sélecteurs centralisés).
---

# NotebookLM Violet — RPC Google et repli DOM

Cette skill s'applique dès que le code parle à NotebookLM au-delà des interactions DOM de la Phase 1.

## 1. Principe hybride

- **Source prioritaire : RPC interne** (`batchexecute`) capturé dans la session connectée de l'utilisateur.
- **Repli : DOM** lu dans la page via `config/selectors.ts` uniquement.
- Ne jamais inventer un `rpcid` : le capturer avec Chrome DevTools MCP (`Network` → `batchexecute`) et le documenter dans `lib/rpc/rpcids.ts`.

## 2. Tokens et session

- Extraire dynamiquement `SNlM0e`, `f.sid` et `bl` depuis la page chargée ; aucune valeur codée en dur.
- Respecter `authuser` : chaque compte reste isolé (`accountKey`) dans la persistance.
- Ne jamais journaliser les tokens ni les réponses brutes contenant des données utilisateur.
- Si un token est absent ou expiré : erreur typée `SESSION_EXPIRED`, non retentée automatiquement.

## 3. Encodage `batchexecute`

- Centraliser l'encodage/décodage dans `lib/rpc/codec.ts` (format `f.req` / `[[rpcid, payload, ...]]`).
- Utiliser `URLSearchParams` et `credentials: 'same-origin'` ; aucun envoi vers un domaine tiers.
- Timeout explicite, `AbortController`, limite de taille de réponse et gestion des erreurs HTTP.
- Un seul appel par lot logique ; aucun parallélisme non contrôlé sur la même session.

## 4. Mappers Zod 4

- Placer tous les mappers dans `lib/rpc/mappers.ts` avec `z.object(...).strict()`.
- Valider les tableaux JSON imbriqués **avant** de les mapper ; utiliser `z.tuple()` / `z.array()` plutôt que des indices bruts.
- Aucun indice de tableau (`[3][1][0]`) dans un composant React ou un content script : toujours passer par un mapper typé.
- Prévoir un mapper de repli qui renvoie `null` et remonte un code d'erreur, jamais `any`.

## 5. Repli DOM

- Respecter l'ordre de stabilité : `aria-label` → `role` → `data-*` → texte (`text=`, `text~=`, `text^=`) → classes générées.
- Ajouter les nouvelles entrées dans `config/selectors.ts` et les documenter dans le README.
- Passer exclusivement par `lib/dom.ts` (`queryFirst`, `queryAll`, `waitForElement`, `typeIntoField`, `clickSafely`).
- Si Google modifie son DOM, un seul fichier doit changer : `config/selectors.ts`.

## 6. Tests

- Fixtures JSON enregistrées depuis de vraies réponses (anonymisées) dans `tests/fixtures/rpc/`.
- Tester : décodage, mapper valide, mapper invalide, session expirée, fallback DOM.
- Aucun test ne doit dépendre d'une session Google réelle.
