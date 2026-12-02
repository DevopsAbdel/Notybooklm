/**
 * Bus de messages typé entre le Side Panel, le Service Worker et les content scripts.
 * Aucun message n'est envoyé à un serveur : tout transite par chrome.runtime / chrome.tabs.
 */
import { t } from '~/lib/i18n';

import type {
  AppData,
  Prompt,
  ChatTour,
  DiscoveredLink,
  FiltresRecherche,
  ImportQueue,
  ListeCarnetsResultat,
  PlaylistExtraction,
  ResultatRecherche,
  SnippetCache,
  SourceCache,
  SourceRef,
  TabInfo,
} from './models';

export interface BusError {
  code: string;
  message: string;
}

export type BusResult<T> = { ok: true; data: T } | { ok: false; error: BusError };

export function ok<T>(data: T): BusResult<T> {
  return { ok: true, data };
}

export function fail(code: string, message: string): BusResult<never> {
  return { ok: false, error: { code, message } };
}

/** Requêtes envoyées au Service Worker par le Side Panel (ou par un content script). */
export type BackgroundRequest =
  | { type: 'PING' }
  | { type: 'GET_APP_DATA' }
  | { type: 'OPEN_SIDE_PANEL' }
  | { type: 'GET_QUEUE' }
  | {
      type: 'ENQUEUE_URLS';
      urls: string[];
      titles?: string[];
      tabId?: number;
      /** Carnet réel cible, résolu en onglet par le Service Worker. */
      notebookUrl?: string;
      /** Champ réservé à la Phase 5 (génération Studio) : accepté mais non traité pour l'instant. */
      generateAlso?: boolean;
    }
  | { type: 'OPEN_DASHBOARD' }
  | { type: 'LIST_REAL_NOTEBOOKS'; openIfMissing?: boolean }
  | { type: 'SYNC_REAL_NOTEBOOKS'; openIfMissing?: boolean }
  | { type: 'LIST_NOTEBOOK_SOURCES'; notebookUrl: string }
  | { type: 'CACHE_SOURCES'; notebookUrl: string; accountKey?: string }
  | { type: 'LIST_CACHED_SOURCES'; notebookUrl: string; accountKey?: string }
  | { type: 'LIST_EXPORT_CACHE'; notebookIds: string[]; accountKey?: string }
  | { type: 'FIND_DUPLICATE_SOURCES'; notebookIds: string[]; accountKey?: string }
  | { type: 'DIFF_SOURCES'; notebookId: string; referenceId: string; comparaisonId: string; accountKey?: string }
  | { type: 'MERGE_SOURCES'; notebookId: string; sourceIds: string[]; accountKey?: string }
  | { type: 'COPY_SOURCES'; fromNotebookId: string; toNotebookId: string; sourceIds: string[]; accountKey?: string }
  | { type: 'MOVE_SOURCES'; fromNotebookId: string; toNotebookId: string; sourceIds: string[]; accountKey?: string }
  | { type: 'LIST_OBSOLETE_SOURCES'; notebookIds: string[]; maxAgeDays?: number; accountKey?: string }
  | { type: 'RESYNC_OBSOLETE_SOURCES'; notebookIds: string[]; maxAgeDays?: number; accountKey?: string }
  | { type: 'PURGE_SOURCE_CACHE'; accountKey?: string }
  | { type: 'PURGE_NOTEBOOK_CACHE'; notebookId: string; accountKey?: string }
  | {
      type: 'MOVE_SOURCES_TO_FOLDER';
      notebookId: string;
      sourceIds: string[];
      folderId: string | null;
      accountKey?: string;
    }
  | {
      type: 'RENAME_CACHED_SOURCES';
      notebookId: string;
      updates: Array<{ sourceId: string; titre: string }>;
      accountKey?: string;
    }
  | {
      type: 'SEARCH_GLOBAL';
      requete: string;
      filtres?: FiltresRecherche;
      accountKey?: string;
    }
  | { type: 'FETCH_LINK_FEED'; url: string }
  | { type: 'EXTRACT_PAGE_LINKS' }
  | { type: 'EXTRACT_NOTEBOOK_CHAT'; notebookUrl?: string }
  | { type: 'GET_PROMPTS_STATE' }
  | { type: 'QUEUE_PAUSE' }
  | { type: 'QUEUE_RESUME' }
  | { type: 'QUEUE_CANCEL_ALL' }
  | { type: 'QUEUE_CANCEL_ITEM'; itemId: string }
  | { type: 'QUEUE_RETRY_FAILED' }
  | { type: 'QUEUE_CLEAR_FINISHED' }
  | { type: 'QUEUE_EXPORT_LOG' }
  | { type: 'LIST_TABS'; allWindows: boolean }
  | { type: 'GET_ACTIVE_TAB' }
  | { type: 'FIND_NOTEBOOK_TAB' }
  | { type: 'LIST_NOTEBOOK_TABS' }
  | { type: 'OPEN_NOTEBOOK_TAB'; url: string }
  | { type: 'EXTRACT_PLAYLIST'; tabId: number }
  | { type: 'INJECT_PROMPT'; tabId: number; text: string; autoSend?: boolean };

