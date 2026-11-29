# Rapport technique détaillé — NotebookLM Violet

> **Date de l’analyse :** 29 novembre 2026  
> **Dépôt :** `D:\02_PRO_Individuel\02_Areas\02_Developpement\Repositories\Notybooklm`  
> **Remote :** `https://github.com/DevopsAbdel/Notybooklm.git`  
> **Branche :** `main`, alignée sur `origin/main` au commit `6ce3188`  
> **Auteur du dernier commit :** Devopsabdel `<devopsabdel@gmail.com>` — 28/11/2026  
> **Méthode :** analyse statique du code, lecture de `README.md`, `docs/STATE.md`, du manifeste généré, puis exécution de `npm install`, `npm run build`, `npm run typecheck`, `npm run lint` et `npm run zip`.

---

## 1. Synthèse exécutive

### 1.1 Ce qu’est le projet

**NotebookLM Violet** est une extension Chrome/Chromium **Manifest V3** dont l’objectif est de compléter l’usage de NotebookLM sans serveur tiers :

- import en masse d’URLs dans un carnet NotebookLM réel ;
- récupération des onglets ouverts, des liens d’une page, des sitemaps XML et des flux RSS/Atom ;
- extraction des vidéos d’une playlist YouTube ;
- file d’attente séquentielle persistée, avec retry/backoff, pause, annulation et journal ;
- bibliothèque locale (dossiers, tags, carnets, notes) et gestion de prompts favoris ;
- sauvegarde/import JSON validé et migré ;
- thème violet sombre, interface isolée dans des *Shadow Roots*.

**Principe de confidentialité :** toutes les données applicatives résident dans `chrome.storage.local`. Aucune télémétrie, aucun analytics, aucune clé d’API, aucun serveur applicatif. Le seul trafic réseau est la lecture explicite, par l’utilisateur, d’un sitemap ou d’un flux (`credentials: 'omit'`).

### 1.2 Verdict global

| Domaine | Appréciation |
|---|---|
| Architecture | **Bonne**. Séparation claire UI / service worker / content scripts, bus de messages typé, sélecteurs centralisés. |
| Typage et qualité statique | **Bonne**. TypeScript strict, Zod, aucun `any` autorisé par ESLint, `typecheck` et `lint` verts. |
| Sécurité / permissions | **Bonne intention**, mais surface d’autorisation optionnelle très large (`http(s)://*/*`) et une URL arbitraire peut être ouverte via `OPEN_NOTEBOOK_TAB`. |
| Robustesse fonctionnelle | **À corriger**. Un défaut de machine à états empêche la file d’enregistrer le résultat des imports. |
| Tests | **Faible**. Aucun test unitaire, aucun script `test`, aucun CI détecté. |
| Documentation | **Riche**, mais certains points sont périmés (chemin de sortie du mode dev, état `docs/STATE.md` corrigé en Phase 1). |

### 1.3 Forces majeures

1. **Bus de messages discriminé** (`types/messages.ts`) avec `BusResult<T>`, helpers `ok()` / `fail()` et normalisation des réponses invalides.
2. **Persistance versionnée** : deux clés seulement, schémas Zod `.strict()`, migration défensive `migrerDonnees()`.
3. **Sélecteurs DOM centralisés** dans `config/selectors.ts` (24 entrées) avec ordre de stabilité documenté et erreurs nommant la clé fautive.
4. **Isolation DOM** : badges NotebookLM/YouTube montés via `createShadowRootUi` (`cssInjectionMode: 'ui'`), aucun style global injecté dans les pages Google.
5. **Garde-fous réseau** : 5 Mo par document, 12 sitemaps imbriqués, 2 000 liens, timeout 12 s, permissions d’hôte demandées par origine.
6. **Accessibilité soignée** : `role="tablist"` / `tab` / `tabpanel`, navigation clavier, `aria-pressed`, `aria-label`, `role="progressbar"`, `:focus-visible`.

### 1.4 Point critique à traiter en priorité

> **`lib/importer.ts` : aucun élément de la file n’est jamais passé au statut `running`.**

- `appliquerResultat()` commence par `if (!element || element.status !== 'running') return file;` (`importer.ts:80`).
- `demarrerBoucle()` sélectionne un élément `pending`, sauvegarde `currentId` / `activeTabId`, puis appelle `ADD_SOURCE` sans modifier `element.status` (`importer.ts:186-188`).
- Une recherche sur tout le dépôt confirme qu’aucune affirmation `status: 'running'` n’est appliquée à un `ImportItem` — seul le **statut de la file** passe à `running`.
- **Conséquence :** le résultat de `ADD_SOURCE` est systématiquement ignoré. L’item reste `pending`, `attempts` reste à 0, `completedAt` reste `null`, la boucle resélectionne le même élément et peut renvoyer la même source plusieurs fois. La progression affichée dans l’UI ne peut pas aboutir normalement.

Correctif recommandé : passer l’item à `running` **avant** l’envoi de `ADD_SOURCE`, recharger la file après l’action, puis appliquer le résultat sur la version rechargée en préservant l’annulation/la pause survenue pendant l’appel.

---

## 2. Fiche d’identité du projet

| Élément | Valeur |
|---|---|
| Nom du package | `notebooklm-violet` |
| Nom affiché | **NotebookLM Violet** (`short_name` : `NotebookLM`) |
| Version | `1.0.0` |
| Type | `module`, `private: true` |
| Runtime | Node.js 20+ recommandé ; environnement validé ici : **Node 26.13.0 / npm 11.20.0** |
| Framework | **WXT 0.21.5** + `@wxt-dev/module-react` 1.1.5 |
| UI | React 18.3.1, TypeScript 5.9.3, Tailwind CSS 3.4.18, Zustand 5.0.8 |
| Validation | Zod 4.6.7 |
| IDs | nanoid 5.1.6 |
| Build | Vite 8.4.0 (via WXT) |
| DevDependency build | sharp 0.35.5 (`scripts/generate-icons.mjs` uniquement) |
| Lint/format | ESLint 9.39.1 + typescript-eslint 8.50.1, Prettier 3.7.4 |
| Schéma de données | `SCHEMA_VERSION = 1` |
| Clés de stockage | `notybooklm-violet:data`, `notybooklm-violet:queue` |
| Taille du build | **657,97 ko** non compressé, **207,74 ko** en archive ZIP |
| Volume source | ≈ **6 300 lignes** dans `entrypoints/`, `lib/`, `components/`, `config/`, `types/`, `scripts/` |
| Tests | **Aucun test automatisé** (`package.json` n’a pas de script `test`) |

