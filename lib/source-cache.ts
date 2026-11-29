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
