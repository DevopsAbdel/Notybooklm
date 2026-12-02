# État des lieux — NotebookLM Violet (étape 0)

Audit réalisé sur le dépôt `Notybooklm` après clonage, installation et build locaux.
Le nom final retenu est **NotebookLM Violet** (anciennement « NotybookLM Violet »).

## Ce qui marche réellement (vérifié dans le code et au build)

- **Structure WXT 0.21 + React 18 + TypeScript strict** : `entrypoints/`, manifeste MV3 généré, `@wxt-dev/module-react`, Tailwind v3. `npm run typecheck`, `npm run build`, `npm run zip`, `npm run lint` passent sans erreur ; `npm audit` ne signale plus aucune vulnérabilité après la mise à jour de `zod` 4.6.7 et `sharp` 0.35.5.
- **Side panel à 6 onglets** (Import, Onglets, YouTube, Bibliothèque, Prompts, Paramètres) avec navigation clavier et thème violet sombre (tokens dans `tailwind.config.js` et `assets/styles/global.css`).
- **File d’attente persistée** dans `chrome.storage.local` : ajout, pause/reprise/annulation (globale et par élément), retry avec backoff + jitter, timeout, journal exportable, relance au démarrage/installation et via l’alarme `resume-queue`. Aucune boucle parallèle : tout passe par `lib/importer.ts` → `lib/queue.ts`.
- **Content scripts** NotebookLM et YouTube isolés dans un Shadow Root via `createShadowRootUi` (`cssInjectionMode: 'ui'`). Ajout de source, injection de prompt, extraction de playlist YouTube avec défilement borné.
- **Sélecteurs centralisés** dans `config/selectors.ts` avec alternatives et mini-syntaxe texte (`text=`, `text~=`, `text^=`) ; erreurs nommant la clé du sélecteur via `SelectorError`.
- **Bus de messages typé** (`types/messages.ts`) entre side panel, background et content scripts, avec normalisation des réponses `BusResult` — aucun `any`.
- **Stockage local validé par Zod** (`lib/storage.ts`) : schéma courant, migration des anciennes sauvegardes, écriture atomique, export/import JSON avec aperçu fusion/remplacement (`lib/backup.ts`).
- **Bibliothèque locale** : dossiers, tags colorés, carnets saisis manuellement, recherche/filtres/tri. Prompts : CRUD, favoris, copie presse-papiers, injection dans le chat.
- **i18n** centralisée dans `lib/i18n.ts` (français), états vides `EmptyState` et toasts accessibles.

## Ce qui est factice ou incomplet aujourd’hui

- La **Bibliothèque est un miroir local indépendant** : les « carnets » sont des fiches saisies à la main (titre + URL). Elle n’est **pas** connectée aux vrais carnets de l’utilisateur, ne connaît ni leur identifiant, ni leur rôle, ni leurs sources.
- Le **« carnet cible » de l’import est un onglet**, pas un carnet réellement identifié. Si plusieurs onglets NotebookLM sont ouverts, l’utilisateur choisit un onglet, pas un carnet.
- Aucune lecture des **sources déjà présentes** dans un carnet : la détection de doublons ne porte aujourd’hui que sur la file d’attente en cours, pas sur le carnet cible.
- L’import couvre les URLs collées, les onglets ouverts et les playlists YouTube. Il **ne couvre pas** les sitemaps, flux RSS/Atom ni les liens d’une page web.
- L’option **« Générer aussi »** n’existe pas encore (réservée à la Phase 5).
- Les Studio, la visionneuse, les exports avancés, les thèmes clair/système, les multi-comptes et les raccourcis `/prompts` ne sont pas implémentés.
- Les sélecteurs sont des **hypothèses raisonnables** (`aria-label`, `data-test-id`, textes FR/EN) mais n’ont pas été validés sur une session NotebookLM réelle connectée : ils devront être ajustés dans `config/selectors.ts` selon la procédure du README.
- Aucun test automatisé hors typecheck/build/lint **à l’époque de cet audit** : les migrations de schéma et le comportement des content scripts n’étaient pas couverts (voir la section « Stabilisation P0 » pour l’état actuel).

## Dette technique

