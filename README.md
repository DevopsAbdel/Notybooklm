# NotebookLM Violet

Extension Chrome **Manifest V3** qui reproduit les fonctions utiles de « NotebookLM Tools » avec une identité visuelle violette, sombre et lisible. Toutes les données restent **locales** dans `chrome.storage.local` : aucun serveur tiers, aucune clé d'API, aucun code distant.

## Fonctionnalités

- **Import en masse d'URLs** vers NotebookLM : collage libre, validation, déduplication, aperçu, file d'attente séquentielle persistée, pause/reprise/annulation, retry avec backoff exponentiel, timeout, journal exportable.
- **Récupération des onglets** : onglets de la fenêtre courante ou de toutes les fenêtres, filtrage automatique des pages système et de NotebookLM, recherche, sélection multiple, envoi vers la file.
- **Playlists YouTube** : détection de la page active, extraction de toutes les vidéos avec défilement automatique jusqu'à stabilisation, prévisualisation, vidéos indisponibles marquées, envoi vers la file.
- **Bibliothèque locale** : dossiers (hiérarchie à un niveau), tags colorés, carnets associés, recherche plein texte, filtres combinés et tri.
- **Prompts favoris** : CRUD, recherche, filtres, copie dans le presse-papiers et injection directe dans le chat NotebookLM avec déclenchement des événements `input`.
- **Export / Import JSON** : sauvegarde complète (dossiers, tags, carnets, prompts, paramètres, `schemaVersion`), validation stricte avec Zod, aperçu, fusion ou remplacement, migration des anciens schémas et écriture atomique.
- **Thème violet** : tokens définis dans `tailwind.config.js` **et** dans `assets/styles/global.css`, états `hover`, `focus-visible`, `disabled`, toasts, états vides et transitions douces.
- **Isolation DOM** : les interfaces injectées dans NotebookLM et YouTube sont montées dans un **Shadow Root** via `createShadowRootUi` (`cssInjectionMode: 'ui'`) : aucun style global n'est injecté dans les pages Google/YouTube.
- **Import depuis sitemap.xml / RSS / Atom** : extraction des liens, liste cochable, filtre par domaine, envoi vers la file d'attente existante.
- **Liens de la page active** : récupération de tous les liens importables avec filtre par domaine.
- **Vrai carnet cible** : lecture des carnets réels de l'utilisateur depuis la page d'accueil NotebookLM (`notebook.google.com` et `notebooklm.google.com`), avec rôle Owner/Editor/Viewer.
- **Détection des doublons** : comparaison des URLs candidates avec les sources déjà présentes dans le carnet cible, avant l'ajout à la file.
- **Option « Générer aussi »** : champ visible mais désactivé, réservé à la Phase 5 (Studio).

## Prérequis

- Node.js **20+** (Node 22/26 recommandés)
- npm (le projet utilise npm car `pnpm` n'était pas disponible dans l'environnement de développement)
- Chrome récent (version 114+ pour `chrome.sidePanel.setPanelBehavior`)

## Installation et commandes

```bash
npm install
npm run dev        # serveur de développement WXT, extension à charger depuis .output/chrome-mv3-dev
npm run typecheck  # TypeScript strict, zéro erreur
npm test           # suite Vitest (file, import, stockage, sitemaps/RSS/Atom)
npm run build      # build de production dans .output/chrome-mv3
npm run zip        # archive prête à distribuer dans .output/
npm run icons      # régénère les PNG 16/32/48/96/128 depuis assets/notybooklm-logo.svg (nom de fichier historique)
npm run lint       # ESLint de base
npm run format     # Prettier
```

Le build de production est **entièrement local** : l'extension n'envoie aucune donnée à un serveur. La seule requête réseau est la lecture d'un sitemap ou d'un flux explicitement saisi par l'utilisateur.

### Permissions

