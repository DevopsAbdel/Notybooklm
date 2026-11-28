# NotybookLM Violet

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

## Prérequis

- Node.js **20+** (Node 22/26 recommandés)
- npm (le projet utilise npm car `pnpm` n'était pas disponible dans l'environnement de développement)
- Chrome récent (version 114+ pour `chrome.sidePanel.setPanelBehavior`)

## Installation et commandes

```bash
npm install
npm run dev        # serveur de développement WXT, extension à charger depuis .output/chrome-mv3
npm run typecheck  # TypeScript strict, zéro erreur
npm run build      # build de production dans .output/chrome-mv3
npm run zip        # archive prête à distribuer dans .output/
npm run icons      # régénère les PNG 16/32/48/96/128 depuis assets/notybooklm-logo.svg
npm run lint       # ESLint de base
npm run format     # Prettier
```

Le build de production est **entièrement local** : aucune requête réseau n'est effectuée par l'extension elle-même.

## Charger l'extension dans Chrome (mode développeur)

1. Exécuter `npm run build` (ou `npm run dev` pour un build avec rechargement automatique).
2. Ouvrir `chrome://extensions` dans Chrome.
3. Activer le **Mode développeur** (interrupteur en haut à droite).
4. Cliquer sur **Charger l'extension non empaquetée**.
5. Sélectionner le dossier **`.output/chrome-mv3`** du projet.
6. Épingler l'icône : cliquer sur la casse-tête `🧩` (« Extensions »), puis sur l'épingle à côté de **NotybookLM Violet**.
7. Ouvrir le **Side Panel** : cliquer directement sur l'icône épinglée. Le panneau s'ouvre automatiquement grâce à `setPanelBehavior({ openPanelOnActionClick: true })`. Les petits badges `✦` affichés sur NotebookLM et YouTube ouvrent également le panneau.

## Guide d'utilisation

### Import en masse

1. Ouvrir le Side Panel, onglet **Import**.
2. Coller les URLs (une par ligne, ou séparées par des espaces, virgules ou points-virgules). L'aperçu affiche les compteurs de lignes valides, doublons et invalides.
3. Vérifier le **carnet cible**. Si aucun onglet NotebookLM n'est détecté, utiliser **Ouvrir NotebookLM** ou choisir un onglet dans la liste déroulante.
4. Cliquer sur **Ajouter à la file d'import**. Le Service Worker traite les éléments **séquentiellement** avec le délai, le jitter et le nombre de tentatives configurés dans **Paramètres**.
5. Utiliser **Pause**, **Reprendre**, **Annuler**, **Relancer les échecs**, **Nettoyer le journal** et **Exporter le journal**. La file survit aux redémarrages du Service Worker car elle est stockée dans `chrome.storage.local`.

> Décision : une erreur `SESSION_EXPIRED` n'est pas retentée automatiquement (elle nécessite une reconnexion). Les autres erreurs sont retentées jusqu'à `maxAttempts` avec un backoff `délai × 2^(tentative-1)` et un jitter.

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

### Prompts

- Créer/modifier/supprimer des prompts, les marquer comme favoris, les filtrer par tag ou recherche.
- **Copier** : écrit dans le presse-papiers avec retour visuel.
- **Injecter** : envoie le texte dans le champ du chat NotebookLM via le content script. Les événements `input`/`change` sont déclenchés pour que l'éditeur de la page prenne en compte la valeur.
- Cinq exemples sont créés au premier lancement ; **Rétablir les 5 exemples** les ajoute à nouveau.

### Paramètres & sauvegarde

- Ajuster le délai d'import (défaut 1500 ms), le jitter (300 ms), les tentatives (3), le timeout (15 s), le défilement YouTube (350 ms / 40 pas) et la portée des onglets.
- **Exporter la sauvegarde** : télécharge `notybooklm-backup-AAAA-MM-JJ.json`.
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
│ État durable = chrome.storage.local uniquement.                    │
└───────┬──────────────────────────────────┬────────────────────────┘
        │ chrome.tabs.sendMessage          │ chrome.tabs.sendMessage
        ▼                                  ▼
┌───────────────────────┐      ┌────────────────────────────┐
│ notebooklm.content    │      │ youtube.content            │
│ Shadow DOM isolé      │      │ Shadow DOM isolé           │
│ Ajout de source       │      │ Extraction de playlist     │
│ Injection de prompt   │      │ Défilement sécurisé        │
└───────────────────────┘      └────────────────────────────┘
        ▲                                  ▲
        └────────── config/selectors.ts ───┘
              (unique source de sélecteurs)
