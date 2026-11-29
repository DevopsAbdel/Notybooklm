# AGENTS.md — NotebookLM Violet

Règles d'or lues automatiquement dans ce dépôt. Elles complètent `README.md`,
`docs/STATE.md`, `docs/PLAN_EVOLUTION_NOTEBOOKLM_VIOLET.md` et
`docs/SETUP_OPENCODE_SKILLS_MCP.md`.

## Identité non négociable

- Nom affiché : **NotebookLM Violet**. Thème : violet sombre (`#7C3AED`, `#8B5CF6`, `#0F172A`, `#1E293B`).
- Clés historiques conservées : `notybooklm-violet:data` et `notybooklm-violet:queue`.
- 100 % local : aucune télémétrie, aucun analytics, aucune clé d'API, aucun serveur applicatif.
- Seul trafic réseau autorisé : sitemap/flux demandé par l'utilisateur (`credentials: 'omit'`) et, en Phase 2, appels `batchexecute` dans sa session Google.

## Stack

- WXT 0.21, React 18, TypeScript strict, zéro `any`, Tailwind CSS v3, Zustand, Zod 4.
- Vitest pour les tests, `fast-xml-parser` pour XML, `nanoid` pour les IDs.
- Dexie.js / IndexedDB uniquement dans le cadre validé de la Phase 2, sans remplacer les deux clés `chrome.storage.local`.

## Architecture

- `entrypoints/sidepanel/` → interface ; `entrypoints/dashboard/` → plein écran (Phase 2).
- `entrypoints/background.ts` → routeur unique, jamais de logique métier longue.
- `entrypoints/*.content/` → DOM uniquement, toujours dans un Shadow Root (`cssInjectionMode: 'ui'`).
- `lib/` → métier/persistance ; `types/` → contrats partagés ; `config/selectors.ts` → unique source des sélecteurs.
- Bus typé obligatoire : `BusResult<T>`, helpers `ok()` / `fail()`, `switch` exhaustif.

## Règles de sécurité et de qualité

- Valider toute URL avant ouverture d'onglet ou `fetch` ; permissions d'hôte optionnelles demandées par origine.
- Zéro sélecteur en dur : utiliser `lib/dom.ts` et nommer la clé dans `SelectorError`.
- Zéro chaîne visible codée en dur : tout passe par `lib/i18n.ts`.
- Accessibilité : rôles ARIA, navigation clavier, `.nb-focus`, `aria-label`.
- Toute évolution de schéma passe par `migrerDonnees()` et `-SCHEMA_VERSION`, sans perte de données.
- Avant livraison : `npm test && npm run typecheck && npm run lint && npm run build`.
- Ne pas committer sans demande explicite ; ne pas passer à la phase suivante sans feu vert.

## Charger la skill adaptée

| Module touché | Skill |
| :--- | :--- |
| Règles générales du dépôt | `notebooklm-violet-dev` |
| RPC Google, `batchexecute`, tokens, repli DOM | `notebooklm-rpc-dom` |
| WXT, manifeste, Service Worker, Shadow Root | `wxt-mv3-patterns` |
| Stockage, Zod, Dexie, migrations | `storage-zod-dexie` |
| UI violet sombre, Dashboard, accessibilité | `violet-ui-a11y` |
| Tests Vitest, mocks Chrome, QA | `extension-vitest-qa` |

## État

- Étape 0 + Phase 1 livrées ; stabilisation P0 livrée et poussée.
- Phase 2 (RPC, Dexie, `schemaVersion: 2`, Dashboard) **en attente de validation explicite**.