### 2.1 Historique Git

```text
6ce3188 feat: audit étape 0 et import Phase 1        (28/11/2026, HEAD = origin/main)
c58629a fix(deps): met à jour zod et sharp pour corriger les vulnérabilités
badeabb feat: creation initiale de NotybookLM Violet (extension Chrome MV3)
```

Le commit de Phase 1 touche 24 fichiers (+1 389 / -88), principalement `ImportTab.tsx` (+431), `config/selectors.ts` (+122), `notebooklm.content/index.ts` (+152), et crée `lib/feeds.ts`, `lib/notebooks.ts`, `lib/discovered.ts`, `lib/page-links.ts`, `lib/permissions.ts`, `docs/STATE.md`.

### 2.2 Commandes disponibles

```bash
npm install       # postinstall : wxt prepare (génère .wxt/tsconfig.json)
npm run dev       # WXT watch → .output/chrome-mv3-dev
npm run build     # build production → .output/chrome-mv3
npm run zip       # build + archive → .output/notebooklm-violet-1.0.0-chrome.zip
npm run typecheck # tsc --noEmit
npm run lint      # eslint .
npm run format    # prettier --write .
npm run icons     # régénère les 5 PNG depuis assets/notybooklm-logo.svg
```

### 2.3 Validations exécutées le 29/11/2026

| Commande | Résultat |
|---|---|
| `npm install` | 3 paquets mis à jour, 0 vulnérabilité, `wxt prepare` OK |
| `npm run build` | OK en 4,7 s — 4 entrypoints (background, notebooklm, sidepanel, youtube) |
| `npm run typecheck` | OK, zéro erreur |
| `npm run lint` | OK, zéro erreur |
| `npm run zip` | OK en 11,5 s — archive 207 736 octets |
| `git status` | Arbre propre, `main` aligné sur `origin/main` |

---

## 3. Architecture générale

### 3.1 Vue d’ensemble

```text
┌────────────────────────── Side Panel React ────────────────────────────┐
│ main.tsx → App.tsx → 6 onglets :                                      │
│   Import | Onglets | YouTube | Bibliothèque | Prompts | Paramètres     │
│ État : zustand (lib/store.ts) → lib/storage.ts → chrome.storage.local  │
│ Textes : lib/i18n.ts | UI : components/ui/*, components/library/*      │
└──────────────────────────────┬─────────────────────────────────────────┘
                               │ sendToBackground() — types/messages.ts
                               ▼
┌────────────────── Service Worker (entrypoints/background.ts) ─────────┐
│ switch exhaustif sur 23 BackgroundRequest                            │
│ File séquentielle : lib/importer.ts + lib/queue.ts                    │
│ Découverte : lib/feeds.ts, lib/page-links.ts, lib/discovered.ts       │
│ Carnets réels : lib/notebooks.ts | Onglets : lib/tabs.ts              │
│ Injection : lib/scripts.ts, lib/inject.ts | YouTube : lib/youtube.ts  │
│ Persistance : lib/storage.ts (2 clés, schémas Zod, migration)         │
└───────────────┬──────────────────────────────┬─────────────────────────┘
                │ sendToTab()                  │ sendToTab()
                ▼                              ▼
┌───────────────────────────┐   ┌───────────────────────────────────────┐
│ notebooklm.content        │   │ youtube.content                       │
│ Badge ✦ (Shadow Root)     │   │ Badge ✦ (Shadow Root)                │
│ ADD_SOURCE                │   │ CONTENT_EXTRACT_PLAYLIST             │
│ CONTENT_INJECT_PROMPT     │   │ Défilement borné + dédup videoId     │
│ CONTENT_LIST_NOTEBOOKS    │   │                                       │
│ CONTENT_LIST_SOURCES      │   │                                       │
└───────────────┬───────────┘   └──────────────────┬────────────────────┘
                └────────── config/selectors.ts ───┘
                     (24 clés, source unique des sélecteurs)
```

### 3.2 Couches et responsabilités

| Couche | Fichiers clés | Responsabilité |
|---|---|---|
| Interface | `entrypoints/sidepanel/*`, `components/*`, `lib/store.ts`, `lib/i18n.ts` | 6 onglets, formulaires, filtres, toasts, état réactif |
| Orchestration | `entrypoints/background.ts`, `lib/importer.ts`, `lib/queue.ts` | Routage des messages, file d’import, retry/backoff |
| Interaction DOM | `entrypoints/*.content/index.ts`, `config/selectors.ts`, `lib/dom.ts` | Ajout de source, injection de prompt, lecture de carnets/sources, extraction YouTube |
| Persistance | `lib/storage.ts`, `lib/defaults.ts`, `lib/backup.ts` | Schémas Zod, migration, écriture atomique, export/import |
| Découverte | `lib/feeds.ts`, `lib/page-links.ts`, `lib/discovered.ts`, `lib/permissions.ts` | Sitemaps/RSS/Atom, liens de page, déduplication, permissions |
| Utilitaires | `lib/urls.ts`, `lib/tabs.ts`, `lib/scripts.ts`, `lib/errors.ts`, `lib/toast.ts`, `lib/download.ts` | Normalisation d’URL, onglets, injection de script, erreurs, notifications |