```

### Décisions techniques notables

- **WXT 0.21 + `@wxt-dev/module-react`** : structure `entrypoints/` et génération automatique du manifeste.
- **React 18** (hooks et composants fonctionnels), **TypeScript strict** (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`), **Tailwind CSS v3**.
- **Bibliothèques autorisées uniquement** : `zustand` (état réactif), `nanoid` (IDs), `zod` (validation des imports). `sharp` est une **devDependency** utilisée uniquement par `scripts/generate-icons.mjs`.
- **Aucun `any`** : le bus de messages est discriminé et les réponses sont normalisées via `unknown` puis affirmées sur des types précis.
- **Service Worker sans état durable en mémoire** : seul un garde-fou transitoire `boucleActive` évite deux boucles concurrentes ; la file, la progression et les erreurs sont dans `chrome.storage.local`. La boucle est relancée au démarrage/installation.
- **Permissions minimales** : `storage`, `tabs`, `sidePanel`, `scripting`, `activeTab`, `clipboardWrite`. Host permissions limitées à `notebooklm.google.com`, `notebook.google.com` et `www.youtube.com`.
- **Pas d'appel réseau** de l'extension : la génération d'icônes se fait au build, `sharp` n'est pas embarqué.

## Maintenance des sélecteurs

Tous les sélecteurs DOM vivent dans **`config/selectors.ts`**. Quand l'interface NotebookLM ou YouTube change :

1. Ouvrir uniquement `config/selectors.ts` ; ne pas modifier les composants ni les content scripts.
2. Pour chaque entrée, remplacer ou compléter la liste `selectors` en respectant l'ordre de stabilité : `aria-label`, `role`, attributs `data-*`, texte visible, puis classes générées en dernier recours.
3. Mini-syntaxe texte prise en charge par `lib/dom.ts` : `text=…` (égalité), `text~=…` (contient), `text^=…` (commence par).
4. Vérifier que le nouveau sélecteur fonctionne avec `npm run typecheck` puis `npm run build`, et tester sur une page connectée.
5. Si un sélecteur échoue, l'erreur porte **la clé** concernée (ex. `Sélecteur « urlInput » : délai…`) et s'affiche dans le journal d'import.

Entrées couvertes : bouton « Ajouter une source », dialogue, option « Site web », champ URL, bouton de confirmation, champ du chat, indicateur de session expirée, conteneur de page, éléments/link/titre/durée/titre de playlist YouTube et conteneur de défilement.

## Confidentialité

- Aucune donnée n'est envoyée à un serveur : les imports sont effectués dans l'onglet NotebookLM ouvert par l'utilisateur.
- Les carnets, prompts, dossiers, tags, paramètres et la file d'attente sont stockés uniquement dans `chrome.storage.local` du profil Chrome courant.
- L'export JSON est généré localement et téléchargé par le navigateur.
- Aucun analytics, aucune télémétrie, aucune clé d'API.

## Limitations connues

- Les sélecteurs de NotebookLM dépendent de l'interface de Google : une refonte peut nécessiter une mise à jour de `config/selectors.ts` (procédure ci-dessus). Chrome ne fournit pas d'API publique pour ajouter une source.
- Le traitement est séquentiel par design ; les imports très longs peuvent nécessiter que Chrome garde le Service Worker actif. La file reprend automatiquement après un redémarrage, mais un redémarrage pendant une action en cours peut laisser un élément `en cours` : le prochain cycle le remet en attente.
- Le nombre de vidéos extraites est plafonné par `maxScrollSteps` et un timeout de 60 s ; les playlists vivantes très longues peuvent être tronquées (signalé dans l'aperçu).
- Chrome peut refuser `navigator.clipboard.writeText` hors geste utilisateur ou sur un contexte non sécurisé : un toast d'erreur est affiché.
- L'injection de prompt cible l'onglet NotebookLM actif ; si la page utilise un éditeur propriétaire non standard, le sélecteur `chatInput` doit être ajusté.
- Le mode « Remplacer » écrase la sauvegarde locale courante ; l'aperçu et la confirmation sont volontairement explicites.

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
│   ├── backup.ts, constants.ts, defaults.ts, dom.ts, download.ts,
│   ├── error-handler.ts, errors.ts, i18n.ts, importer.ts, inject.ts,
│   ├── queue.ts, scripts.ts, storage.ts, store.ts, tabs.ts, toast.ts,
│   ├── urls.ts, youtube.ts
│   └── (voir liste complète dans le dépôt)
├── public/icon/{16,32,48,96,128}.png
├── scripts/generate-icons.mjs
├── types/{messages,models}.ts
├── package.json, tailwind.config.js, postcss.config.cjs,
├── tsconfig.json, wxt.config.ts, eslint.config.mjs, .prettierrc.json
└── README.md
```