- `SCHEMA_VERSION = 1` : toute nouvelle donnée stockée exigera une version 2 et une migration Zod (le mécanisme existe déjà dans `migrerDonnees`).
- `boucleActive` est un garde-fou **en mémoire** dans le Service Worker : la file est durable, mais le garde-fou ne l’est pas. Un élément interrompu au milieu d’une action reste `running` jusqu’à la reprise (`onStartup`, action de file ou alarme `resume-queue`), ou jusqu’à une pause manuelle qui le remet en `pending`.
- `activeTabId` n’est pas révalidé à chaque cycle si l’onglet change de carnet ; le file retombe en pause avec `NO_NOTEBOOK_TAB` et doit être reprise manuellement.
- `z.string().url()` est déprécié dans Zod 4 (toujours fonctionnel). À remplacer progressivement par `z.url()` lors d’une prochaine passe de nettoyage.
- Le bundle a grandi avec Zod 4 (~624 kB non compressé) : acceptable pour une extension locale, mais à surveiller.
- Plusieurs side panels peuvent écrire simultanément ; `lib/store.ts` sérialise les écritures côté interface, mais pas côté Service Worker.
- Pour lire un sitemap ou un flux situé sur un domaine arbitraire, il faut une **autorisation d’hôte optionnelle** (`optional_host_permissions`) demandée par origine au moment de l’action. Aucune permission permanente supplémentaire n’est ajoutée à l’installation.

## Relier la Bibliothèque aux vrais carnets NotebookLM — proposition (Phase 2)

1. Ajouter des sélecteurs dédiés dans `config/selectors.ts` pour la page d’accueil : cartes de carnets, lien canonique `/notebook/<id>`, titre, badge de rôle (Owner/Editor/Viewer).
2. Étendre le content script NotebookLM avec `CONTENT_LIST_NOTEBOOKS` : retourner `{ id, title, url, role }` pour chaque carnet visible, sans écrire dans la page.
3. Étendre le bus de messages (`LIST_REAL_NOTEBOOKS`, `LIST_NOTEBOOK_SOURCES`) et n’ouvrir un onglet d’accueil que sur action explicite (« Actualiser les carnets »).
4. Faire passer `schemaVersion` à **2** : ajouter `notebookId` (identifiant réel) et `role` aux carnets locaux, plus un horodatage de synchronisation. La migration Zod comble les anciennes fiches avec `notebookId: null` et `role: 'unknown'` — aucune donnée utilisateur n’est perdue.
5. Dans la Bibliothèque, afficher les carnets réels en grille/tableau, marquer les carnets partagés en **lecture seule**, et proposer « Créer un carnet » / « Supprimer un carnet » avec confirmation explicite.
6. Synchroniser les sources réelles (`CONTENT_LIST_SOURCES`) pour alimenter la recherche globale, la détection de doublons et, plus tard, les outils de sources (Phase 3). Les tags/dossiers locaux restent locaux et se rattachent au `notebookId`.

## Nom final

« **NotebookLM Violet** » est retenu comme nom définitif. Il a été appliqué à l’interface (`lib/i18n.ts`, titre du panneau), au manifeste (`wxt.config.ts`), aux noms de fichiers téléchargés, au journal d’import et au README. Les clés de stockage historiques (`notybooklm-violet:data`, `notybooklm-violet:queue`) et le nom du fichier SVG source sont conservés **volontairement** pour ne pas invalider les sauvegardes existantes.

## Mise à jour après la Phase 1

- Les points « carnet cible = onglet », « aucune lecture des sources » et « pas de sitemap/RSS/liens de page » ci-dessus sont **corrigés** : la Phase 1 lit les vrais carnets et leurs sources, propose un sélecteur de carnet réel et importe sitemaps/RSS/Atom/liens de page via la file existante.
- Ces lectures restent **transitoires** : aucun carnet ni source réelle n’est écrit dans `chrome.storage.local`, donc `SCHEMA_VERSION` reste à **1**. Le rattachement durable de la Bibliothèque (points 4 à 6 de la proposition) reste la Phase 2.
- La Bibliothèque elle-même reste locale et indépendante : seules les cibles d’import et la détection de doublons utilisent les données réelles lues dans la page.

## Stabilisation P0 (Étape 0 — 29/11/2026)

### Corrections livrées

