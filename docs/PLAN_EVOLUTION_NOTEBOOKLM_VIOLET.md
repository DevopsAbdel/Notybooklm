# Plan d'évolution technique — NotebookLM Violet

> **Dépôt :** `Notybooklm` (branche `main`, base `6ce3188`)  
> **Objectif :** Faire évoluer **NotebookLM Violet** (WXT 0.21 + React 18 + TypeScript strict + Zustand + Zod 4) vers une parité fonctionnelle complète avec **NotebookLM Tools**, tout en conservant notre identité visuelle **violet sombre** (100 % gratuit/local, sans aucun système de licence), la confidentialité totale et la compatibilité des sauvegardes (`notybooklm-violet:data` / `notybooklm-violet:queue`).

---

## 1. État d'avancement face au cahier des charges cible

| Bloc fonctionnel cible | Déjà présent dans NotebookLM Violet | Écart à combler |
| :--- | :--- | :--- |
| **Double surface UI (Side Panel + Dashboard)** | Side Panel compact à 6 onglets (`Import`, `Onglets`, `YouTube`, `Bibliothèque`, `Prompts`, `Paramètres`) en thème violet sombre | Ajouter un bouton d'ouverture vers un **Dashboard plein écran** (`entrypoints/dashboard/`) à 4 sections (`Accueil`, `Carnets`, `Podcast`, `Prompts`) avec bandeau de connexion NotebookLM |
| **Import groupé** | URLs collées (`lib/urls.ts`), onglets (`TabsTab`), liens de page (`lib/page-links.ts`), sitemaps/RSS/Atom (`lib/feeds.ts`), playlists YouTube (`YoutubeTab`) | Corriger le bug `running` (`lib/importer.ts`), ajouter `chrome.alarms`, remplacer le parseur XML regex, couvrir `m.youtube.com`, activer `generateAlso` |
| **Organisation (Collections, Dossiers, Tags)** | Dossiers à 1 niveau, tags 8 couleurs, carnets locaux manuels (`LibraryTab`), lecture transitoire des carnets/sources réels | Passer à `SCHEMA_VERSION = 2` ; onglets `Mes carnets / Partagés avec moi`, toggle `Collections (Google) / Tags (local)`, bascule Liste/Grille, Collections natives, Libellés de sources (+ IA), dossiers de sources (50/carnet), vue 2 volets + Undo |
| **Exports (Sources & Chat)** | Export JSON complet des données locales (`lib/backup.ts`) et export `.txt` du journal de file | Ajouter export ZIP (Markdown + URL en en-tête) et JSON de toutes les sources/notes, et export du chat (Markdown/PDF avec citations et LaTeX) |
| **Gestion avancée des sources** | Détection de doublons par URL normalisée (`cleUrl()`) contre le carnet cible à l'import | Ajouter recherche globale, doublons par similarité de contenu, Diff côte à côte, fusion, copie/déplacement inter-carnets, sync des sources obsolètes, renommage groupé |
| **Studio, Visionneuse & Podcast Player** | Drapeau `generateAlso` typé dans `ENQUEUE_URLS` et case désactivée dans `ImportTab.tsx` | Implémenter les 8 types Studio (dont Video Short 60s), Presets (30+), `{{topic}}` ligne par ligne, batch 20 carnets, suivi quota IA + différé, visionneuse (Quiz/Flashcards/CSV Anki/LaTeX), **Podcast Player** avec sélecteur (`20 derniers` + `Scanner`) et suivi d'écoute 90 % |
| **Prompts & Actions in-page** | CRUD prompts, favoris, copie, injection dans `chatInput` (`lib/inject.ts`), badge flottant Shadow Root | Ajouter shortcodes (`/sum`), compteur, bandeau d'avertissement de sauvegarde locale, menu `/prompt` dans le chat et Studio, envoi effectif du prompt, barre d'actions rapides configurable |
| **Langues, Multi-comptes & Système** | Thème violet sombre, confidentialité 100 % locale, bus `BusResult<T>` sans `any` | Ajouter **Widget flottant de langue** (ajout rapide `+ français / + English / + español / + Deutsch`, sélecteur visuel de position 6 points, orientation `Horizontal / Vertical`), multi-comptes (`authuser`), thème clair/système, backup par catégorie |

---

## 2. Évolutions d'architecture structurantes