export interface BackgroundResponseMap {
  PING: { pong: true };
  GET_APP_DATA: AppData;
  OPEN_SIDE_PANEL: { opened: true };
  OPEN_DASHBOARD: TabInfo;
  GET_QUEUE: ImportQueue;
  ENQUEUE_URLS: { added: number; duplicates: number };
  LIST_REAL_NOTEBOOKS: ListeCarnetsResultat;
  SYNC_REAL_NOTEBOOKS: { added: number; updated: number; removed: number; total: number };
  LIST_NOTEBOOK_SOURCES: SourceRef[];
  CACHE_SOURCES: { cached: number };
  LIST_CACHED_SOURCES: SourceCache[];
  LIST_EXPORT_CACHE: { sources: SourceCache[]; extraits: SnippetCache[] };
  FIND_DUPLICATE_SOURCES: { groupes: Array<{ cle: string; raison: 'url' | 'contenu'; sources: SourceCache[] }> };
  DIFF_SOURCES: { diff: import('./models').DiffResultat };
  MERGE_SOURCES: { source: SourceCache; mergedIds: string[]; avertissement: string | null };
  COPY_SOURCES: { copied: number };
  MOVE_SOURCES: { moved: number };
  LIST_OBSOLETE_SOURCES: { sources: SourceCache[] };
  RESYNC_OBSOLETE_SOURCES: { marked: number };
  PURGE_SOURCE_CACHE: { removed: number };
  PURGE_NOTEBOOK_CACHE: { removed: number };
  MOVE_SOURCES_TO_FOLDER: { moved: number };
  RENAME_CACHED_SOURCES: { renamed: number };
  SEARCH_GLOBAL: ResultatRecherche[];
  FETCH_LINK_FEED: DiscoveredLink[];
  EXTRACT_PAGE_LINKS: DiscoveredLink[];
  EXTRACT_NOTEBOOK_CHAT: ChatTour[];
  QUEUE_PAUSE: ImportQueue;
  QUEUE_RESUME: ImportQueue;
  QUEUE_CANCEL_ALL: ImportQueue;
  QUEUE_CANCEL_ITEM: ImportQueue;
  QUEUE_RETRY_FAILED: ImportQueue;
  QUEUE_CLEAR_FINISHED: ImportQueue;
  QUEUE_EXPORT_LOG: { text: string };
  LIST_TABS: TabInfo[];
  GET_ACTIVE_TAB: TabInfo | null;
  FIND_NOTEBOOK_TAB: TabInfo | null;
  LIST_NOTEBOOK_TABS: TabInfo[];
  OPEN_NOTEBOOK_TAB: TabInfo;
  EXTRACT_PLAYLIST: PlaylistExtraction;
  INJECT_PROMPT: { injected: true };
}

export type BackgroundType = BackgroundRequest['type'];
export type BackgroundResult<K extends BackgroundType> = BusResult<BackgroundResponseMap[K]>;

/** Requêtes envoyées par le Service Worker à un content script. */
export type ContentRequest =
  | { type: 'CONTENT_PING' }
  | { type: 'ADD_SOURCE'; url: string; itemId: string }
  | { type: 'CONTENT_INJECT_PROMPT'; text: string; autoSend?: boolean }
  | { type: 'CONTENT_EXTRACT_PLAYLIST' }
  | { type: 'CONTENT_LIST_NOTEBOOKS' }
  | { type: 'CONTENT_LIST_SOURCES' }
  | { type: 'CONTENT_EXTRACT_CHAT' };

export interface ContentResponseMap {
  CONTENT_PING: { pong: true; script: 'notebooklm' | 'youtube' };
  ADD_SOURCE: { url: string };
  CONTENT_INJECT_PROMPT: { injected: true };
  CONTENT_EXTRACT_PLAYLIST: PlaylistExtraction;
  CONTENT_LIST_NOTEBOOKS: ListeCarnetsResultat;
  CONTENT_LIST_SOURCES: SourceRef[];
  CONTENT_EXTRACT_CHAT: ChatTour[];
}

export type ContentType = ContentRequest['type'];
export type ContentResult<K extends ContentType> = BusResult<ContentResponseMap[K]>;

function estObjet(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function estResult(value: unknown): value is BusResult<unknown> {
  return (
    estObjet(value) &&
    (value['ok'] === true || value['ok'] === false) &&
    'error' in value !== (value['ok'] === true)
  );
}

export function isBackgroundRequest(value: unknown): value is BackgroundRequest {
  return estObjet(value) && typeof value['type'] === 'string';
}

export function isContentRequest(value: unknown): value is ContentRequest {
  return estObjet(value) && typeof value['type'] === 'string';
}

/** Envoie une requête au Service Worker et normalise la réponse. */
export async function sendToBackground<K extends BackgroundType>(
  message: Extract<BackgroundRequest, { type: K }>,
): Promise<BackgroundResult<K>> {
  const brut: unknown = await chrome.runtime.sendMessage(message);
  if (!estResult(brut)) {
    return fail('INVALID_RESPONSE', t.errors.invalidResponse);
  }
  return brut as BackgroundResult<K>;
}

/** Envoie une requête à un onglet et normalise la réponse. */
export async function sendToTab<K extends ContentType>(
  tabId: number,
  message: Extract<ContentRequest, { type: K }>,
): Promise<ContentResult<K>> {
  const brut: unknown = await chrome.tabs.sendMessage(tabId, message);
  if (!estResult(brut)) {
    return fail('INVALID_RESPONSE', t.errors.invalidResponse);
  }
  return brut as ContentResult<K>;
}

/** Vérifie qu'une réponse est un succès et lève une erreur lisible sinon. */
export function requireSuccess<T>(result: BusResult<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.data;
}