| Risque | Correction | Fichiers |
| :--- | :--- | :--- |
| **R1** — résultat d’import ignoré | Nouvelle transition pure `marquerElementEnCours()` ; l’élément est sauvegardé `running` avec `currentId` avant l’envoi de `ADD_SOURCE`. Après l’appel, la file est **relue depuis le stockage** avant `appliquerResultat()` : une pause ou une annulation concurrente gagne sur le résultat. | `lib/queue.ts`, `lib/importer.ts` |
| **R2** — Service Worker suspendu | Permission `alarms` et alarme `resume-queue` (1 min) ; le listener ne relance `demarrerBoucle()` que si la file est toujours `running`. `onInstalled` / `onStartup` restent en place. | `wxt.config.ts`, `entrypoints/background.ts` |
| **R4** — URL arbitraire | `OPEN_NOTEBOOK_TAB` valide l’URL avec `estUrlNotebook()` et répond `INVALID_NOTEBOOK_URL` sinon ; nouveau libellé i18n dédié. | `entrypoints/background.ts`, `lib/i18n.ts`, `lib/urls.ts` |
| **R3** — parseur XML fragile | Remplacement de l’extractor regex par `fast-xml-parser` avec `XMLValidator`, namespaces nettoyés, CDATA conservé. Gardes-fous inchangés : 5 Mo, 12 sitemaps, 2 000 liens, 12 s. Nouvelle erreur typée `FEED_INVALID_XML`. | `lib/feeds.ts`, `lib/i18n.ts`, `package.json` |
| **R16** — timeout ignoré | Le content script NotebookLM lit `settings.timeoutMs` dans `chrome.storage.local` (bornes 1 000–120 000 ms, repli sur 15 s) au lieu de la constante statique. | `entrypoints/notebooklm.content/index.ts` |
| **R5** — absence de tests | Vitest installé, script `test`, 4 fichiers de tests / **38 tests** : machine à états et backoff, annulation concurrente, migration Zod, sitemap index/RSS/Atom/cas limites. | `package.json`, `vitest.config.mjs`, `tests/*.test.ts` |
| Documentation | Chemin dev corrigé, permissions et dépendances mises à jour, journal des phases complété. | `README.md`, `docs/STATE.md` |

### État des risques après P0

- **Résolus** : R1, R2, R3, R4, R16 ; R5 est partiellement traité (tests locaux présents, aucun CI).
- **Non traités volontairement (hors périmètre P0)** : R6 (centralisation des écritures côté Service Worker), R7 (permissions d’hôte optionnelles larges), R8/R9 (schéma strict et file corrompue réinitialisée), R10 (sélecteurs à repli générique), R11 (`m.youtube.com` détecté mais sans content script), R12 (quota `chrome.storage.local`), R13 (événements DOM non approuvés), R14 (listes non virtualisées), R15 (i18n incomplète), R17 (validation runtime du bus légère).
- `generateAlso` reste accepté et inactif jusqu’à la Phase 5 ; la Bibliothèque reste un miroir local (Phase 2 non démarrée).

### Validations exécutées

```text
npm test            ✅ 4 fichiers, 38 tests
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ WXT 0.21.5 / Vite 8.4.0
```

## Phase 2 — tranche 1 (29/11/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| Schéma v2 | `SCHEMA_VERSION = 2` ; les carnets gagnent `notebookId`, `role`, `syncedAt`, `accountKey`. La migration comble les fiches v1 sans perte. La file garde `QUEUE_SCHEMA_VERSION = 1` pour ne pas être réinitialisée. | `lib/defaults.ts`, `lib/storage.ts`, `types/models.ts`, `tests/storage.test.ts` |
| Écritures concurrentes | `modifierDonneesAtomiquement()` sérialise les lectures-modifications-écritures provenant du background, du Side Panel et du Dashboard. Le store React l'utilise désormais. | `lib/storage.ts`, `lib/store.ts` |
| Synchronisation durable | `SYNC_REAL_NOTEBOOKS` fusionne les carnets réels dans la Bibliothèque par `notebookId` ou URL normalisée ; les dossiers, tags et notes locaux sont conservés. Le content script fournit `accountKey` depuis `authuser`. | `types/messages.ts`, `lib/notebooks.ts`, `entrypoints/background.ts`, `entrypoints/notebooklm.content/index.ts` |
| Dashboard | Nouvelle surface `dashboard.html` : bandeau de connexion, actualisation, synchronisation, sections « Mes carnets / Partagés », Liste/Grille, placeholder Collections, lecture seule `viewer`. Bouton d'ouverture dans le Side Panel. | `entrypoints/dashboard/`, `entrypoints/sidepanel/App.tsx`, `lib/i18n.ts` |
| Socle RPC | `lib/rpc/` : codec `f.req`, extraction `SNlM0e` / `f.sid` / `bl`, mappers Zod 4, client avec timeout, limite de taille et validation d'origine. Aucun `rpcid` inventé : la valeur reste `null` et l'appel échoue avec `RPC_NOT_CONFIGURED`. | `lib/rpc/*.ts`, `tests/rpc.test.ts` |
| Lecture seule | Les carnets `viewer` ne sont plus modifiables/supprimables depuis la Bibliothèque locale. | `components/library/NotebookManager.tsx` |