### 2.1 Double surface UI unifiée (thème NotebookLM Violet)
* **Side Panel (`entrypoints/sidepanel/`)** : conservé tel quel pour les workflows rapides en cours de navigation (Import URLs/RSS/Onglets/YouTube, file d'attente, prompts rapides). Ajout d'un bouton `Ouvrir le tableau de bord` dans l'en-tête.
* **Dashboard plein écran (`entrypoints/dashboard/`)** : nouvelle vue dédiée aux écrans riches (navigation `Accueil`, `Carnets`, `Podcast`, `Prompts`) intégrant un **bandeau de statut de connexion NotebookLM** (`Ouvrir NotebookLM` + `Actualiser`) qui débloque dynamiquement les fonctions synchronisées (Collections, Langue de sortie IA, Podcast Player).
* **Identité visuelle** : 100 % **NotebookLM Violet** (`#7C3AED` / `#8B5CF6` sur `#0F172A` / `#1E293B`), aucun bandeau de licence ou de paiement.

### 2.2 Couche hybride DOM + RPC (`lib/rpc/`)
* **Content Scripts (Shadow Root)** : réservés à l'UI in-page (badge flottant, barre d'actions rapides, menu `/prompt` dans le chat, widget flottant de changement de langue, extraction YouTube, repli DOM via `config/selectors.ts`).
* **Service Worker (`lib/rpc/`)** : appels RPC internes Google (`_/LabsTailwindUi/data/batchexecute`) authentifiés avec les cookies de session et les jetons dynamiques (`SNlM0e`, `f.sid`, `bl`) + routage `authuser=N`.
* **Validation Zod 4 stricte** : chaque réponse brute (tableaux JSON imbriqués) passe par `lib/rpc/mappers.ts` avant de remonter dans le bus `BusResult<T>`.

### 2.3 Stockage à deux étages (`chrome.storage.local` + IndexedDB)
* **Conserver les 2 clés historiques** (`notybooklm-violet:data` et `notybooklm-violet:queue`) avec migration `SCHEMA_VERSION` 1 → 2 via `migrerDonnees()` (`lib/storage.ts`).
* **Ajouter `lib/db.ts` (Dexie.js / IndexedDB)** pour les données volumineuses : cache plein texte des sources, index de recherche globale, empreintes de doublons, artefacts Studio mis en cache, état d'écoute Podcast et file de tâches différées post-quota.
* **Cloisonner par `accountKey`** dès la v2 du schéma pour supporter le multi-comptes sans fuite de données.

---

## 3. Feuille de route incrémentale

### Étape 0 — Stabilisation P0 (bloquante)
1. **Corriger R1 (`lib/importer.ts`)** : passer l'item courant à `status: 'running'` avant `ADD_SOURCE`, puis recharger la file après l'appel avant d'exécuter `appliquerResultat()`.
2. **Corriger R2 (`entrypoints/background.ts` + `wxt.config.ts`)** : ajouter la permission `alarms` et une alarme périodique `resume-queue` pour reprendre une file `running` après suspension du Service Worker MV3.
3. **Corriger R3 & R4** : valider l'URL de `OPEN_NOTEBOOK_TAB` avec `estUrlNotebook()`, remplacer le parseur XML regex de `lib/feeds.ts` par `fast-xml-parser`, et utiliser `settings.timeoutMs` dans `notebooklm.content/index.ts`.
4. **Tests & Concurrence (R5 & R6)** : centraliser les écritures de stockage côté background et ajouter Vitest (`npm test`) sur `lib/queue.ts`, `lib/importer.ts`, `lib/storage.ts` et `lib/feeds.ts`.

### Phase 2 — Socle RPC, Dashboard Carnets & Recherche globale

> **Tranche 1 livrée (29/11/2026) :** schéma v2, synchronisation durable des carnets, Dashboard Carnets et socle `lib/rpc/` sans `rpcid` capturé. Restent à faire : capture des `rpcid`, Dexie/IndexedDB, recherche globale et Collections natives.

* Socle `lib/rpc/` (`auth.ts`, `client.ts`, `endpoints.ts`, `mappers.ts`) + nouveaux messages dans `types/messages.ts`.
* Migration `SCHEMA_VERSION = 2` : rattachement des dossiers/tags locaux aux vrais `notebookId`, `role` (`owner`/`editor`/`viewer`), `syncedAt`, `accountKey`, mode lecture seule sur carnets partagés.
* **Dashboard `entrypoints/dashboard/` (onglet Carnets)** :
  * Bandeau de connexion NotebookLM (`Ouvrir NotebookLM` + `Actualiser`).
  * Sous-onglets `Mes carnets (N)` / `Partagés avec moi (N)`.
  * Barre d'outils complète : bascule `Collections (Google)` / `Tags (local)` + `Gérer` (vue 2 volets + Undo), bascule Liste / Grille, Export/Import, `+ Nouveau`.
  * Encart explicatif distinguant Tags locaux et Collections synchronisées.