### 3.3 Manifeste généré

Le fichier `.output/chrome-mv3/manifest.json` produit par le build contient :

```json
{
  "manifest_version": 3,
  "name": "NotebookLM Violet",
  "version": "1.0.0",
  "permissions": ["storage", "tabs", "sidePanel", "scripting", "activeTab", "clipboardWrite"],
  "host_permissions": [
    "https://notebooklm.google.com/*",
    "https://notebook.google.com/*",
    "https://www.youtube.com/*"
  ],
  "optional_host_permissions": ["https://*/*", "http://*/*"],
  "background": { "service_worker": "background.js" },
  "side_panel": { "default_path": "sidepanel.html" },
  "content_scripts": [
    { "matches": ["https://notebook.google.com/*", "https://notebooklm.google.com/*"],
      "js": ["content-scripts/notebooklm.js"] },
    { "matches": ["https://www.youtube.com/*"], "js": ["content-scripts/youtube.js"] }
  ],
  "web_accessible_resources": [
    { "resources": ["content-scripts/notebooklm.css"], "use_dynamic_url": true, ... },
    { "resources": ["content-scripts/youtube.css"], "use_dynamic_url": true, ... }
  ]
}
```

### 3.4 Décisions techniques structurantes

- **WXT 0.21 + module React** : `entrypoints/` pilote la génération du manifeste ; aucun `background` ni `side_panel` n’est écrit à la main.
- **TypeScript strict** : `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters` ; `tsconfig.json` étend `.wxt/tsconfig.json` généré par `wxt prepare`.
- **Aucun `any`** : ESLint `no-explicit-any: error` ; les réponses de bus sont normalisées via `unknown`.
- **Service Worker sans état durable en mémoire** : seul `boucleActive` est transitoire ; file, progression et erreurs sont dans `chrome.storage.local`.
- **Permissions minimales à l’installation** ; hôtes arbitraires optionnels demandés par origine lors d’une action explicite.
- **Parseur XML local** : `lib/feeds.ts` n’utilise ni `DOMParser` (absent du Service Worker MV3) ni dépendance externe.
- **CSS confiné** : `createShadowRootUi` + `cssInjectionMode: 'ui'` ; tokens définis à la fois dans `tailwind.config.js` et `assets/styles/global.css` (`:root, :host`).

---

## 4. Modèle de données et persistance

### 4.1 Entités (`types/models.ts`)

| Type | Champs principaux |
|---|---|
| `Id` | `string` généré par `nanoid()` |
| `Folder` | `id`, `name`, `parentId: Id \| null`, `createdAt` |
| `Tag` | `id`, `name`, `color: TagColor` (8 couleurs), `createdAt` |
| `Notebook` | `id`, `title`, `url`, `folderId`, `tagIds`, `notes`, `createdAt`, `updatedAt` |
| `Prompt` | `id`, `title`, `content`, `tagIds`, `favorite`, `createdAt`, `updatedAt` |
| `Settings` | `importDelayMs`, `jitterMs`, `maxAttempts`, `timeoutMs`, `scrollDelayMs`, `maxScrollSteps`, `includeAllWindows` |
| `AppData` | `schemaVersion`, `folders`, `tags`, `notebooks`, `prompts`, `settings`, `seeded` |
| `ImportItem` | `id`, `url`, `title`, `status`, `attempts`, `error`, `createdAt`, `nextAttemptAt`, `completedAt` |
| `ImportQueue` | `schemaVersion`, `status: idle\|running\|paused`, `items`, `activeTabId`, `currentId`, `updatedAt` |
| `RealNotebook` | `id`, `title`, `url`, `role: owner\|editor\|viewer\|unknown` |
| `SourceRef` | `url`, `title`, `kind: url\|pdf\|video\|file\|unknown` |
| `PlaylistVideo` / `PlaylistExtraction` | `videoId`, `title`, `url`, `duration`, `available` / `playlistId`, `title`, `videos`, `truncated` |
| `TabInfo` | `tabId`, `title`, `url`, `favIconUrl` |
| `DiscoveredLink` | `url`, `title`, `domain`, `origin: sitemap\|feed\|page` |

`ImportStatus` = `pending | running | success | failed | cancelled`.  
`ImportErrorCode` = `SELECTOR_NOT_FOUND`, `SESSION_EXPIRED`, `PAGE_NOT_READY`, `TIMEOUT`, `NO_NOTEBOOK_TAB`, `CONTENT_SCRIPT_UNAVAILABLE`, `NETWORK_OR_DOM_ERROR`, `UNKNOWN`.

### 4.2 Valeurs par défaut (`lib/defaults.ts`)

| Paramètre | Défaut |
|---|---|
| `SCHEMA_VERSION` | 1 |
| `notybooklm-violet:data` | clé de stockage des données |
| `notybooklm-violet:queue` | clé de stockage de la file |
| `importDelayMs` | 1 500 ms |
| `jitterMs` | 300 ms |
| `maxAttempts` | 3 |
| `timeoutMs` | 15 000 ms |
| `scrollDelayMs` | 350 ms |
| `maxScrollSteps` | 40 |
| `includeAllWindows` | `false` |

`creerDonneesInitiales()` crée 5 prompts d’exemple (dont un favori) et positionne `seeded: true`.

### 4.3 Validation et migration (`lib/storage.ts`)

Tous les schémas principaux utilisent `.strict()` : **les champs inconnus sont rejetés**.

- `appDataSchema` exige `schemaVersion: z.literal(1)`.
- `reglagesSchema` borne les valeurs : délai 0–60 000 ms, jitter 0–10 000 ms, tentatives 1–10, timeout 1 000–120 000 ms, pas de défilement 1–200.
- `erreurImportSchema`, `elementFileSchema`, `fileSchema` valident la file.
- `ancienSchema` est volontairement souple (`.passthrough()`, champs optionnels) pour la migration.