### Validations exécutées

```text
npm test            ✅ 5 fichiers, 48 tests
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ dashboard.html généré, WXT 0.21.5
```

### Risques résiduels (après tranche 1)

- Les `rpcid` `batchexecute` ne sont pas encore capturés : la couche RPC est structurellement prête mais **non active** ; le repli DOM de `config/selectors.ts` reste la seule source lue.
- `lib/db.ts` (Dexie/IndexedDB) n'est pas encore introduit : la recherche globale et les artefacts volumineux restent en attente.
- Les Collections Google, les 8 types Studio, la visionneuse, le Podcast Player, les exports avancés et les multi-comptes complets ne sont pas implémentés.
- `GitHub MCP` nécessite `GITHUB_PERSONAL_ACCESS_TOKEN` dans l'environnement ; l'OAuth générique d'OpenCode n'est pas accepté par le serveur GitHub.

## Phase 2 — tranche 2 (29/11/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| RPC carnets | `rBs0R` (liste personnelle `is_owner=true OR is_shared=true`) activé pour `listNotebooks` ; `rLM1Ne` conserve les sources. `ub2Bae` (42 carnets publics/featured) et `izAoDd` (ajout de source) documentés **note-only**, non activés. | `lib/rpc/rpcids.ts`, `lib/rpc/endpoints.ts` |
| Mapper strict | Tuple `rBs0R` validé par Zod 4 : titre exclusivement au champ `[1]`, identifiant `notebooks/<id>` en `[0]` ; aucun UUID n'est jamais transformé en titre. Repli « Notebook sans titre » seulement si le champ titre est explicitement vide. Enveloppe `batchexecute` : seul le premier élément est une réponse `wrb.fr`. | `lib/rpc/mappers.ts`, `lib/i18n.ts` |
| Repli DOM | Liste scopée à la section personnelle `.my-projects-container` ; titre résolu via `aria-labelledby` / `[id$="-title"]`, jamais depuis l'UUID. | `config/selectors.ts`, `entrypoints/notebooklm.content/index.ts` |
| Purge | `carnetsObsolescents()` retire les fiches `syncedAt !== null` absentes des vrais carnets ; les fiches saisies à la main sont préservées. **42 faux carnets purgés en live**, 0 titre UUID restant. | `lib/notebooks.ts`, `types/messages.ts` |
| Badge Dashboard | Un seul badge cohérent par carte (`Fiche locale` / `Synchronisé` / rôle réel), au lieu du double badge contradictoire. | `entrypoints/dashboard/tabs/NotebooksTab.tsx`, `lib/notebooks.ts` |
| `ADD_SOURCE` | Onglet `Sources` activé avant l'ajout en vue à onglets ; sélecteurs calibrés FR/EN (`Sites Web`/`Website`, `YouTube`, `Saisissez des URL`/`Enter URLs`, `Insérer`/`Insert`, `add-sources-dialog`). Option YouTube choisie quand le dialogue distingue les types. `clickSafely` utilise le clic natif et remonte au bouton réel. Confirmation tolérée si la source devient visible. | `config/selectors.ts`, `lib/dom.ts`, `lib/urls.ts`, `entrypoints/notebooklm.content/index.ts` |
| Timeouts | `MARGE_TIMEOUT_BUS = 5_000` laisse remonter la vraie `SelectorError` (avec sa clé) avant le timeout générique du bus. | `lib/importer.ts` |
| Side Panel | `YoutubeTab` distingue « Aucune playlist détectée » de « Playlist prête à être extraite » ; l'extraction est réinitialisée quand la playlist change. | `lib/i18n.ts`, `entrypoints/sidepanel/tabs/YoutubeTab.tsx` |