* Collections natives Google (emoji, multi-appartenance, conversion des tags en 1 clic), Libellés de sources (+ auto-classification IA), Dossiers de sources locaux (jusqu'à 50/carnet, drag & drop), Recherche globale (`Fuse.js` + `lib/db.ts`) et renommage individuel/groupé.

### Phase 3 — Exports complets & Boîte à outils Sources
* **Exports (`lib/exports/`)** : ZIP Markdown (`jszip`, URL source en en-tête) et JSON consolidé avec dossiers ; export du Chat en Markdown (`turndown`) et PDF (`@media print` + `katex`) avec sélection des questions et sources citées.
* **Sources (`lib/sources-tools.ts`)** : doublons hybrides (`cleUrl()` + SimHash/Jaccard), Diff côte à côte (`diff-match-patch`), fusion avec contrôle de taille, copie/déplacement inter-carnets, détection et resynchronisation groupée des sources obsolètes.

### Phase 4 — Prompts `/` (Shortcodes) & Barre d'actions rapides in-page
* **Dashboard & Side Panel (Prompts)** : champ `shortcode` (ex. `/sum`), compteur (`X/100`), import/export JSON, bandeau d'avertissement de sauvegarde locale avec lien direct vers Backup, et correction de « Rétablir les 5 exemples » (sans doublons).
* **In-page (`entrypoints/notebooklm.content/index.ts`)** : menu contextuel `/prompt` (Shadow Root) dans le chat NotebookLM et dans les instructions Studio, envoi optionnel automatique après injection, et barre d'actions rapides configurable sur les pages carnet.

### Phase 5 — Studio avancé, Visionneuse interne & Podcast Player
* Câblage de `generateAlso` dans `ENQUEUE_URLS` et `ImportTab.tsx`.
* Moteur Studio (`lib/studio.ts`) : 8 types Studio (dont Video Overviews Short 60s + « Suggérer des idées » IA), Presets (30+), multi-types, mode « 1 élément par ligne » avec `{{topic}}` (jusqu'à 10/lot), batch multi-carnets (jusqu'à 20), suivi du quota IA + file différée (`chrome.alarms`), vue *How it was made* et *Retry failed only*.
* Visionneuse interne (`dashboard`) : Quiz, Flashcards (mélange, retournement, auto-évaluation, plein écran, clavier, reprise), cartes mentales, slides, infographies, tableaux, rendu `KaTeX`, mode *Rendered / Raw*, exports CSV (Quiz, Anki `Basic`, tableaux, mappage sources) et ZIP.
* **Podcast Player (`dashboard` onglet Podcast)** : sélecteur de portée (`20 derniers`, `50 derniers`, `Tous`) + bouton `Scanner`, lecteur audio intégré, marquage automatique « écouté » à 90 %, téléchargement MP3/MP4 individuel ou ZIP.

### Phase 6 — Accueil, Widget Langue flottant, Multi-comptes & Finition
* **Dashboard (onglet Accueil — `Vue d'ensemble` / `Paramètres`)** :
  * Carte **Langues** : sélecteur Interface + boutons d'ajout rapide (`+ français`, `+ English`, `+ español`, `+ Deutsch`) + langue de sortie IA (activée dès que NotebookLM est connecté).
  * Carte **Widget flottant de langue** : interrupteur `Afficher`, **sélecteur visuel de position** (Haut/Milieu/Bas × Gauche/Droite) et **orientation** (`Horizontal` / `Vertical`), injecté en Shadow Root sur NotebookLM.
* Multi-comptes (`authuser` + avatars colorés + cloisonnement strict des données).
* Thèmes Clair / Système en complément du thème **NotebookLM Violet**, suppression des dernières chaînes codées en dur (`lib/i18n.ts`), backup granulaire par catégorie (`lib/backup.ts`) et virtualisation (`@tanstack/react-virtual`) sur `ImportTab`.

---

## 4. Arborescence cible & Manifeste

```text
entrypoints/
├── background.ts              # + chrome.alarms, routage RPC & file Studio différée
├── sidepanel/                 # Flux rapides (Import, Onglets, YouTube, Bibliothèque, Prompts, Paramètres)
├── dashboard/                 # NOUVEAU : vue plein écran (Accueil, Carnets, Podcast, Prompts, Visionneuse, Diff)
├── notebooklm.content/        # + barre actions rapides, menu /prompt, widget langue flottant (Shadow Root)
└── youtube.content/           # + match m.youtube.com

lib/
├── rpc/                       # NOUVEAU : client.ts, auth.ts, endpoints.ts, mappers.ts (Zod 4)
├── db.ts                      # NOUVEAU : Dexie.js (cache sources, index recherche, audio, queue Studio)
├── studio.ts                  # NOUVEAU : presets, {{topic}}, batch multi-carnets, quota IA
├── sources-tools.ts           # NOUVEAU : doublons sémantiques, diff, fusion, copie/déplacement, sync
└── exports/                   # NOUVEAU : zip-md.ts, chat-export.ts, csv-anki.ts, print-pdf.ts
```

Ajouts dans `wxt.config.ts` :
* Permissions : `alarms`, `unlimitedStorage`.
* Host permissions / matches YouTube : ajouter `https://m.youtube.com/*`.