**`migrerDonnees(brut)` :**

1. `appDataSchema.safeParse()` si succès → données inchangées ;
2. sinon `ancienSchema.safeParse()` → reconstruction avec valeurs par défaut (`parentId ?? null`, `tagIds ?? []`, couleur repli `#8B5CF6`, `seeded ?? true`, réglages fusionnés) ;
3. `appDataSchema.parse()` final et avertissement `Schéma X migré vers la version 1.` ;
4. échec → `StorageError('SCHEMA_INVALID')`.

**API de stockage :**

| Fonction | Comportement |
|---|---|
| `chargerDonnees()` | Crée des données initiales si la clé est absente ; **ne jamais écraser des données existantes invalides** (lève `LOAD_FAILED`) |
| `sauvegarderDonnees()` | Validation Zod puis une seule écriture `chrome.storage.local.set()` |
| `chargerFile()` | Crée une file vide si absente ; **réinitialise silencieusement** une file corrompue |
| `sauvegarderFile()` | Met à jour `updatedAt`, valide, écrit |
| `surveillerStockage()` | `chrome.storage.onChanged` filtré sur les deux clés, retourne un désabonnement |

### 4.4 Store React (`lib/store.ts`)

`useAppStore` expose `data`, `queue`, `chargement`, `erreur`, `initialiser()`, `modifierDonnees()`, `actualiserFile()`.

- `initialiser()` charge les deux clés en parallèle (`Promise.all`) et installe **une seule fois** l’abonnement au stockage (garde-fou sous `React.StrictMode`).
- `modifierDonnees()`copie profondément l’état, applique la mutation, repasse par `migrerDonnees().data`, puis écrit.
- `enFile()` sérialise les écritures du store via une promesse globale `chaineEcritures`.

### 4.5 Sauvegarde JSON (`lib/backup.ts`)

| API | Détail |
|---|---|
| `serialiserBackup()` | JSON indenté, force `schemaVersion` courant et `exportedAt` ISO |
| `nomFichierBackup()` | `notebooklm-violet-backup-AAAA-MM-JJ.json` |
| `analyserBackup()` | `JSON.parse`, retrait de `exportedAt`, migration Zod ; erreurs `BACKUP_INVALID_JSON` / `BACKUP_INVALID_SHAPE` |
| `fusionnerDonnees()` | Concatène les listes, **rémappe les IDs en conflit** et réécrit les références, **conserve les paramètres courants**, `seeded: true` |

Le mode « Remplacer » écrase intégralement l’état en une seule écriture ; l’aperçu et le libellé du bouton sont explicites.

---

## 5. Bus de messages typé

### 5.1 Contrat (`types/messages.ts`)

```ts
type BusResult<T> = { ok: true; data: T } | { ok: false; error: BusError };
```

- Helpers `ok(data)`, `fail(code, message)`.
- `sendToBackground<K>()` / `sendToTab<K>()` envoient puis normalisent ; une réponse invalide devient `fail('INVALID_RESPONSE')`.
- `requireSuccess<T>()` lève `"CODE: message"` si échec (helper disponible mais non utilisé dans les entrypoints).
- `isBackgroundRequest()` / `isContentRequest()` vérifient seulement la présence d’un `type: string` — validation runtime minimale.
- `estResult()` vérifie la cohérence `ok` / `error` mais **pas le type de `data`**.

### 5.2 Requêtes vers le Service Worker (23 types)

| Catégorie | Types |
|---|---|
| État | `PING`, `GET_APP_DATA`, `GET_QUEUE` |
| Interface | `OPEN_SIDE_PANEL` |
| Import | `ENQUEUE_URLS` (urls, titles, tabId, notebookUrl, `generateAlso`) |
| Carnets réels | `LIST_REAL_NOTEBOOKS(openIfMissing)`, `LIST_NOTEBOOK_SOURCES(notebookUrl)` |
| Découverte | `FETCH_LINK_FEED(url)`, `EXTRACT_PAGE_LINKS` |
| File | `QUEUE_PAUSE`, `QUEUE_RESUME`, `QUEUE_CANCEL_ALL`, `QUEUE_CANCEL_ITEM`, `QUEUE_RETRY_FAILED`, `QUEUE_CLEAR_FINISHED`, `QUEUE_EXPORT_LOG` |
| Onglets | `LIST_TABS`, `GET_ACTIVE_TAB`, `FIND_NOTEBOOK_TAB`, `LIST_NOTEBOOK_TABS`, `OPEN_NOTEBOOK_TAB` |
| Actions page | `EXTRACT_PLAYLIST(tabId)`, `INJECT_PROMPT(tabId, text)` |

`generateAlso` est accepté par le type et envoyé par `ImportTab`, mais **non transmis** par le background et non traité : fonction réservée à la Phase 5 (Studio).

### 5.3 Requêtes vers les content scripts (6 types)

`CONTENT_PING`, `ADD_SOURCE(url, itemId)`, `CONTENT_INJECT_PROMPT(text)`, `CONTENT_EXTRACT_PLAYLIST`, `CONTENT_LIST_NOTEBOOKS`, `CONTENT_LIST_SOURCES`.

### 5.4 Routage dans `background.ts`

`traiter(message)` est un `switch` exhaustif qui délègue tous les cas aux modules `lib/`. Le listener `onMessage` :

1. filtre via `isBackgroundRequest()` ;
2. intercepte `OPEN_SIDE_PANEL` avant `traiter()` (le `case` dans `traiter()` renvoie `NOT_IMPLEMENTED` et n’est jamais atteint) ;
3. répond de façon asynchrone (`return true`) ;
4. convertit toute exception en `fail('UNKNOWN', message)`.

`OPEN_SIDE_PANEL` utilise `sender.tab.id` et appelle `chrome.sidePanel.open({ tabId })` ; si le message ne vient pas d’un onglet, il répond `NO_ACTIVE_TAB`.