### Validations exécutées

```text
npm test            ✅ 10 fichiers, 67 tests (fixtures 100 % anonymisées)
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ WXT 0.21.5
```

Contrôles live (Chrome `9222`) : 1 carnet personnel, titre réel, rôle `owner`, aucun UUID comme titre, un seul badge, import YouTube jusqu'au statut `success`. Aucun jeton, titre privé, cookie ou URL personnelle n'a été committé.

### Risques résiduels

- `hPTbtc` est finalement confirmé comme identifiant de conversation, **pas** comme contenu texte ; `VfAZjd` porte le texte d'une source mais reste non activé tant que son mapper strict n'est pas validé.
- `lib/db.ts` (Dexie/IndexedDB) n'était pas encore introduit à la fin de la tranche 2 ; voir Lot A ci-dessous.
- Les Collections Google, les 8 types Studio, la visionneuse, le Podcast Player, les exports avancés et les multi-comptes complets ne sont pas implémentés.
- `GitHub MCP` nécessite `GITHUB_PERSONAL_ACCESS_TOKEN` dans l'environnement ; l'OAuth générique d'OpenCode n'est pas accepté par le serveur GitHub.

### Prochaine étape (à la fin de la tranche 2)

Capture de contrôle faite le 29/11/2026 : `rLM1Ne` = métadonnées des sources (actif), `VfAZjd` = contenu texte d'une source (consigné, non activé), aucun `rpcid` Collections supplémentaire observé. Plan de la tranche 3 validé : Lot A (Dexie/IndexedDB + cache sources), Lot B (recherche globale Fuse.js), Lot C (Tags/Collections, dossiers, renommage et gestion des carnets en lecture seule stricte).

## Phase 2 — tranche 3, Lot A (29/11/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| Capture complémentaire | `rLM1Ne` confirmé sur le réseau comme métadonnées des sources ; `VfAZjd` identifié comme contenu texte d'une source (extrait + identifiant) ; `hPTbtc` confirmé non-texte ; aucun `rpcid` Collections supplémentaire. Identifiants consignés avec la date, sans activation non vérifiée. | `lib/rpc/rpcids.ts`, `tests/rpc.test.ts` |
| Dexie v1 | Base `notybooklm-violet-cache` cloisonnée par `accountKey`, tables `sources` et `snippets`, clé primaire composite `[accountKey+notebookId+sourceId]`, index `accountKey`, `notebookId`, `url`, `kind`, `contentHash`. Champs `kind` et `contentHash` dès la v1. Aucune écriture dans les deux clés historiques. | `lib/db.ts`, `types/models.ts` |
| Garde-fous | Validation Zod 4 stricte avant écriture, sérialisation des écritures, purge manuelle par compte ou globale, texte marqué `'non-disponible'` tant que `VfAZjd` n'est pas branché. Hook `enregistrerTexteSource()` prêt pour le futur mapper. | `lib/db.ts`, `lib/i18n.ts` |
| Alimentation du cache | `CACHE_SOURCES` / `LIST_CACHED_SOURCES` / `PURGE_SOURCE_CACHE` : lecture via le `rpcid` vérifié `rLM1Ne` et repli propre sur `CONTENT_LIST_SOURCES`, URL NotebookLM validée avant toute lecture. | `lib/source-cache.ts`, `types/messages.ts`, `entrypoints/background.ts` |
| Manifeste | Permission `unlimitedStorage` ajoutée pour le cache IndexedDB ; aucune host permission supplémentaire. | `wxt.config.ts` |
| Tests | 12 nouveaux tests anonymisés avec `fake-indexeddb` : isolation par compte, upsert sans doublon, champs `kind`/`contentHash`, conservation du texte, rejet Zod sans écriture, purge, montée de schéma v1 → v2 sans perte, alimentation via bus et repli. | `tests/db.test.ts`, `tests/source-cache.test.ts` |

### Validations exécutées

```text
npm test            ✅ 12 fichiers, 79 tests (données 100 % anonymisées)
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ WXT 0.21.5, permission unlimitedStorage dans le manifeste
```

### Risques résiduels (après Lot A)

