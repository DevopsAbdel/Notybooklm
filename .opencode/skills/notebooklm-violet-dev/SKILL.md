---
name: notebooklm-violet-dev
description: Règles strictes d’architecture et conventions à respecter pour toute modification de l’extension NotebookLM Violet.
---

# NotebookLM Violet — règles de développement

Ce skill s’applique à **tout** changement du dépôt `Notybooklm`. Il complète `README.md`,
`docs/STATE.md`, `docs/RAPPORT_PROJET.md` et `docs/PLAN_EVOLUTION_NOTEBOOKLM_VIOLET.md`.

## 1. Identité non négociable

- Le nom affiché reste **« NotebookLM Violet »** partout : manifeste, interface, exports, journaux, textes i18n.
- Le thème reste **violet sombre** : primaire `#7C3AED`, secondaire `#8B5CF6`, fond `#0F172A`, surface `#1E293B`.
- Les clés de stockage historiques sont **conservées telles quelles** :
  - `notybooklm-violet:data`
  - `notybooklm-violet:queue`
- Aucune donnée utilisateur ne doit être envoyée à un serveur applicatif. Aucune télémétrie, aucun analytics, aucune clé d’API.
- La seule requête réseau autorisée est la lecture explicite d’un sitemap ou d’un flux demandé par l’utilisateur, avec `credentials: 'omit'` et permission d’hôte demandée par origine.

## 2. Stack obligatoire

- **WXT 0.21** (génération du manifeste depuis `entrypoints/`).
- **React 18** (composants fonctionnels et hooks).
- **TypeScript strict** : `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`.
- **Zéro `any`** : ESLint `no-explicit-any` est une erreur. Utiliser `unknown` puis affineur via type guards/Zod.
- **Tailwind CSS v3** + tokens définis dans `tailwind.config.js` **et** `assets/styles/global.css`.
- **Zustand** pour l’état React, **Zod 4** pour toute validation de données entrantes.
- Nouvelle dépendance uniquement si elle est justifiée dans le rapport/plan et ajoutée aux `devDependencies` quand elle sert au build/test.

## 3. Architecture à respecter

```text
Side Panel React  →  bus typé  →  Service Worker  →  content scripts
        │                              │                    │
        └── zustand + lib/storage ─────┴── chrome.storage.local
```

- `entrypoints/sidepanel/` : interface rapide (6 onglets existants). Toute nouvelle action passe par le bus, jamais par un accès direct à `chrome.storage` depuis un composant.
- `entrypoints/background.ts` : **routeur unique**. Tout message est validé puis délégué à `lib/`. Aucune logique métier longue dans le listener.
- `entrypoints/*.content/` : uniquement des interactions DOM. UI injectée **toujours** dans un Shadow Root via `createShadowRootUi` avec `cssInjectionMode: 'ui'`.
- `lib/` : logique métier, persistance, utilitaires. Aucun import depuis `components/` ou `entrypoints/`.
- `types/` : modèles et contrat de messages partagés. Aucune dépendance vers `lib/`.

## 4. Bus de messages

- Le contrat `BusResult<T> = { ok: true; data: T } | { ok: false; error: BusError }` dans `types/messages.ts` est **obligatoire**.
- Utiliser `ok()` / `fail()` ; jamais renvoyer une valeur brute ou lever une erreur non normalisée à travers le bus.
- Ajouter un nouveau message exige **trois** modifications cohérentes :
  1. type dans `BackgroundRequest` ou `ContentRequest`,
  2. entrée dans la map de réponse correspondante,
  3. `case` exhaustif dans le routeur concerné.
- `generateAlso` reste accepté mais non traité jusqu’à la Phase 5 ; ne pas le supprimer du contrat.

## 5. Stockage et migration

- Deux clés uniquement dans `chrome.storage.local` : `DONNEES_KEY` et `FILE_KEY` (`lib/defaults.ts`).
- Toute écriture passe par `lib/storage.ts`, avec validation Zod et écriture atomique.
- Toute évolution du schéma passe par `SCHEMA_VERSION` et `migrerDonnees()` ; **aucune perte de donnée utilisateur**.
- La file d’import est persistée séparément des données applicatives. La machine à états de `lib/queue.ts` est la source de vérité :
  - `pending → running → success | failed | cancelled` ;
  - une pause/annulation survenue pendant une action doit toujours gagner sur le résultat de l’action.

## 6. Sélecteurs DOM

- **Tous** les sélecteurs vivent dans `config/selectors.ts`. Aucun sélecteur en dur dans un content script, un composant ou un test de production.
- Ordre de stabilité respecté : `aria-label` / `role` / `data-*` → texte (`text=`, `text~=`, `text^=`) → classes générées en dernier recours.
- Utiliser exclusivement `lib/dom.ts` (`queryFirst`, `queryAll`, `waitForElement`, `waitForRemoval`, `typeIntoField`, `clickSafely`) pour interagir avec le DOM.
- Les erreurs de sélecteur doivent rester typées (`SelectorError`) et nommer la clé concernée.

## 7. i18n et accessibilité

- Tout texte visible passe par `lib/i18n.ts` (`t.*`). Aucune chaîne française codée en dur dans un composant ou un content script.
- Garder `html lang="fr"`, les rôles ARIA existants (`tablist`, `tab`, `tabpanel`, `progressbar`), les `aria-label` et `.nb-focus`.

## 8. Sécurité

- Permissions minimales dans `wxt.config.ts`. `optional_host_permissions` ne sont jamais accordées à l’installation.
- Valider toute URL avant d’ouvrir un onglet (`estUrlNotebook()` pour un carnet) ou de faire un `fetch`.
- `fetch` réseau : timeout, limite de taille, `credentials: 'omit'`, garde-fous sur le nombre de documents.
- Aucun `eval`, aucune exécution de code distant, aucune injection de style global dans une page tierce.

## 9. Validation avant livraison

Toujours exécuter, dans cet ordre :

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`npm run zip` est requis uniquement pour une release. `npm run dev` écrit dans `.output/chrome-mv3-dev`, `npm run build` dans `.output/chrome-mv3`.

## 10. Périmètre et séquencement

- Respecter la feuille de route `docs/PLAN_EVOLUTION_NOTEBOOKLM_VIOLET.md` : ne pas passer à une phase suivante sans validation explicite.
- Ne rien casser de la Phase 1 (import URLs/onglets/YouTube/sitemaps/carnets réels/doublons).
- Après chaque étape, mettre à jour `docs/STATE.md` avec ce qui est corrigé, ce qui reste et les risques résiduels.
- Ne pas committer sans demande explicite ; proposer un message de commit propre et attendre le feu vert.