---

## 6. Entrypoints

### 6.1 Service Worker — `entrypoints/background.ts` (134 lignes)

**Cycle de vie :**

- `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` ;
- `demarrerBoucle()` ;
- `initialiser()` est enregistré sur `onInstalled` **et** `onStartup` ; il n’est pas appelé directement ;
- `onMessage` routant tous les messages typés.

**Limite :** aucun `chrome.alarms`. Après suspension du Service Worker MV3, une file laissée `running` n’est relancée que par `ENQUEUE_URLS`, une action de file, `onStartup` ou `onInstalled`. Les erreurs d’initialisation sont uniquement journalisées en console (`console.error`).

### 6.2 Content script NotebookLM — `entrypoints/notebooklm.content/index.ts` (250 lignes)

**Rôle :** badge flottant ✦ qui ouvre le side panel, et exécution des interactions DOM.

| Fonction | Comportement |
|---|---|
| `ajouterSource(url)` | Attend `pageLoaded`, détecte `sessionExpired`, clique sur « Ajouter une source », choisit l’option « Site web », saisit l’URL, confirme, attend la fermeture du dialogue |
| `injecterPrompt(texte)` | Attend `chatInput` puis `typeIntoField()` — **le prompt est saisi mais pas envoyé** |
| `listerCarnets()` | Lit les cartes de la page d’accueil, déduplique via `cleUrl()`, exige un lien `/notebook/`, détermine le rôle via regex FR/EN |
| `listerSources()` | Lit le panneau Sources, déduplique, calcule le type (`video`, `pdf`, `file`, `url`, `unknown`) |

`DELAI_ATTENTE = PARAMETRES_DEFAUT.timeoutMs` (15 s) est une **constante statique** : le réglage utilisateur `timeoutMs` modifiable dans l’UI n’est pas utilisé ici.

**Limites :** `pageLoaded` a `body` en dernier repli (peut résoudre trop tôt) ; `sourceDialog` contient un `[role="dialog"]` générique ; `urlInput` contient `input[type="url"]` générique ; `ADD_SOURCE` reçoit `itemId` mais ne l’utilise pas ; le listener n’a pas de `.catch()` sur son `.then(sendResponse)`.

### 6.3 Content script YouTube — `entrypoints/youtube.content/index.ts` (141 lignes)

**Algorithme d’extraction :**

1. `identifiantPlaylist(window.location.href)` ;
2. lecture de `maxScrollSteps` / `scrollDelayMs` depuis le stockage ;
3. boucle de défilement : arrêt après 3 comptages stables, pas de `max(200, 80 % de la hauteur)` ;
4. `truncated = stable < 3` remonté à l’UI ;
5. pour chaque vidéo : lien canonique `https://www.youtube.com/watch?v=<id>`, dédup par `videoId`, titre nettoyé, durée, `available` déterminé par un préfixe FR/EN (`deleted`, `private`, `supprim`, `indisponible`, …) ;
6. timeout global de 60 s côté background (`lib/youtube.ts`).

**Limites :** le manifeste n’injecte le script que sur `www.youtube.com` alors que `identifiantPlaylist()` accepte aussi `m.youtube.com` ; deux messages d’erreur sont codés en dur au lieu d’utiliser `t.*`.

### 6.4 Side panel

#### Bootstrap et coque

- `index.html` : `lang="fr"`, `<div id="root">`, script `main.tsx`.
- `main.tsx` : import du CSS global, `installerGestionnaireErreurs()` (toasts sur `error` / `unhandledrejection`), rendu `React.StrictMode`.
- `App.tsx` : 6 onglets, `role="tablist"` / `tab` / `tabpanel`, navigation flèches gauche/droite avec boucle modulo, en-tête sticky avec `Logo`, `<Toasts />`. L’onglet actif n’est pas persisté entre deux ouvertures ; pas de *roving tabindex* ni de touches `Home`/`End`.

#### Onglet Import — `ImportTab.tsx` (633 lignes, le plus gros fichier)

État local : texte saisi, onglets NotebookLM, carnet cible, carnets réels, sources du carnet, liens découverts, sélection, filtre de domaine, URL de flux, drapeaux d’occupation, `inclureDoublons`.

Dérivés `useMemo` : analyse des URLs (valides / doublons / invalides), doublons vs sources réelles, URLs à importer, domaines, liens visibles.

Flux :

1. saisir des URLs (séparation espaces / virgules / points-virgules / lignes) ;
2. choisir un **carnet réel** (titre + rôle) ou un onglet en repli ;
3. les sources du carnet sont chargées automatiquement pour la détection des doublons (exclues par défaut) ;
4. « Générer aussi » est visible mais **désactivé** (Phase 5) ;
5. « Ajouter à la file d’import » → `ENQUEUE_URLS` ;
6. découverte : URL sitemap/RSS/Atom (permission d’hôte demandée avant `FETCH_LINK_FEED`) ou « Lire les liens de la page active » (`EXTRACT_PAGE_LINKS`) ;
7. filtre par domaine, cases à cocher, ajout à la file ;
8. gestion de la file : pause / reprise / annuler tout / annuler un item / relancer les échecs / nettoyer / exporter le journal (`notebooklm-violet-journal-AAAA-MM-JJ.txt`).

**Limites :** aucun nouvel onglet n’est créé au chargement (uniquement via « Actualiser les carnets ») ; les échecs de `LIST_NOTEBOOK_SOURCES` sont silencieux (doublons alors non détectés) ; aucune virtualisation des listes (jusqu’à 2 000 liens) ; libellé `URLs` codé en dur.

#### Onglet Onglets — `TabsTab.tsx` (185 lignes)

`LIST_TABS { allWindows }`, filtrage texte titre/URL, sélection multiple, `ENQUEUE_URLS` avec URLs et titres. Les onglets système (`chrome://`, `about:`, `file://`, …) et NotebookLM sont exclus par `filtrerOnglets()`. Changer la portée « Toutes les fenêtres » ne déclenche pas de re-fetch automatique.

