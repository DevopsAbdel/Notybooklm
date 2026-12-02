/** Modèles de données partagés entre le Side Panel, le Service Worker et les content scripts. */

export type Id = string;

export interface Folder {
  id: Id;
  name: string;
  parentId: Id | null;
  createdAt: number;
  /** Clé du compte Google ; `'default'` pour un dossier créé hors multi-compte. */
  accountKey: string;
  /** Carnet propriétaire du dossier de sources ; `null` pour un dossier de bibliothèque historique. */
  notebookId: Id | null;
}

export type TagColor = '#8B5CF6' | '#7C3AED' | '#6D28D9' | '#A78BFA' | '#C084FC' | '#22C55E' | '#F59E0B' | '#EF4444';

export interface Tag {
  id: Id;
  name: string;
  color: TagColor;
  createdAt: number;
}

export interface Notebook {
  id: Id;
  title: string;
  url: string;
  folderId: Id | null;
  tagIds: Id[];
  notes: string;
  createdAt: number;
  updatedAt: number;
  /** Identifiant réel du carnet NotebookLM ; `null` pour une fiche saisie à la main. */
  notebookId: string | null;
  /** Rôle de l'utilisateur sur le carnet synchronisé. */
  role: NotebookRole;
  /** Horodatage de la dernière synchronisation ; `null` tant que la fiche reste locale. */
  syncedAt: number | null;
  /** Clé du compte Google (`authuser`) ; `'default'` hors multi-compte. */
  accountKey: string;
}