- Le texte intégral des sources n'est pas encore activé (`VfAZjd` documenté pour le contenu des sources, mapper strict à valider) ; `hPTbtc` est réservé à l'export du chat en Phase 3. La recherche du Lot B portera d'abord sur les métadonnées, les notes locales et les extraits déjà mis en cache.
- Le cache n'est pas encore exploité par le Dashboard (aucun filtre ni affichage dans l'UI) : le Lot B construira l'index de recherche.
- Les dossiers locaux, les Collections et la gestion des carnets restent au Lot C.

### Prochaine étape

Lot B : recherche globale `Fuse.js` sur carnets, tags, sources, URLs et snippets, avec filtres par type et par sous-type de source, et mise en évidence des correspondances dans leur contexte. Feu vert requis avant tout code.

## Phase 2 — tranche 3, Lot B (29/11/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| Moteur | Index Fuse.js 7.5 en mémoire construit dans le Service Worker à partir de `chrome.storage.local` (carnets, notes, tags, dossiers) et du cache Dexie (sources, URLs, extraits). Normalisation accents/casse, tolérance aux fautes, score pondéré `titre > tag > URL > texte`, correspondances et découpage de contexte avec indices décalés. Cloisonnement strict par `accountKey` sur les cinq catégories. | `lib/search.ts`, `lib/db.ts`, `types/models.ts` |
| Bus | Message `SEARCH_GLOBAL` (requête, filtres, `accountKey` optionnel) routé vers `rechercherGlobalement()` ; aucune lecture réseau, aucun accès direct aux sources depuis l'UI. | `types/messages.ts`, `entrypoints/background.ts` |
| Dashboard | Champ de recherche avec debounce 180 ms, raccourcis `/` et `Ctrl+K`, `Échap` pour vider. Filtres `Tout / Carnets / Sources / Tags / Dossiers` et sous-filtres `URL / PDF / Vidéo / Fichier / Autre` selon `kind`. Navigation `↑/↓` + `Entrée` vers la cible. Surlignage JSX pur via `<mark>` (aucun `dangerouslySetInnerHTML`). | `entrypoints/dashboard/GlobalSearch.tsx`, `entrypoints/dashboard/App.tsx`, `entrypoints/dashboard/tabs/NotebooksTab.tsx` |
| i18n | Libellés, placeholder, états vides, compteur et `aria-label` centralisés dans `lib/i18n.ts` ; thème violet sombre et classes Tailwind existantes. | `lib/i18n.ts` |
| Dépendance | `fuse.js@^7.5.0` ajouté aux dépendances. | `package.json`, `package-lock.json` |
| Tests | 8 nouveaux tests anonymisés : normalisation, découpage/surlignage, scoring pondéré, fautes et accents, filtres catégorie et `kind`, isolation par compte sur toutes les catégories, contexte des extraits. | `tests/search.test.ts` |

### Validations exécutées

```text
npm test            ✅ 13 fichiers, 87 tests (données 100 % anonymisées)
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ WXT 0.21.5
```

### Risques résiduels (après Lot B)

- Le texte intégral des sources reste non activé : la recherche porte sur les métadonnées, les notes locales et les extraits déjà présents dans le cache. Le branchement de `VfAZjd` reste conditionné à un mapper strict validé.
- Les cartes `tag`, `dossier` et `source` n'ont pas encore d'identifiant DOM dédié : la navigation clavier retombe sur l'entrée de résultat elle-même. Le Lot C ajoutera ces ancres lorsqu'il créera les dossiers et les vues associées.
- Les dossiers, le renommage groupé et la lecture seule stricte sur `Partagés avec moi` restent au Lot C.

### Prochaine étape

Lot C : 50 dossiers par carnet, glisser-déposer, déplacement groupé de sources, renommage groupé (Remplacer / Préfixe-Suffixe / Personnalisé) et lecture seule stricte sur `Partagés avec moi`. Feu vert requis avant tout code.