#### Onglet YouTube — `YoutubeTab.tsx` (195 lignes)

Détection de playlist via l’URL de l’onglet actif ; abonnements à `chrome.tabs.onActivated` et `onUpdated` **correctement nettoyés** au démontage ; extraction, sélection des vidéos disponibles, avertissement si `truncated`, ajout à la file.

#### Onglet Bibliothèque — `LibraryTab.tsx` (23 lignes)

Composition de trois gestionnaires :

- `FolderManager` : dossiers à un niveau, suppression des enfants directs et remise à `null` des carnets concernés ;
- `TagManager` : 8 couleurs, suppression du tag dans carnets **et** prompts ;
- `NotebookManager` : CRUD, recherche, filtres dossier + tag, tri, ouverture de l’URL.

**Limite structurante :** cette bibliothèque est un **miroir local indépendant** des vrais carnets NotebookLM. Les `RealNotebook` lus dans la page ne sont pas persistés (`SCHEMA_VERSION` reste à 1).

#### Onglet Prompts — `PromptsTab.tsx` (317 lignes)

CRUD, favoris, filtres tag/recherche, copie presse-papiers avec retour visuel (1 500 ms), injection via `FIND_NOTEBOOK_TAB` + `INJECT_PROMPT`, 5 exemples initiaux. « Rétablir les 5 exemples » **ajoute** les exemples au lieu de remplacer la liste (clics répétés = doublons).

#### Onglet Paramètres — `SettingsTab.tsx` (227 lignes)

6 champs numériques + `includeAllWindows`, validation locale, export/import JSON avec aperçu « Fusionner » / « Remplacer », carte confidentialité, bouton de réinitialisation avec `window.confirm`.

**Limite :** le message d’erreur de validation des champs réutilise `t.settings.invalidFile`, libellé prévu pour un JSON invalide. Le remplacement destructif repose uniquement sur l’aperçu + le bouton, sans `confirm`.

#### Composants UI partagés

`Button` (variantes primaire/secondaire/danger + spinner), `Card`, `EmptyState`, `Icon` (29 SVG inline), `Logo`, `ProgressBar` (ARIA complet), `Toasts` (auto-dismiss après 4 500 ms). `aria-label` de `Toasts` figés en français.

---

## 7. Fonctionnalités détaillées

### 7.1 Sources de données

| Source | Module | Mécanisme | Garde-fous |
|---|---|---|---|
| Texte collé | `lib/urls.ts` | Découpe `/[\s,;]+/`, normalisation, statut valide/doublon/invalide | http(s) uniquement, fragment supprimé |
| Onglets | `lib/tabs.ts` | `chrome.tabs.query`, filtrage des prefixes système et de NotebookLM | portée fenêtre courante / toutes fenêtres |
| Liens de page | `lib/page-links.ts` | `chrome.scripting.executeScript` via `activeTab` | sélecteurs transmis depuis `config/selectors.ts` |
| Sitemap / RSS / Atom | `lib/feeds.ts` | `fetch` + parseur regex local | 5 Mo, 12 sitemaps, 2 000 liens, 12 s, `credentials: 'omit'` |
| Playlist YouTube | `lib/youtube.ts` + content script | Défilement borné, dédup `videoId` | 40 pas × 350 ms, timeout 60 s |
| Carnets réels | `lib/notebooks.ts` + content script | Lecture de la page d’accueil et du panneau Sources | onglet créé uniquement sur action explicite |
| Prompts | `lib/inject.ts` + content script | Saisie dans `chatInput`, événements `input`/`change` | timeout 10 s, validation du domaine |

### 7.2 Détection des doublons

`cleUrl()` (`lib/discovered.ts`) normalise : origine en minuscules + `pathname` sans slash final + `query`, en ignorant le fragment. `estDejaPresent()` compare cette clé aux `SourceRef` du carnet cible. **Comparaison d’URL strictement normalisée**, pas de similarité sémantique (réservé à une phase ultérieure).

### 7.3 File d’attente

- Ajout : déduplication des statuts actifs (`pending` / `running`) par URL ; passage de la file `idle` → `running`.
- Traitement : séquentiel, `prochainElement()` trié par `createdAt`, backoff `importDelayMs × 2^(tentatives-1)` + jitter, plafonné à 60 s.
- Erreurs : `SESSION_EXPIRED` **non retentée** (reconnexion nécessaire) ; les autres sont retentées jusqu’à `maxAttempts`.
- Contrôles : pause, reprise, annulation globale ou par élément, relance des échecs, nettoyage des terminés, export du journal.
- Persistance : `chrome.storage.local` ; la boucle est relancée au démarrage/installation.

> Voir §1.4 : le statut `running` n’est jamais appliqué à l’item, ce qui neutralise `appliquerResultat()`.

### 7.4 Style et identité visuelle

- Tokens violet sombre : primaire `#7C3AED`, secondaire `#8B5CF6`, fond `#0F172A`, surface `#1E293B`, bordure `#334155`, texte `#F1F5F9`.
- `color-scheme: dark`, `.nb-focus` (focus visible), `.nb-carte`, `.nb-bouton`, `.nb-champ`, barres de défilement discrètes.
- Polices : `Inter, system-ui, …` — aucun fichier Inter embarqué, la pile de repli est utilisée.
- Icônes PNG 16/32/48/96/128 générées depuis `assets/notybooklm-logo.svg` via `sharp`.

---

## 8. Qualité, risques et dette technique

### 8.1 Criticité élevée

