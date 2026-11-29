---
name: extension-vitest-qa
description: Patrons Vitest et mocks Chrome pour NotebookLM Violet — machine à états, backoff, migrations Zod, parseurs XML/RPC.
---

# NotebookLM Violet — tests Vitest et QA

## 1. Configuration

- `vitest.config.mjs` : environnement `node`, alias `~/` ↔ racine, `include: ['tests/**/*.test.ts']`.
- Script unique : `npm test` → `vitest run`.
- Zéro `any` dans les tests : `unknown` puis type guards/Zod.

## 2. Mocks Chrome

- `vi.stubGlobal('chrome', ...)` + `vi.unstubAllGlobals()` dans `afterEach`.
- `chrome.storage.local.get/set` : magasin en mémoire, retourner un `Record<string, unknown>`.
- `chrome.tabs.sendMessage` : simuler `CONTENT_PING` puis l'action ; permettre une mutation du storage **pendant** l'appel pour tester pause/annulation.
- `chrome.tabs.get` : renvoyer un onglet NotebookLM valide pour `estOngletCarnetOuvert()`.
- `chrome.alarms` : capturer `create('resume-queue', ...)` et déclencher `onAlarm` manuellement.
- `fetch` : stub avec `{ ok, status, headers.get, text }`, sans réseau réel.

## 3. Couverture attendue

- `lib/queue.ts` / `lib/importer.ts` : `pending → running → success|failed`, backoff + jitter, `SESSION_EXPIRED` non retenté, annulation concurrente, journal.
- `lib/storage.ts` : schéma v1 inchangé, ancien format migré, champs inconnus, données invalides non écrasées.
- `lib/feeds.ts` : sitemap, index, RSS, Atom, CDATA, XML invalide, limite 2 000 liens, permission refusée.
- Phase 2 : mappers RPC (valide/invalide), migration `schemaVersion: 2`, séparation des comptes Dexie, alarme de reprise.

## 4. Patterns

- Tester les fonctions pures directement ; pour la boucle, construire un faux storage puis appeler `demarrerBoucle()`.
- `vi.spyOn(Math, 'random')` pour un backoff déterministe ; `vi.spyOn(Date, 'now')` si nécessaire.
- Vérifier les **écritures intermédiaires** du storage, pas seulement l'état final (ex. présence d'un `running` avant `ADD_SOURCE`).
- Fixtures RPC anonymisées dans `tests/fixtures/`, jamais de token réel.

## 5. Checklist avant livraison

```bash
npm test && npm run typecheck && npm run lint && npm run build
```

- Ajouter un test pour chaque bug corrigé (règle anti-régression).
- CI à brancher plus tard : exécuter la même chaîne sur chaque PR.