## Phase 2 — tranche 3, Lot C — clôture de la Phase 2 (29/11/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| Vue à deux volets | `TagsCollectionsManager` affiche la liste des tags à gauche et les actions (fusion, renommage, conversion) à droite. L'onglet « Collections Google » bascule sur un état « en attente de capture RPC (hT54vc) » : aucun `rpcid` n'est inventé et le bouton de conversion reste désactivé avec une info-bulle i18n. | `entrypoints/dashboard/TagsCollectionsManager.tsx`, `entrypoints/dashboard/tabs/NotebooksTab.tsx`, `lib/i18n.ts` |
| Fusion de tags | Fusion d'un tag ou d'un groupe vers une cible, réécriture de toutes les références (carnets et prompts) avec déduplication. Tout tag rattaché à un carnet `viewer` est verrouillé. | `lib/tags.ts`, `tests/tags.test.ts` |
| Undo local | Pile en mémoire (20 snapshots, non persistée), bouton dans l'en-tête du Dashboard et `Ctrl/Cmd+Z` ignoré dans les `<input>`, `<textarea>` et `contenteditable`. La restaure passe par `modifierDonneesAtomiquement()` puis rafraîchit le store. | `lib/undo.ts`, `lib/undo-store.ts`, `lib/storage.ts`, `entrypoints/dashboard/App.tsx`, `tests/undo.test.ts` |
| Dossiers de sources | Jusqu'à **50 dossiers par carnet** (pas par source), cloisonnés par `accountKey` + `notebookId` dès la v1 du schéma applicatif. Création, renommage, suppression avec détachement des enfants, réorganisation par glisser-déposer **et** par boutons clavier Monter/Descendre. | `lib/source-folders.ts`, `types/models.ts`, `lib/storage.ts`, `entrypoints/dashboard/SourceFoldersPanel.tsx`, `tests/source-folders.test.ts` |
| Déplacement groupé | `MOVE_SOURCES_TO_FOLDER` déplace plusieurs sources du cache vers un dossier ou les retire toutes ; le champ `folderId` est ajouté aux sources Dexie sans montée de version (champ non indexé, normalisé à la lecture). | `lib/db.ts`, `types/messages.ts`, `entrypoints/background.ts`, `tests/db.test.ts` |
| Renommage | Trois modes (`Remplacer`, `Préfixe / Suffixe`, `Personnalisé` avec `{nom}`, `{index}`, `{n}`), aperçu avant/après en temps réel, détection des noms vides et des conflits internes ou avec les noms existants, annulation avant application. Applicable aux dossiers, carnets locaux, tags et libellés locaux de sources. | `lib/rename.ts`, `entrypoints/dashboard/RenamePanel.tsx`, `tests/rename.test.ts` |
| Carnets locaux | Création (URL validée par Zod) et suppression avec confirmation explicite ; nettoyage des tags devenus orphelins, des dossiers du carnet et du cache Dexie via `PURGE_NOTEBOOK_CACHE`. Garde-fou strict sur `role: 'viewer'` / `Partagés avec moi` : aucune action destructive ni renommage. | `lib/notebooks-locaux.ts`, `lib/source-folders.ts`, `lib/db.ts`, `entrypoints/dashboard/tabs/NotebooksTab.tsx`, `tests/notebooks-locaux.test.ts` |
| Export / import | aller-retour `serialiserBackup()` → `analyserBackup()` préserve `accountKey`, `notebookId` et les références ; la fusion remappe désormais les identifiants en conflit dans une **première passe** avant de réécrire `parentId`, `folderId`, `notebookId` et `tagIds`. Migration v1 → v2 sans perte. | `lib/backup.ts`, `lib/storage.ts`, `tests/backup.test.ts`, `tests/storage.test.ts` |
| Qualité | Toutes les chaînes visibles et `aria-label` du Lot C passent par `lib/i18n.ts` (y compris les toasts existants). Thème violet sombre conservé, zéro `any`, bus typé exhaustif. | `lib/i18n.ts`, `components/ui/Toasts.tsx`, `types/messages.ts` |

### Validations exécutées

```text
npm test            ✅ 19 fichiers, 117 tests (données 100 % anonymisées)
npm run typecheck   ✅ 0 erreur
npm run lint        ✅ 0 erreur
npm run build       ✅ WXT 0.21.5, Vite 8.4.0
```

### État final de la Phase 2

Tranches 1, 2 et 3 (Lots A, B, C) livrées. Les deux clés historiques `notybooklm-violet:data` et `notybooklm-violet:queue` restent intactes ; le cache IndexedDB `notybooklm-violet-cache` reste cloisonné par `accountKey` et purgé manuellement. Aucune télémétrie, aucun serveur applicatif, aucun `rpcid` non vérifié activé. `hPTbtc` reste réservé à l'export du chat en Phase 3, `VfAZjd` au texte intégral des sources.