export interface Prompt {
  id: Id;
  title: string;
  /** Raccourci tapé dans NotebookLM, ex. "/resume". */
  shortcode: string;
  content: string;
  tagIds: Id[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  importDelayMs: number;
  jitterMs: number;
  maxAttempts: number;
  timeoutMs: number;
  scrollDelayMs: number;
  maxScrollSteps: number;
  includeAllWindows: boolean;
  /** Envoie automatiquement le prompt après injection dans NotebookLM. */
  promptAutoSend: boolean;
  /** Actions rapides affichées en barre in-page sur les carnets. */
  quickActions: string[];
}

/** Schéma complet persisté dans chrome.storage.local et exporté dans la sauvegarde JSON. */
export interface AppData {
  schemaVersion: number;
  folders: Folder[];
  tags: Tag[];
  notebooks: Notebook[];
  prompts: Prompt[];
  settings: Settings;
  seeded: boolean;
}

export type ImportStatus = 'pending' | 'running' | 'success' | 'failed' | 'cancelled';

export type ImportErrorCode =
  | 'SELECTOR_NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'PAGE_NOT_READY'
  | 'TIMEOUT'
  | 'NO_NOTEBOOK_TAB'
  | 'CONTENT_SCRIPT_UNAVAILABLE'
  | 'NETWORK_OR_DOM_ERROR'
  | 'UNKNOWN';

export interface ImportError {
  code: ImportErrorCode;
  message: string;
}

export interface ImportItem {
  id: Id;
  url: string;
  title: string;
  status: ImportStatus;
  attempts: number;
  error: ImportError | null;
  createdAt: number;
  nextAttemptAt: number;
  completedAt: number | null;
}

export type QueueStatus = 'idle' | 'running' | 'paused';

/** File d'attente persistée séparément des données utilisateur. */
export interface ImportQueue {
  schemaVersion: number;
  status: QueueStatus;
  items: ImportItem[];
  activeTabId: number | null;
  currentId: Id | null;
  updatedAt: number;
}

export interface PlaylistVideo {
  id: Id;
  videoId: string;
  title: string;
  url: string;
  duration: string | null;
  available: boolean;
}

export interface PlaylistExtraction {
  playlistId: string;
  title: string;
  videos: PlaylistVideo[];
  truncated: boolean;
}

export interface TabInfo {
  tabId: number;
  title: string;
  url: string;
  favIconUrl: string | null;
}

/** Rôle d'un carnet réel tel qu'affiché par NotebookLM. */
export type NotebookRole = 'owner' | 'editor' | 'viewer' | 'unknown';

/** Carnet réel lu depuis la page d'accueil NotebookLM (aucune donnée stockée pour l'instant). */
export interface RealNotebook {
  id: string;
  title: string;
  url: string;
  role: NotebookRole;
  accountKey: string;
}

/** Type d'une source, partagé entre le RPC, le DOM et le cache IndexedDB. */
export type SourceKind = 'url' | 'pdf' | 'video' | 'file' | 'unknown';

/** Disponibilité du texte intégral d'une source dans le cache local. */
export type SourceTexteStatut = 'non-disponible' | 'disponible';

/** Source déjà présente dans un carnet réel, utilisée pour la détection de doublons. */
export interface SourceRef {
  url: string;
  title: string;
  kind: SourceKind;
  /** Identifiant renvoyé par le RPC ; `url` devient alors une référence locale au carnet. */
  id?: string;
}

/**
 * Source mise en cache dans IndexedDB (`lib/db.ts`), jamais dans les deux clés
 * historiques de `chrome.storage.local`.
 */
export interface SourceCache {
  accountKey: string;
  notebookId: string;
  sourceId: string;
  url: string;
  title: string;
  kind: SourceKind;
  /** Empreinte stable de l'URL ou du texte, `null` tant qu'elle n'est pas calculée. */
  contentHash: string | null;
  /** Mapper `VfAZjd` validé le 2026-11-29 ; la persistance n'est pas encore câblée. */
  texte: SourceTexteStatut;
  /** Dossier local du carnet auquel la source est rattachée, `null` sinon. */
  folderId: string | null;
  updatedAt: number;
}

/** Extrait de texte associé à une source mise en cache. */
export interface SnippetCache {
  id: string;
  accountKey: string;
  notebookId: string;
  sourceId: string;
  text: string;
  createdAt: number;
}

/** Contrats partagés de la recherche globale du Dashboard. */
export type CategorieRecherche = 'carnet' | 'source' | 'tag' | 'dossier';
export type FiltreCategorie = 'tout' | CategorieRecherche;
export type ChampCorrespondance = 'titre' | 'tags' | 'url' | 'texte';

export interface FiltresRecherche {
  categorie: FiltreCategorie;
  kinds: SourceKind[];
}

export interface CorrespondanceRecherche {
  champ: ChampCorrespondance;
  /** Indices [début, fin[ dans le champ affiché (fin exclusive). */
  indices: ReadonlyArray<readonly [number, number]>;
  /** Vrai lorsque le terme normalisé apparaît littéralement dans le champ. */
  exact: boolean;
}

export interface ResultatRecherche {
  categorie: CategorieRecherche;
  id: string;
  titre: string;
  contexte: string;
  url: string | null;
  kind: SourceKind | null;
  /** Score interne, le plus bas étant le meilleur. */
  score: number;
  correspondances: CorrespondanceRecherche[];
  /** Identifiant DOM de la carte ou de la section à atteindre. */
  cible: string;
}

/** Origine des données lues dans la session NotebookLM. */
export type ModeLecture = 'rpc' | 'dom';

/** État de la session détectée, remonté au Dashboard pour un affichage explicite. */
export interface SessionNotebook {
  connecte: boolean;
  /** Domaine Google réellement ouvert (`notebooklm.google.com` ou `notebook.google.com`). */
  domaine: string | null;
  /** `rpc` quand l'appel capturé a réussi, `dom` pour le repli, `null` si déconnecté. */
  mode: ModeLecture | null;
}

/** Résultat d'une lecture de carnets avec l'état de la session utilisée. */
export interface ListeCarnetsResultat {
  carnets: RealNotebook[];
  session: SessionNotebook;
}

/** Lien découvert dans un sitemap, un flux RSS/Atom ou une page web. */
export interface DiscoveredLink {
  url: string;
  title: string;
  domain: string;
  origin: 'sitemap' | 'feed' | 'page';
}

/**
 * Sélection d'un export de sources. Les carnets, sources, dossiers et extraits
 * sont déjà filtrés par l'interface : les fonctions d'export restent pures et
 * ne touchent ni au stockage ni au réseau.
 */
export interface SourceExportOptions {
  accountKey: string;
  carnets: ReadonlyArray<{
    id: string;
    title: string;
    url: string;
    notes: string;
    notebookId: string | null;
  }>;
  sources: ReadonlyArray<SourceCache>;
  folders: ReadonlyArray<Folder>;
  /** Extraits de texte disponibles, indexés par `sourceId`. */
  extraits: Readonly<Record<string, string>>;
}

/** Source citée dans une réponse du chat. */
export interface Citation {
  titre: string;
  url: string | null;
}

/**
 * Tour de conversation extrait du DOM ou du RPC. `reponseHtml` reste une
 * donnée brute : le sérialiseur la convertit en Markdown, aucun composant ne
 * l'injecte directement.
 */
export interface ChatTour {
  id: string;
  question: string;
  reponseHtml: string;
  citations: Citation[];
}

/** Diff ligne par ligne entre deux sources, consommé par un rendu JSX pur. */
export interface DiffResultat {
  referenceId: string;
  comparaisonId: string;
  segments: ReadonlyArray<{
    type: 'egal' | 'ajoute' | 'retire';
    texte: string;
  }>;
}