- Permissions installées : `alarms`, `storage`, `tabs`, `sidePanel`, `scripting`, `activeTab`, `clipboardWrite` ; hôtes : les deux domaines NotebookLM et `www.youtube.com`. `alarms` sert uniquement à relancer la file d'import si le Service Worker a été suspendu alors qu'elle était en cours.
- `optional_host_permissions: ['https://*/*', 'http://*/*']` : **jamais accordées à l'installation**. Elles ne sont demandées que par origine, au moment où l'utilisateur clique sur « Extraire les liens » pour un sitemap ou un flux RSS/Atom. Aucune permission d'hôte supplémentaire n'est requise pour les autres fonctions.
- La lecture des liens de la page active utilise `activeTab` (aucune permission d'hôte permanente en plus).
- Aucune dépendance runtime n'a été ajoutée en Phase 1. La stabilisation P0 ajoute `fast-xml-parser` en **dependency** (analyse XML robuste, embarquée dans le bundle) et `vitest` en **devDependency** (tests).

## Charger l'extension dans Chrome / Brave (mode développeur)

Brave étant basé sur Chromium, la procédure est identique : `chrome://extensions` redirige vers `brave://extensions`.

1. Exécuter `npm run build` (production) ou `npm run dev` (watch). `web-ext` n'étant pas installé, Chrome ne s'ouvre pas automatiquement.
2. Ouvrir `chrome://extensions` dans Chrome.
3. Activer le **Mode développeur** (interrupteur en haut à droite).
4. Cliquer sur **Charger l'extension non empaquetée**.
5. Sélectionner **`.output/chrome-mv3`** en production, ou **`.output/chrome-mv3-dev`** en développement. Après un nouveau `npm run build`, cliquer sur **Recharger** dans `chrome://extensions`.
6. Épingler l'icône : cliquer sur la casse-tête `🧩` (« Extensions »), puis sur l'épingle à côté de **NotebookLM Violet**.
7. Ouvrir le **Side Panel** : cliquer directement sur l'icône épinglée. Le panneau s'ouvre automatiquement grâce à `setPanelBehavior({ openPanelOnActionClick: true })`. Les petits badges `✦` affichés sur NotebookLM et YouTube ouvrent également le panneau.

## Guide d'utilisation

### Import en masse

1. Ouvrir le Side Panel, onglet **Import**.
2. Coller les URLs (une par ligne, ou séparées par des espaces, virgules ou points-virgules). L'aperçu affiche les compteurs de lignes valides, doublons internes, invalides et **déjà présents dans le carnet cible**.
3. Dans **Carnet NotebookLM réel**, choisir un carnet lu depuis une page d'accueil déjà ouverte. Si la liste est vide, cliquer sur **Actualiser les carnets** : un onglet d'accueil NotebookLM est alors ouvert en arrière-plan (aucun onglet n'est créé automatiquement à l'ouverture du panneau). Le titre et le rôle Owner/Editor/Viewer sont affichés.
4. La liste des sources du carnet sélectionné est chargée automatiquement pour la détection des doublons. Un **onglet NotebookLM (repli)** reste disponible si la lecture du carnet réel échoue.
5. Si des doublons sont détectés, ils sont exclus par défaut ; cocher **Importer quand même les doublons** pour les conserver. La case **Générer aussi** est visible mais désactivée (Phase 5).
6. Cliquer sur **Ajouter à la file d'import**. Le Service Worker traite les éléments **séquentiellement** avec le délai, le jitter et le nombre de tentatives configurés dans **Paramètres**.
7. Utiliser **Pause**, **Reprendre**, **Annuler**, **Relancer les échecs**, **Nettoyer le journal** et **Exporter le journal**. La file survit aux redémarrages du Service Worker car elle est stockée dans `chrome.storage.local`.

> Décision : une erreur `SESSION_EXPIRED` n'est pas retentée automatiquement (elle nécessite une reconnexion). Les autres erreurs sont retentées jusqu'à `maxAttempts` avec un backoff `délai × 2^(tentative-1)` et un jitter.

#### Découvrir des liens

1. Dans la carte **Découvrir des liens**, saisir l'URL d'un `sitemap.xml`, d'un flux RSS ou Atom, puis cliquer sur **Extraire les liens**. L'accès au domaine est demandé uniquement pour cette origine (permission optionnelle).
2. Ou cliquer sur **Lire les liens de la page active** : les liens `http(s)` de la page courante sont extraits via `activeTab`.
3. Filtrer par domaine, cocher les liens souhaités (les doublons du carnet cible sont signalés), puis **Ajouter la sélection à la file**.
4. Les sitemaps index sont suivis jusqu'à 12 fichiers ; la lecture est plafonnée à 5 Mo et 2 000 liens par import. Le XML est analysé par `fast-xml-parser`, sans `DOMParser` (indisponible dans un Service Worker MV3) ; un XML invalide renvoie une erreur typée.

### Onglets

1. Onglet **Onglets**, puis **Récupérer les onglets**.
2. Cocher **Toutes les fenêtres** si nécessaire. La liste exclut automatiquement `chrome://`, `chrome-extension://`, `about:`, `file://` et les onglets NotebookLM.
3. Rechercher, tout sélectionner ou cocher individuellement, puis **Ajouter à la file d'import**.

### YouTube

1. Ouvrir une playlist YouTube (`/playlist?list=…` ou `/watch?v=…&list=…`).
2. Onglet **YouTube** : la playlist est détectée automatiquement. Cliquer sur **Extraire la playlist**.
3. Le content script défile jusqu'à stabilisation du nombre de vidéos (garde-fou configurable). Les vidéos supprimées/privées sont marquées et exclues de la sélection.
4. Sélectionner les vidéos souhaitées puis **Ajouter la sélection à la file**.

### Bibliothèque

- Créer des **dossiers**, éventuellement dans un dossier parent, et des **tags** colorés.
- Ajouter un **carnet** avec titre, URL, dossier, tags et notes ; le modifier, le supprimer ou l'ouvrir.
- Rechercher par texte et combiner les filtres **dossier + tag** ; trier par date ou par titre.
- Depuis la Phase 2, les carnets réels peuvent être **synchronisés** depuis le Dashboard : le schéma v2 conserve `notebookId`, `role`, `syncedAt` et `accountKey` sans supprimer les fiches ni les tags locaux.
- Les carnets partagés en `viewer` passent en **lecture seule** dans la Bibliothèque locale.

### Tableau de bord

- Le bouton **Carnets** de l'en-tête du Side Panel ouvre `dashboard.html` (nouvelle surface plein écran).
- Le bandeau de connexion détecte une session NotebookLM ouverte, propose **Ouvrir NotebookLM** et **Actualiser les carnets**, puis **Synchroniser mes carnets**.
- L'onglet **Carnets** sépare « Mes carnets » et « Partagés avec moi », bascule Liste/Grille et distingue tags locaux / Collections Google (non encore capturées).
- Les sections Accueil, Podcast et Prompts du Dashboard sont des placeholders explicites en attendant leur implémentation.

### Prompts

- Créer/modifier/supprimer des prompts, les marquer comme favoris, les filtrer par tag ou recherche.
- **Copier** : écrit dans le presse-papiers avec retour visuel.
- **Injecter** : envoie le texte dans le champ du chat NotebookLM via le content script. Les événements `input`/`change` sont déclenchés pour que l'éditeur de la page prenne en compte la valeur.
- Cinq exemples sont créés au premier lancement ; **Rétablir les 5 exemples** les ajoute à nouveau.

### Paramètres & sauvegarde

- Ajuster le délai d'import (défaut 1500 ms), le jitter (300 ms), les tentatives (3), le timeout (15 s), le défilement YouTube (350 ms / 40 pas) et la portée des onglets.
- **Exporter la sauvegarde** : télécharge `notebooklm-violet-backup-AAAA-MM-JJ.json`.
- **Importer une sauvegarde** : le fichier est validé et migré avant toute écriture ; un aperçu permet de choisir **Fusionner** ou **Remplacer**.
  - Décision : en mode **Fusionner**, les paramètres courants sont conservés pour ne pas écraser les préférences locales ; les objets importés dont l'ID existe déjà reçoivent un nouvel ID et leurs références sont réécrites.
  - Décision : en mode **Remplacer**, l'état importé remplace intégralement l'état courant, en une seule écriture `chrome.storage.local.set`.

## Architecture

```text
┌──────────────────────── Side Panel (React) ────────────────────────┐
│ App.tsx → 6 onglets (Import, Onglets, YouTube, Bibliothèque,      │
│ Prompts, Paramètres) → zustand (lib/store.ts) → lib/storage.ts    │
│ Textes : lib/i18n.ts | Utilitaires : lib/dom.ts, lib/urls.ts...   │
└───────────────┬───────────────────────────────────────────────────┘
                │ chrome.runtime.sendMessage (bus typé types/messages.ts)
                ▼
┌──────────────────── Service Worker (entrypoints/background.ts) ───┐
│ Routage des messages, file séquentielle (lib/importer.ts),        │
│ retry/backoff, injection des content scripts si absents,          │
│ ouverture du Side Panel au clic sur l'icône.                       │
│ Découverte de liens : lib/feeds.ts (sitemap/RSS/Atom),            │
│ lib/page-links.ts (page active via activeTab),                    │
│ lib/notebooks.ts (carnets et sources réels).                      │
│ État durable = chrome.storage.local uniquement.                    │
└───────┬──────────────────────────────────┬────────────────────────┘
        │ chrome.tabs.sendMessage          │ chrome.tabs.sendMessage
        ▼                                  ▼
┌───────────────────────┐      ┌────────────────────────────┐
│ notebooklm.content    │      │ youtube.content            │
│ Shadow DOM isolé      │      │ Shadow DOM isolé           │
│ Ajout de source       │      │ Extraction de playlist     │
│ Injection de prompt   │      │ Défilement sécurisé        │
│ Liste des carnets     │      │                            │
│ Liste des sources     │      │                            │
└───────────────────────┘      └────────────────────────────┘
        ▲                                  ▲
        └────────── config/selectors.ts ───┘
              (unique source de sélecteurs)
```

### Décisions techniques notables

- **WXT 0.21 + `@wxt-dev/module-react`** : structure `entrypoints/` et génération automatique du manifeste.
- **React 18** (hooks et composants fonctionnels), **TypeScript strict** (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`), **Tailwind CSS v3**.
- **Bibliothèques autorisées uniquement** : `zustand` (état réactif), `nanoid` (IDs), `zod` (validation des imports), `fast-xml-parser` (sitemaps/RSS/Atom). `sharp` et `vitest` sont des **devDependencies** (icônes et tests).
- **Aucun `any`** : le bus de messages est discriminé et les réponses sont normalisées via `unknown` puis affirmées sur des types précis.
- **Service Worker sans état durable en mémoire** : seul un garde-fou transitoire `boucleActive` évite deux boucles concurrentes ; la file, la progression et les erreurs sont dans `chrome.storage.local`. La boucle est relancée au démarrage/installation, puis par une alarme `resume-queue` toutes les minutes si la file reste `running`. Un élément est durablement marqué `running` avant `ADD_SOURCE`, puis le résultat est appliqué sur une file relue depuis le stockage : une pause ou une annulation concurrente gagne toujours.
- **Permissions minimales** : `alarms`, `storage`, `tabs`, `sidePanel`, `scripting`, `activeTab`, `clipboardWrite`. Host permissions limitées à `notebooklm.google.com`, `notebook.google.com` et `www.youtube.com`. Les hôtes arbitraires sont **optionnels** et demandés par origine uniquement pour un sitemap/flux.
- **Réseau** : l'extension n'envoie aucune donnée à un serveur tiers. Le seul appel réseau est la lecture du sitemap/flux explicitement demandé par l'utilisateur ; la génération d'icônes se fait au build et `sharp` n'est pas embarqué.
- **Parseur XML robuste** : `lib/feeds.ts` utilise `fast-xml-parser` (aucun `DOMParser` dans un Service Worker MV3), valide le XML avant lecture et conserve les garde-fous 5 Mo / 12 sitemaps / 2 000 liens.

## Maintenance des sélecteurs

Tous les sélecteurs DOM vivent dans **`config/selectors.ts`**. Quand l'interface NotebookLM ou YouTube change :

1. Ouvrir uniquement `config/selectors.ts` ; ne pas modifier les composants ni les content scripts.
2. Pour chaque entrée, remplacer ou compléter la liste `selectors` en respectant l'ordre de stabilité : `aria-label`, `role`, attributs `data-*`, texte visible, puis classes générées en dernier recours.
3. Mini-syntaxe texte prise en charge par `lib/dom.ts` : `text=…` (égalité), `text~=…` (contient), `text^=…` (commence par).
4. Vérifier que le nouveau sélecteur fonctionne avec `npm run typecheck` puis `npm run build`, et tester sur une page connectée.
5. Si un sélecteur échoue, l'erreur porte **la clé** concernée (ex. `Sélecteur « urlInput » : délai…`) et s'affiche dans le journal d'import.

Entrées couvertes : bouton « Ajouter une source », dialogue, option « Site web », champ URL, bouton de confirmation, champ du chat, indicateur de session expirée, conteneur de page, éléments/link/titre/durée/titre de playlist YouTube et conteneur de défilement.

Entrées ajoutées en Phase 1 : `notebookHomeList`, `notebookCards`, `notebookCardTitle`, `notebookCardRole`, `notebookSourceList`, `sourceCards`, `sourceLink`, `sourceTitle` (NotebookLM) et `webPageLinks` (pages web ordinaires). Les sélecteurs de liens de page sont transmis au script injecté via `activeTab`, jamais codés en dur ailleurs.

## Confidentialité

- Aucune donnée n'est envoyée à un serveur : les imports sont effectués dans l'onglet NotebookLM ouvert par l'utilisateur. La lecture d'un sitemap/flux est une requête **entrante** vers l'URL saisie, sans envoi de données personnelles ni télémétrie.
- Les carnets, prompts, dossiers, tags, paramètres et la file d'attente sont stockés uniquement dans `chrome.storage.local` du profil Chrome courant.
- L'export JSON est généré localement et téléchargé par le navigateur.
- Aucun analytics, aucune télémétrie, aucune clé d'API.

## Limitations connues

- Les sélecteurs de NotebookLM dépendent de l'interface de Google : une refonte peut nécessiter une mise à jour de `config/selectors.ts` (procédure ci-dessus). Chrome ne fournit pas d'API publique pour ajouter une source.
- Le traitement est séquentiel par design. La file reprend au démarrage/installation et via l'alarme `resume-queue` (1 min) si le Service Worker a été suspendu ; un élément interrompu en cours d'action reste `running` jusqu'à cette reprise ou à une pause manuelle qui le remet en attente.
- Le nombre de vidéos extraites est plafonné par `maxScrollSteps` et un timeout de 60 s ; les playlists vivantes très longues peuvent être tronquées (signalé dans l'aperçu).
- Chrome peut refuser `navigator.clipboard.writeText` hors geste utilisateur ou sur un contexte non sécurisé : un toast d'erreur est affiché.
- L'injection de prompt cible l'onglet NotebookLM actif ; si la page utilise un éditeur propriétaire non standard, le sélecteur `chatInput` doit être ajusté.
- Le mode « Remplacer » écrase la sauvegarde locale courante ; l'aperçu et la confirmation sont volontairement explicites.
- La lecture des carnets/sources réels dépend des sélecteurs de la page d'accueil et du panneau Sources de NotebookLM : si Google modifie son DOM, ajuster `config/selectors.ts`. L'extension ouvre un onglet NotebookLM en arrière-plan si aucun n'est disponible.
- Sitemaps/flux : limite de 5 Mo par document, 12 sitemaps imbriqués et 2 000 liens ; les flux très volumineux peuvent être tronqués. `fast-xml-parser` couvre les balises usuelles (`urlset`, `sitemapindex`, `item`, `entry`, `link`, `loc`, `title`) et les namespaces, mais un XML mal formé est rejeté avec `FEED_INVALID_XML`.
- La récupération des liens de la page active dépend de `activeTab` : si Brave a perdu le geste utilisateur, cliquez sur l'icône de l'extension puis réessayez. Les liens déjà présents dans le carnet cible sont détectés par comparaison d'URL normalisées, pas par similarité de contenu (Phase 3).

## Arborescence du projet

```text
.
├── assets/
│   ├── notybooklm-logo.svg
│   └── styles/global.css
├── components/
│   ├── library/{FolderManager,NotebookManager,TagManager}.tsx
│   └── ui/{Button,Card,EmptyState,Icon,Logo,ProgressBar,Toasts}.tsx
├── config/selectors.ts
├── entrypoints/
│   ├── background.ts
│   ├── notebooklm.content/index.ts
│   ├── sidepanel/{index.html,main.tsx,App.tsx,tabs/*.tsx}
│   └── youtube.content/index.ts
├── lib/
│   ├── backup.ts, constants.ts, defaults.ts, discovered.ts, dom.ts, download.ts,
│   ├── error-handler.ts, errors.ts, feeds.ts, i18n.ts, importer.ts, inject.ts,
│   ├── notebooks.ts, page-links.ts, permissions.ts, queue.ts, scripts.ts,
│   ├── storage.ts, store.ts, tabs.ts, toast.ts, urls.ts, youtube.ts
│   └── (voir liste complète dans le dépôt)
├── public/icon/{16,32,48,96,128}.png
├── scripts/generate-icons.mjs
├── docs/STATE.md
├── types/{messages,models}.ts
├── package.json, tailwind.config.js, postcss.config.cjs,
├── tsconfig.json, wxt.config.ts, eslint.config.mjs, .prettierrc.json
└── README.md
```

## Journal des phases

### Étape 0 — audit

- **Fait** : audit complet dans `docs/STATE.md` (réel / factice / dette) et nom final « NotebookLM Violet » appliqué à l'interface, au manifeste, aux exports et au README.
- **Fait** : schéma de rattachement de la Bibliothèque locale aux vrais carnets proposé pour la Phase 2 (lecture de la page d'accueil + migration `schemaVersion` 2).
- **Testé** : `npm run typecheck`, `npm run build`, `npm run lint`, `npm audit` (0 vulnérabilité).
- **Limites à l'époque de l'audit** : sélecteurs initiaux non validés sur une session Google réelle, aucun test unitaire automatique (voir la suite P0 ci-dessous), bibliothèque encore locale.
- **Suite** : Phase 1 — compléter l'import (sitemaps, flux, liens de page, vrai carnet cible, doublons).

### Phase 1 — compléter l'import

- **Fait** : import depuis sitemap.xml (y compris index), RSS et Atom ; lecture des liens de la page active ; listes cochables avec filtre par domaine, toutes envoyées dans la file existante.
- **Fait** : vrai sélecteur de carnets réels (titre + rôle) et détection des doublons contre les sources du carnet cible ; lecture d'une page d'accueil déjà ouverte au chargement, ouverture d'un onglet uniquement sur « Actualiser les carnets » ; champ « Générer aussi » prévu mais désactivé (Phase 5).
- **Testé** : `npm run typecheck` ✅, `npm run build` ✅ (manifeste avec `optional_host_permissions`), `npm run zip` ✅, `npm run lint` ✅, `npm audit` ✅ (0 vulnérabilité).
- **Limites** : garde-fous 5 Mo / 12 sitemaps / 2 000 liens ; doublons par URL normalisée seulement ; `activeTab` peut nécessiter un nouveau clic sur l'icône ; sélecteurs à confirmer sur une session connectée.
- **Suite** : Phase 2 — synchronisation Bibliothèque ↔ NotebookLM réel (première tranche livrée ci-dessous).

### Étape 0 — stabilisation P0

- **Corrigé** : l'élément de file passe désormais `pending → running` avant `ADD_SOURCE` ; le résultat est appliqué sur une file relue depuis le stockage, donc une pause/annulation concurrente est préservée (`lib/queue.ts`, `lib/importer.ts`).
- **Corrigé** : permission `alarms` + alarme `resume-queue` (1 min) pour relancer la boucle si le Service Worker a été suspendu alors que la file était `running` (`wxt.config.ts`, `entrypoints/background.ts`).
- **Corrigé** : `OPEN_NOTEBOOK_TAB` valide l'URL avec `estUrlNotebook()` et renvoie `INVALID_NOTEBOOK_URL` sinon.
- **Corrigé** : remplacement du parseur XML regex par `fast-xml-parser`, avec validation et erreur typée `FEED_INVALID_XML` ; les garde-fous 5 Mo / 12 sitemaps / 2 000 liens sont conservés.
- **Corrigé** : le content script NotebookLM respecte le `settings.timeoutMs` de l'utilisateur (repli sur 15 s).
- **Testé** : suite Vitest de 38 tests (`npm test`) couvrant la file, l'import, la migration Zod et le parsing sitemap/RSS/Atom ; `npm run typecheck`, `npm run lint`, `npm run build` verts.
- **Suite** : Phase 2 (tranche 1) — schéma v2 et Dashboard Carnets livrés après feu vert ; RPC et Dexie restent à compléter.

### Phase 2 — tranche 1 : socle RPC, schéma v2 et Dashboard Carnets

- **Fait** : `SCHEMA_VERSION = 2` avec `notebookId`, `role`, `syncedAt` et `accountKey` sur les carnets ; la file reste volontairement en `QUEUE_SCHEMA_VERSION = 1` pour ne pas réinitialiser les imports en cours.
- **Fait** : `SYNC_REAL_NOTEBOOKS` rattache durablement les carnets lus dans la page d'accueil à la Bibliothèque locale, sans supprimer les fiches manuelles ; `modifierDonneesAtomiquement()` sérialise les écritures entre background, Side Panel et Dashboard.
- **Fait** : Dashboard plein écran (`entrypoints/dashboard/`) avec bandeau de connexion, listes « Mes carnets / Partagés », bascule Liste/Grille, vue Tags locaux / Collections Google (placeholder) et lecture seule pour les carnets `viewer`.
- **Fait** : socle `lib/rpc/` (codec `f.req`, extraction des jetons, mappers Zod 4, client timeout/validation). Aucun `rpcid` n'est inventé : `lib/rpc/rpcids.ts` reste à `null` jusqu'à une capture réelle via Chrome DevTools MCP ; le repli DOM reste donc la source active.
- **Testé** : 48 tests Vitest (`npm test`), `npm run typecheck`, `npm run lint`, `npm run build` verts.
- **Reste** : capture des `rpcid` réels, écriture Dexie/IndexedDB cloisonnée par `accountKey`, recherche globale, collections natives, exports avancés et Studio.