### Risques résiduels (hors Phase 2)

- Le texte intégral des sources n'est pas activé : la recherche et le renommage local ne portent que sur les métadonnées, notes et extraits en cache.
- Les Collections Google restent en attente d'une capture RPC validée ; la vue est volontairement non destructive.
- Les 8 types Studio, la visionneuse, le Podcast Player, les exports avancés et la gestion multi-comptes complète relèvent des phases suivantes.

## Phase 3 - Exports complets & Boîte à outils Sources (02/12/2026)

### Livrée

| Bloc | Résultat | Fichiers |
| :--- | :--- | :--- |
| Export chat (DOM-only) | Extraction du fil via `CONTENT_EXTRACT_CHAT` / `lib/chat-extract.ts` (aucun `hPTbtc`, aucun appel réseau). Nouveau message bus `EXTRACT_NOTEBOOK_CHAT` : le background résout l'onglet actif ou ouvre/réutilise le carnet cible, vérifie/injecte le content script, puis relaie l'extraction avec timeout. | `types/messages.ts`, `entrypoints/background.ts`, `lib/notebooks.ts`, `entrypoints/notebooklm.content/index.ts` |
| UI export chat | Section Dashboard dans l'onglet Exports : choix carnet/onglet actif, chargement du fil, sélection des questions, export Markdown (`serialiserChatMarkdown`) et Impression/PDF locale via `ChatPrintView` + `window.print()`. Les citations sont conservées ; rendu KaTeX sûr côté vue d'impression. | `entrypoints/dashboard/ExportsTab.tsx`, `components/chat/ChatPrintView.tsx`, `lib/exports/chat-export.ts`, `lib/exports/print-pdf.ts`, `assets/styles/chat-print.css`, `assets/styles/global.css`, `lib/i18n.ts` |
| Exports sources | ZIP Markdown et JSON consolidé déjà présents, intégrés au Dashboard (sélection carnets/sources, dossiers conservés, cache local uniquement). | `lib/exports/zip-md.ts`, `lib/exports/json-sources.ts`, `entrypoints/dashboard/ExportsTab.tsx` |
| Boîte à outils sources | `lib/sources-tools.ts` : doublons hybrides `cleUrl()` + similarité Jaccard/shingles, diff côte à côte `diff-match-patch`, fusion avec contrôle de taille/troncature, détection des sources obsolètes. | `lib/sources-tools.ts`, `tests/sources-tools.test.ts` |
| Actions cache local | Bus/UI pour doublons, diff, fusion, copie/déplacement inter-carnets et resync obsolète. Les opérations copie/déplacement/fusion/resync agissent sur le **cache IndexedDB local** (`notybooklm-violet-cache`), cloisonné par `accountKey` ; aucune modification distante NotebookLM n'est effectuée par ces actions. | `lib/db.ts`, `lib/source-cache.ts`, `types/messages.ts`, `entrypoints/background.ts`, `entrypoints/dashboard/ExportsTab.tsx` |
| Hooks Git locaux | Hooks versionnés `.githooks/pre-push` et `.githooks/post-merge` exécutant `npm run build`; activation par clone via `git config core.hooksPath .githooks`. | `.githooks/pre-push`, `.githooks/post-merge` |

### Validations exécutées

```text
npm test            ? 24 fichiers, 163 tests
npm run typecheck   ? 0 erreur
npm run lint        ? 0 erreur
npm run build       ? WXT 0.21.5
```

### Risques résiduels (après Phase 3)

- `hPTbtc` reste observé comme identifiant de conversation, **non activé** pour le contenu du chat ; l'export chat repose sur l'extraction DOM.
- Le texte intégral des sources n'est pas activé via `VfAZjd` dans le flux produit : doublons contenu/diff/fusion utilisent métadonnées/extraits/texte déjà présent en cache.
- Copie/déplacement inter-carnets et resync obsolète sont implémentés au niveau cache local ; ils ne déclenchent pas d'action RPC/DOM distante sur NotebookLM.
- Collections Google, Studio avancé, visionneuse, Podcast Player, multi-comptes complet et thèmes clair/système restent hors périmètre (Phases 4-6).

### Prochaine étape

Phase 4 (Prompts `/`, barre d'actions rapides in-page) : feu vert explicite requis avant tout code.
