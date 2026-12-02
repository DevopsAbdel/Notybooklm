/**
 * Alimentation du cache IndexedDB à partir des sources réellement présentes
 * dans un carnet NotebookLM.
 *
 * La lecture passe exclusivement par `listerSourcesCarnet()` : celui-ci utilise
 * le `rpcid` vérifié `RPCIDS.listSources` (`rLM1Ne`) puis, si la session RPC
 * n'est pas exploitable, le repli propre `CONTENT_LIST_SOURCES` du content
 * script. Aucun `rpcid` non capturé n'est appelé ici.
 */
import { COMPTE_LOCAL } from './defaults';
import { copierSourcesCache, deplacerSourcesCache, supprimerSourcesCache } from './db';
import { detecterDoublons, detecterSourcesObsoletes, diffSources, fusionnerSources } from './sources-tools';
import {
  empreinteSource,
  enregistrerSources,
  lireSnippetsCompte,
  lireSources,
  lireSourcesCompte,
  purgerCache,
  purgerCompte,
} from './db';
import { enErreurBus } from './errors';
import { t } from './i18n';
import { listerSourcesCarnet } from './notebooks';
import { RPCIDS } from './rpc/rpcids';
import { estUrlNotebook, normaliserUrl } from './urls';

import { fail, ok } from '~/types/messages';
import type { BusResult } from '~/types/messages';
import type { SnippetCache, SourceCache } from '~/types/models';

/** Extrait l'identifiant d'un carnet depuis une URL NotebookLM validée. */
export function identifiantNotebookDepuisUrl(url: string): string | null {
  const propre = normaliserUrl(url);
  if (!propre || !estUrlNotebook(propre)) return null;
  const segments = new URL(propre).pathname.split('/').filter(Boolean);
  if (segments[0] !== 'notebook') return null;
  const identifiant = segments[1];
  return identifiant && /^[\w-]+$/.test(identifiant) ? identifiant : null;
}

function erreurBus(erreur: unknown): BusResult<never> {
  const normalisee = enErreurBus(erreur);
  return fail(normalisee.code, normalisee.message);
}