| # | Risque | Impact | Localisation |
|---|---|---|---|
| **R1** | Statut `running` jamais positionné sur un `ImportItem` alors que `appliquerResultat()` l’exige | Résultats d’import ignorés, boucle répétée, progression bloquée | `lib/importer.ts:80, 186-192` ; `lib/queue.ts` |
| **R2** | Aucun `chrome.alarms` ; relance de la file dépendante de peu de déclencheurs | File `running` bloquée après suspension du Service Worker MV3 | `entrypoints/background.ts:95-106`, `lib/importer.ts:143-202` |
| **R3** | Parseur XML par regex, sans parser | Échecs sur namespaces/CDATA/imbrications ; `String.fromCodePoint()` peut lever `RangeError` | `lib/feeds.ts` |
| **R4** | `OPEN_NOTEBOOK_TAB` accepte une URL arbitraire sans validation `estUrlNotebook()` | Ouverture d’onglet arbitraire depuis un message | `entrypoints/background.ts:79-82` |
| **R5** | Aucun test automatisé ni CI | Aucune couverture sur backoff, migration, regex XML, machine à états | `package.json`, absence de `test` |

### 8.2 Criticité moyenne

| # | Risque | Détail |
|---|---|---|
| R6 | Concurrence d’écritures | `store.enFile()` sérialise le store mais le brouillon est calculé avant l’entrée dans la file ; `chargerDonnees()` et `sauvegarderFile()` écrivent hors de cette file |
| R7 | Permissions optionnelles très larges | `https://*/*` + `http://*/*` dans le manifeste ; atténuées par `chrome.permissions.request()` par origine |
| R8 | Schémas stricts et `z.literal(1)` | Une version future sera rejetée ; la migration reconstruit les champs connus et perd les inconnus |
| R9 | File corrompue réinitialisée silencieusement | Perte de l’historique d’import |
| R10 | Sélecteurs fragiles | Replis génériques (`body`, `[role="dialog"]`, `input[type="url"]`, `textarea`, `main`) ; `text~=` scanne `*` |
| R11 | Incohérence de domaines | `estUrlNotebook()` accepte les sous-domaines alors que les host permissions et `matches` ciblent les domaines exacts ; `m.youtube.com` détecté mais sans content script |
| R12 | Quota `chrome.storage.local` | Pas de `unlimitedStorage`, `notes` peut grossir, `chrome.runtime.lastError` non géré dans `storage.ts` |
| R13 | Événements DOM non approuvés | `clickSafely()` / `typeIntoField()` produisent `isTrusted === false` ; certaines apps peuvent les ignorer |
| R14 | Performance UI | Jusqu’à 2 000 liens rendus sans virtualisation, pas de debounce sur les recherches |
| R15 | i18n incomplète | Quelques chaînes codées en dur : `youtube.content:100,102`, `background.ts:128`, `ImportTab.tsx:300`, `Toasts.tsx:25,39`, `main.tsx:13` |
| R16 | Comportements UI mineurs | « Rétablir les exemples » duplique ; `timeoutMs` utilisateur ignoré par le content script NotebookLM ; changement de portée des onglets sans re-fetch ; `aria-label` de Toasts figés |
| R17 | Validation de bus légère | `isBackgroundRequest()` accepte toute chaîne ; `estResult()` ne valide pas `data` ; `.then(sendResponse)` sans `.catch()` dans les content scripts |

### 8.3 Écarts documentation / état réel

| Élément | Constat |
|---|---|
| `README.md:31,53` | Indique que `npm run dev` charge depuis `.output/chrome-mv3`. Avec WXT 0.21.5, le mode développement écrit dans **`.output/chrome-mv3-dev`** (`outDirTemplate` = `{{browser}}-mv{{manifestVersion}}{{modeSuffix}}`). Le README devrait être corrigé. |
| `docs/STATE.md:18-27` | Décrit l’état « avant Phase 1 » ; une section « Mise à jour après la Phase 1 » (l. 52-55) corrige une partie des points, mais la lecture linéaire reste trompeuse. |
| `.output/notybooklm-violet-1.0.0-chrome.zip` | Ancienne archive du 28/11 (160 946 octets) conservée à côté de la nouvelle `.output/notebooklm-violet-1.0.0-chrome.zip` (207 736 octets). Artifact ignoré par Git, non supprimé. |
| `README.md:47` | « Aucune nouvelle dépendance n’a été ajoutée en Phase 1 » : vrai pour les dépendances runtime, mais la Phase 1 a tout de même mis à jour `zod` / `sharp` dans le commit `c58629a`. |
| `docs/STATE.md:35` | Annonce ~624 kB de bundle avec Zod 4 ; le build actuel donne 657,97 kB non compressé. |

---

## 9. Plan de remédiation recommandé

### Priorité P0 — bloquante

1. **Corriger R1** : dans `demarrerBoucle()`, positionner l’item courant à `running` avant `ADD_SOURCE`, puis recharger la file et appliquer le résultat sur l’état rechargé. Ajouter un test unitaire de la séquence `pending → running → success|failed`.
2. **Ajouter un test automatisé minimal** (`node:test` ou Vitest) sur `lib/queue.ts` et `lib/importer.ts` : déduplication, backoff, `SESSION_EXPIRED` non retenté, annulation pendant l’appel.

### Priorité P1 — robustesse

3. **R2** : ajouter `chrome.alarms.create('resume-queue', { periodInMinutes: 1 })` et relancer `demarrerBoucle()` sur `onAlarm`, ou réinitialiser la boucle à chaque réveil du worker.
4. **R4** : valider l’URL dans `OPEN_NOTEBOOK_TAB` avec `estUrlNotebook()` et répondre `INVALID_URL` sinon.
5. **R3** : remplacer le parseur regex par un analyseur XML tolérant (par exemple `fast-xml-parser`, après étude de l’impact bundle) ou, au minimum, encapsuler `decoderEntites()` dans un `try/catch` et lire le corps en flux pour éviter le pic mémoire.
6. **R6** : centraliser toutes les écritures dans une file unique côté background, ou utiliser une clé de ver dans `chrome.storage.local`.
7. **R8/R9** : prévoir le passage à `schemaVersion: 2` avec migration Zod ; ne pas réinitialiser silencieusement une file corrompue, la mettre en `paused` avec une erreur visible.

