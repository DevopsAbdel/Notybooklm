# État des lieux — NotebookLM Violet (étape 0)

Audit réalisé sur le dépôt `Notybooklm` après clonage, installation et build locaux.
Le nom final retenu est **NotebookLM Violet** (anciennement « NotybookLM Violet »).

## Ce qui marche réellement (vérifié dans le code et au build)

- **Structure WXT 0.21 + React 18 + TypeScript strict** : `entrypoints/`, manifeste MV3 généré, `@wxt-dev/module-react`, Tailwind v3. `npm run typecheck`, `npm run build`, `npm run zip`, `npm run lint` passent sans erreur ; `npm audit` ne signale plus aucune vulnérabilité après la mise à jour de `zod` 4.6.7 et `sharp` 0.35.5.
- **Side panel à 6 onglets** (Import, Onglets, YouTube, Bibliothèque, Prompts, Paramètres) avec navigation clavier et thème violet sombre (tokens dans `tailwind.config.js` et `assets/styles/global.css`).
- **File d’attente persistée** dans `chrome.storage.local` : ajout, pause/reprise/annulation (globale et par élément), retry avec backoff + jitter, timeout, journal exportable, relance automatique au réveil du Service Worker. Aucune boucle parallèle : tout passe par `lib/importer.ts` → `lib/queue.ts`.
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
- Aucun test automatisé hors typecheck/build/lint : les migrations de schéma et le comportement des content scripts ne sont pas couverts par des tests unitaires.

## Dette technique

- `SCHEMA_VERSION = 1` : toute nouvelle donnée stockée exigera une version 2 et une migration Zod (le mécanisme existe déjà dans `migrerDonnees`).
- `boucleActive` est un garde-fou **en mémoire** dans le Service Worker : la file est durable, mais le garde-fou ne l’est pas. Un élément interrompu au milieu d’une action peut rester `running` jusqu’au cycle suivant.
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
