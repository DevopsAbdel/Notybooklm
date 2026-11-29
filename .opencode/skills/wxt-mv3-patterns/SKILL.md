---
name: wxt-mv3-patterns
description: Pièges WXT 0.21 et Manifest V3 pour NotebookLM Violet (cycle de vie du Service Worker, alarms, Shadow Root, permissions optionnelles).
---

# NotebookLM Violet — patrons WXT 0.21 / MV3

## 1. Structure WXT

- `entrypoints/` génère le manifeste : ne jamais écrire `manifest.json` à la main.
- `wxt.config.ts` est la seule source des permissions, host permissions et `web_accessible_resources`.
- Alias `~/` ↔ racine du dépôt ; `npm run dev` écrit dans `.output/chrome-mv3-dev`, `npm run build` dans `.output/chrome-mv3`.
- `postinstall` exécute `wxt prepare` : relancer `npm install` après un changement de configuration.

## 2. Service Worker événementiel

- Le worker peut être suspendu à tout moment : **aucun état critique uniquement en RAM**.
- Données durables dans `chrome.storage.local` ; garde-fou transitoire `boucleActive` uniquement.
- Relance de la file : `onInstalled`, `onStartup`, actions de file et alarme `resume-queue` (1 min).
- Toute nouvelle tâche longue doit être relançable après réveil ; jamais de boucle `setInterval` nue.
- `chrome.runtime.onMessage` : répondre de façon asynchrone (`return true`) et normaliser toute exception en `fail('UNKNOWN', ...)`.

## 3. DOM et Service Worker

- `DOMParser` **n'existe pas** dans un Service Worker MV3 : utiliser `fast-xml-parser` (`lib/feeds.ts`).
- `fetch` réseau : timeout, limite de taille, `credentials: 'omit'`, permission d'hôte par origine.
- Content scripts : `createShadowRootUi` avec `cssInjectionMode: 'ui'` ; aucun style global injecté dans la page hôte.

## 4. Permissions

- Permissions installées minimales : `alarms`, `storage`, `tabs`, `sidePanel`, `scripting`, `activeTab`, `clipboardWrite`.
- `optional_host_permissions` ne sont jamais accordées à l'installation ; les demander par origine via `chrome.permissions.request()` lors d'un geste utilisateur.
- Toute URL envoyée à `chrome.tabs.create()` doit être validée (`estUrlNotebook()` pour un carnet).

## 5. Bus de messages

- `BusResult<T>` dans `types/messages.ts` est obligatoire ; `ok()` / `fail()` uniquement.
- Ajouter un message exige : type, entrée dans la map de réponse, `case` exhaustif dans le routeur.
- `generateAlso` reste accepté et inactif jusqu'à la Phase 5.

## 6. Validation

```bash
npm test && npm run typecheck && npm run lint && npm run build
```

Après un build, recharger l'extension dans `chrome://extensions` si elle est déjà chargée depuis `.output/chrome-mv3`.