### Priorité P2 — finition

8. Corriger le README (chemin `.output/chrome-mv3-dev` en mode dev) et restructurer `docs/STATE.md` pour séparer clairement « état historique » et « état actuel ».
9. Supprimer l’ancienne archive `.output/notybooklm-violet-1.0.0-chrome.zip` ou documenter qu’elle est obsolète.
10. Harmoniser les domaines (`m.youtube.com`, sous-domaines NotebookLM) entre `lib/urls.ts`, `lib/constants.ts` et `wxt.config.ts`.
11. Remplacer les chaînes codées en dur par `t.*` et améliorer l’accessibilité de la tablist (*roving tabindex*, `Home`/`End`).
12. Virtualiser les longues listes (`ImportTab`) et ajouter un debounce sur les recherches.
13. Corriger « Rétablir les 5 exemples » pour remplacer les exemples au lieu de les dupliquer, et utiliser le `timeoutMs` utilisateur dans le content script NotebookLM.

### Priorité P3 — roadmap produit (d’après `docs/STATE.md`)

- **Phase 2** : rattacher durablement la Bibliothèque aux vrais carnets (`notebookId`, `role`, `syncedAt`, `schemaVersion: 2`), vue grille/tableau, création/suppression, recherche globale.
- **Phase 3** : outils de sources et détection de doublons sémantique.
- **Phase 5** : génération Studio (`generateAlso`) et soumission effective des prompts injectés.
- Hors périphérie actuelle : visionneuse, exports avancés, thèmes clair/système, multi-comptes, raccourcis `/prompts`.

---

## 10. Checklist de maintenance

### Changement d’interface NotebookLM / YouTube

1. Modifier **uniquement** `config/selectors.ts` ; respecter l’ordre `aria-label` → `role` → `data-*` → texte (`text=`, `text~=`, `text^=`) → classes générées.
2. `npm run typecheck` puis `npm run build`.
3. Tester sur une session connectée ; vérifier que les erreurs affichent bien la clé du sélecteur (`SelectorError`).

### Release

1. `npm install` (postinstall `wxt prepare`).
2. `npm run typecheck && npm run lint`.
3. `npm run build && npm run zip`.
4. Vérifier `.output/chrome-mv3/manifest.json` (permissions, host permissions, version).
5. Dans Chrome : `chrome://extensions` → Mode développeur → **Recharger** l’extension chargée depuis `.output/chrome-mv3`.
6. Pour le mode dev : charger **`.output/chrome-mv3-dev`** ; `web-ext` n’étant pas installé, Chrome ne s’ouvre pas automatiquement.

---

## 11. Annexes

### 11.1 Arborescence versionnée

```text
assets/notybooklm-logo.svg, assets/styles/global.css
components/library/{FolderManager,NotebookManager,TagManager}.tsx
components/ui/{Button,Card,EmptyState,Icon,Logo,ProgressBar,Toasts}.tsx
config/selectors.ts
docs/STATE.md, docs/RAPPORT_PROJET.md
entrypoints/background.ts
entrypoints/notebooklm.content/index.ts
entrypoints/youtube.content/index.ts
entrypoints/sidepanel/{index.html,main.tsx,App.tsx}
entrypoints/sidepanel/tabs/{ImportTab,TabsTab,YoutubeTab,LibraryTab,PromptsTab,SettingsTab}.tsx
lib/{backup,constants,defaults,discovered,dom,download,error-handler,errors,feeds,i18n,
     importer,inject,notebooks,page-links,permissions,queue,scripts,storage,store,tabs,
     toast,urls,youtube}.ts
public/icon/{16,32,48,96,128}.png
scripts/generate-icons.mjs
types/{messages,models}.ts
package.json, package-lock.json, tsconfig.json, wxt.config.ts,
tailwind.config.js, postcss.config.cjs, eslint.config.mjs,
.prettierrc.json, .gitignore, README.md
```

### 11.2 Fichiers non versionnés

`.output/` (artefacts de build), `.wxt/` (types générés), `node_modules/`.  
`.output` n’est donc **pas synchronisé par Git** : un `git pull` ne met pas l’extension à jour ; il faut relancer `npm run build` (ou `npm run dev`) puis recharger l’extension dans Chrome.

### 11.3 Glossaire

| Terme | Signification |
|---|---|
| **WXT** | Framework de build d’extensions web, génère le manifeste et gère `entrypoints/` |
| **MV3** | Manifest V3, le format actuel des extensions Chrome |
| **Service Worker** | Script d’arrière-plan événementiel, susceptible d’être suspendu |
| **Content script** | Script injecté dans une page web, ici dans un Shadow Root |
| **Side Panel** | Panneau latéral Chrome (`chrome.sidePanel`) |
| **Shadow Root** | DOM isolé, sans fuite de styles vers la page hôte |
| **Backoff** | Délai croissant entre deux tentatives (ici exponentiel + jitter) |
| **Zod** | Bibliothèque de validation de schémas TypeScript |
| **`BusResult`** | Union discriminée `{ ok: true, data } \| { ok: false, error }` |
| **`cleUrl()`** | Normalisation d’URL utilisée pour détecter les doublons |

---

### Conclusion

Le projet dispose d’une **base technique solide et cohérente** : architecture claire, typage strict, persistance validée, documentation fournie, confidentialité respectée. Les deux points qui empêchent aujourd’hui de le considérer comme opérationnel à 100 % sont le **défaut de machine à états de la file d’import (R1)** et l’**absence de reprise automatique après suspension du Service Worker (R2)**. Le reste de la dette est principalement de la finition (tests, i18n, sélecteurs, documentation, cas limites DOM/réseau).

*Rapport produit le 29/11/2026 à partir du commit `6ce3188` et des artefacts rebuildés le même jour.*