/** Met en cache les sources d'un carnet ; remplace les métadonnées précédentes. */
export async function alimenterCacheSources(
  notebookUrl: string,
  accountKey: string = COMPTE_LOCAL,
): Promise<BusResult<{ cached: number }>> {
  const notebookId = identifiantNotebookDepuisUrl(notebookUrl);
  if (!notebookId) return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
  if (!RPCIDS.listSources) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);

  try {
    const lecture = await listerSourcesCarnet(notebookUrl);
    if (!lecture.ok) return lecture;
    const cached = await enregistrerSources(
      accountKey,
      notebookId,
      lecture.data.map((source) => ({
        sourceId: source.id ?? empreinteSource(source.url),
        url: source.url,
        title: source.title,
        kind: source.kind,
      })),
    );
    return ok({ cached });
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

/** Lit le cache d'un carnet pour un compte donné. */
export async function lireSourcesCache(
  notebookUrl: string,
  accountKey: string = COMPTE_LOCAL,
): Promise<BusResult<SourceCache[]>> {
  const notebookId = identifiantNotebookDepuisUrl(notebookUrl);
  if (!notebookId) return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
  try {
    return ok(await lireSources(accountKey, notebookId));
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

/**
 * Lit en une seule passe le cache nécessaire à un export multi-carnets.
 * Le cloisonnement par `accountKey` est conservé : aucun carnet d'un autre
 * compte ne peut remonter dans l'export.
 */
export async function lireCacheExport(
  notebookIds: readonly string[],
  accountKey: string = COMPTE_LOCAL,
): Promise<BusResult<{ sources: SourceCache[]; extraits: SnippetCache[] }>> {
  try {
    const retenus = new Set(notebookIds);
    const [sources, extraits] = await Promise.all([
      lireSourcesCompte(accountKey),
      lireSnippetsCompte(accountKey),
    ]);
    return ok({
      sources: sources.filter((source) => retenus.has(source.notebookId)),
      extraits: extraits.filter((extrait) => retenus.has(extrait.notebookId)),
    });
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

/** Purge manuelle du cache : un compte précis, ou tous les comptes. */
export async function purgerCacheDepuisBus(
  accountKey?: string,
): Promise<BusResult<{ removed: number }>> {
  try {
    const removed = accountKey ? await purgerCompte(accountKey) : await purgerCache();
    return ok({ removed });
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

async function sourcesCompte(notebookIds: string[], accountKey: string): Promise<SourceCache[]> {
  return (await lireSourcesCompte(accountKey)).filter((s) => notebookIds.includes(s.notebookId));
}

export async function trouverDoublonsCache(
  notebookIds: string[],
  accountKey: string = COMPTE_LOCAL,
): Promise<BusResult<{ groupes: Array<{ cle: string; raison: 'url' | 'contenu'; sources: SourceCache[] }> }>> {
  try {
    const sources = await sourcesCompte(notebookIds, accountKey);
    const extraits = Object.fromEntries((await lireSnippetsCompte(accountKey)).map((s) => [s.sourceId, s.text]));
    return ok({ groupes: detecterDoublons(sources, extraits) });
  } catch (erreur) { return erreurBus(erreur); }
}

export async function diffSourcesCache(
  accountKey: string,
  notebookId: string,
  referenceId: string,
  comparaisonId: string,
): Promise<BusResult<{ diff: import('~/types/models').DiffResultat }>> {
  try {
    const sources = await lireSources(accountKey, notebookId);
    const ref = sources.find((s) => s.sourceId === referenceId);
    const cmp = sources.find((s) => s.sourceId === comparaisonId);
    if (!ref || !cmp) return fail('SOURCE_NOT_FOUND', t.errors.invalidResponse);
    const extraits = Object.fromEntries((await lireSnippetsCompte(accountKey)).filter((s) => s.notebookId === notebookId).map((s) => [s.sourceId, s.text]));
    return ok({ diff: diffSources(ref, cmp, extraits) });
  } catch (erreur) { return erreurBus(erreur); }
}

export async function fusionnerSourcesCache(
  accountKey: string,
  notebookId: string,
  sourceIds: string[],
): Promise<BusResult<{ source: SourceCache; mergedIds: string[]; avertissement: string | null }>> {
  try {
    const sources = (await lireSources(accountKey, notebookId)).filter((s) => sourceIds.includes(s.sourceId));
    if (sources.length < 2) return fail('NOT_ENOUGH_SOURCES', t.errors.exportEmpty);
    const extraits = Object.fromEntries((await lireSnippetsCompte(accountKey)).filter((s) => s.notebookId === notebookId).map((s) => [s.sourceId, s.text]));
    const fusion = fusionnerSources(sources, extraits);
    const [gardee, ...autres] = sources;
    const sourceGardee: SourceCache = { ...fusion.source, sourceId: gardee!.sourceId };
    await enregistrerSources(accountKey, notebookId, [sourceGardee]);
    await supprimerSourcesCache(accountKey, notebookId, autres.map((s) => s.sourceId));
    return ok({ source: sourceGardee, mergedIds: autres.map((s) => s.sourceId), avertissement: fusion.avertissement });
  } catch (erreur) { return erreurBus(erreur); }
}

export async function copierSourcesBus(
  accountKey: string,
  fromNotebookId: string,
  toNotebookId: string,
  sourceIds: string[],
): Promise<BusResult<{ copied: number }>> {
  try { return ok({ copied: await copierSourcesCache(accountKey, fromNotebookId, toNotebookId, sourceIds) }); }
  catch (erreur) { return erreurBus(erreur); }
}

export async function deplacerSourcesBus(
  accountKey: string,
  fromNotebookId: string,
  toNotebookId: string,
  sourceIds: string[],
): Promise<BusResult<{ moved: number }>> {
  try { return ok({ moved: await deplacerSourcesCache(accountKey, fromNotebookId, toNotebookId, sourceIds) }); }
  catch (erreur) { return erreurBus(erreur); }
}

export async function listerSourcesObsoletesCache(
  notebookIds: string[],
  accountKey: string = COMPTE_LOCAL,
  maxAgeDays = 30,
): Promise<BusResult<{ sources: SourceCache[] }>> {
  try {
    const sources = await sourcesCompte(notebookIds, accountKey);
    return ok({ sources: detecterSourcesObsoletes(sources, Date.now(), maxAgeDays * 24 * 60 * 60 * 1000) });
  } catch (erreur) { return erreurBus(erreur); }
}

export async function marquerObsoletesPourResync(
  notebookIds: string[],
  accountKey: string = COMPTE_LOCAL,
  maxAgeDays = 30,
): Promise<BusResult<{ marked: number }>> {
  try {
    const obsoletes = detecterSourcesObsoletes(await sourcesCompte(notebookIds, accountKey), Date.now(), maxAgeDays * 24 * 60 * 60 * 1000);
    // Marquage local: on touche updatedAt? Non - resync signifie ré-alimenter. Ici on purge leur texte local pour forcer refresh au prochain cache.
    let marked = 0;
    for (const source of obsoletes) {
      await enregistrerSources(accountKey, source.notebookId, [{ url: source.url, title: source.title, kind: source.kind, sourceId: source.sourceId }]);
      marked += 1;
    }
    return ok({ marked });
  } catch (erreur) { return erreurBus(erreur); }
}
