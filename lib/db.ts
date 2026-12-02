/**
 * Stockage à deux étages — étage IndexedDB (Dexie).
 *
 * Ce module ne touche JAMAIS à `chrome.storage.local` : les deux clés
 * historiques (`notybooklm-violet:data` et `notybooklm-violet:queue`) restent
 * gérées exclusivement par `lib/storage.ts`. Les données volumineuses (sources
 * et extraits de texte) vivent ici, cloisonnées par `accountKey`.
 *
 * `hPTbtc` est confirmé comme identifiant de conversation, pas comme contenu.
 * Le texte intégral est porté par `VfAZjd`, dont le mapper strict a été validé
 * le 2026-11-29. Tant que le câblage complet n'est pas livré, les sources
 * restent enregistrées avec `texte: 'non-disponible'`.
 */
import Dexie, { type Table } from 'dexie';
import { z } from 'zod';

import { ExtensionError } from './errors';
import { t } from './i18n';

import type { SnippetCache, SourceCache, SourceKind } from '~/types/models';

export const NOM_BASE = 'notybooklm-violet-cache';
const VERSION_BASE = 1;

/** Schéma Dexie v1 — les champs ajoutés plus tard se feront via `version(2)`. */
export const SCHEMA_CACHE_V1 = {
  sources:
    '[accountKey+notebookId+sourceId], [accountKey+notebookId], accountKey, notebookId, url, kind, contentHash, updatedAt',
  snippets: 'id, accountKey, [accountKey+notebookId], [accountKey+notebookId+sourceId], createdAt',
} as const satisfies Record<string, string>;

const compteSchema = z.string().trim().min(1).max(128);
const identifiantSchema = z.string().trim().min(1).max(256);
const kindSchema = z.enum(['url', 'pdf', 'video', 'file', 'unknown']);
const empreinteSchema = z
  .string()
  .regex(/^[0-9a-f]{8}$/)
  .nullable();

const sourceSchema = z.strictObject({
  accountKey: compteSchema,
  notebookId: identifiantSchema,
  sourceId: identifiantSchema,
  url: z.url(),
  title: z.string().max(2_000),
  kind: kindSchema,
  contentHash: empreinteSchema,
  texte: z.enum(['non-disponible', 'disponible']),
  folderId: z.string().nullable().default(null),
  updatedAt: z.number().int().nonnegative(),
});

const snippetSchema = z.strictObject({
  id: identifiantSchema,
  accountKey: compteSchema,
  notebookId: identifiantSchema,
  sourceId: identifiantSchema,
  text: z.string().max(100_000),
  createdAt: z.number().int().nonnegative(),
});

export class BaseCache extends Dexie {
  sources!: Table<SourceCache, [string, string, string]>;
  snippets!: Table<SnippetCache, string>;

  constructor(nom: string = NOM_BASE) {
    super(nom);
    this.version(VERSION_BASE).stores(SCHEMA_CACHE_V1);
  }
}

/** Instance de production. Les tests passent leur propre base via `creerBase()`. */
const instance = new BaseCache();

/** Crée une base isolée (tests, profils de navigation distincts). */
export function creerBase(nom: string = NOM_BASE): BaseCache {
  return new BaseCache(nom);
}

/**
 * Sérialise les écritures : le Service Worker, le Dashboard et le Side Panel
 * peuvent appeler l'API en parallèle sans se chevaucher.
 */
let fileEcritures: Promise<unknown> = Promise.resolve();

function enFile<T>(tache: () => Promise<T>): Promise<T> {
  const resultat = fileEcritures.then(tache, tache);
  fileEcritures = resultat.then(
    () => undefined,
    () => undefined,
  );
  return resultat;
}

function erreurDonnees(): ExtensionError {
  return new ExtensionError('CACHE_INVALID', t.errors.cacheInvalid);
}

/** Empreinte FNV-1a 32 bits, déterministe et sans dépendance crypto. */
export function empreinteSource(valeur: string): string {
  let empreinte = 0x811c9dc5;
  const texte = valeur.trim().toLowerCase();
  for (let index = 0; index < texte.length; index += 1) {
    empreinte ^= texte.charCodeAt(index);
    empreinte = Math.imul(empreinte, 0x01000193);
  }
  return (empreinte >>> 0).toString(16).padStart(8, '0');
}

export interface EntreeSourceCache {
  sourceId: string;
  url: string;
  title: string;
  kind: SourceKind;
}

/**
 * Insère ou met à jour les métadonnées de sources d'un carnet.
 * Une source déjà en cache garde son statut de texte : un rafraîchissement
 * des métadonnées ne peut pas effacer un contenu précédemment extrait.
 */
export async function enregistrerSources(
  accountKey: string,
  notebookId: string,
  entrees: readonly EntreeSourceCache[],
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (!compteSchema.safeParse(accountKey).success || !identifiantSchema.safeParse(notebookId).success) {
      throw erreurDonnees();
    }
    const maintenant = Date.now();
    const cles = entrees.map(
      (entree) => [accountKey, notebookId, entree.sourceId] as [string, string, string],
    );
    const precedentes = await base.sources.bulkGet(cles);
    const enregistrements: SourceCache[] = [];

    for (const [index, entree] of entrees.entries()) {
      const precedente = precedentes[index];
      const analyse = sourceSchema.safeParse({
        accountKey,
        notebookId,
        sourceId: entree.sourceId,
        url: entree.url,
        title: entree.title,
        kind: entree.kind,
        contentHash: empreinteSource(`${entree.url}\n${entree.title}`),
        texte: 'non-disponible',
        folderId: precedente?.folderId ?? null,
        updatedAt: maintenant,
      });
      if (!analyse.success) throw erreurDonnees();
      enregistrements.push({
        ...analyse.data,
        texte: precedente?.texte ?? 'non-disponible',
      });
    }

    await base.sources.bulkPut(enregistrements);
    return enregistrements.length;
  });
}

/** Les enregistrements écrits avant l'ajout de `folderId` n'ont pas ce champ. */
function normaliserSource(source: SourceCache): SourceCache {
  return { ...source, folderId: source.folderId ?? null };
}

/** Lit les sources mises en cache pour un compte et un carnet donnés. */
export async function lireSources(
  accountKey: string,
  notebookId: string,
  base: BaseCache = instance,
): Promise<SourceCache[]> {
  if (!compteSchema.safeParse(accountKey).success || !identifiantSchema.safeParse(notebookId).success) {
    throw erreurDonnees();
  }
  const sources = await base.sources
    .where('[accountKey+notebookId]')
    .equals([accountKey, notebookId])
    .toArray();
  return sources.map(normaliserSource);
}

/** Lit toutes les sources d'un compte, tous carnets confondus. */
export async function lireSourcesCompte(
  accountKey: string,
  base: BaseCache = instance,
): Promise<SourceCache[]> {
  if (!compteSchema.safeParse(accountKey).success) throw erreurDonnees();
  const sources = await base.sources.where('accountKey').equals(accountKey).toArray();
  return sources.map(normaliserSource);
}

/** Lit tous les extraits de texte d'un compte, pour l'index de recherche. */
export async function lireSnippetsCompte(
  accountKey: string,
  base: BaseCache = instance,
): Promise<SnippetCache[]> {
  if (!compteSchema.safeParse(accountKey).success) throw erreurDonnees();
  return base.snippets.where('accountKey').equals(accountKey).toArray();
}

/** Supprime une source du cache, sans toucher aux autres comptes. */
export async function supprimerSource(
  accountKey: string,
  notebookId: string,
  sourceId: string,
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    const cle: [string, string, string] = [accountKey, notebookId, sourceId];
    const existante = await base.sources.get(cle);
    if (!existante) return 0;
    await base.snippets.where('[accountKey+notebookId+sourceId]').equals(cle).delete();
    await base.sources.delete(cle);
    return 1;
  });
}

/** Déplace plusieurs sources d'un carnet vers un dossier (ou `null` pour aucun). */
export async function deplacerSourcesVersDossier(
  accountKey: string,
  notebookId: string,
  sourceIds: readonly string[],
  folderId: string | null,
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (
      !compteSchema.safeParse(accountKey).success ||
      !identifiantSchema.safeParse(notebookId).success ||
      (folderId !== null && !identifiantSchema.safeParse(folderId).success)
    ) {
      throw erreurDonnees();
    }
    const uniques = [...new Set(sourceIds)];
    if (uniques.some((id) => !identifiantSchema.safeParse(id).success)) throw erreurDonnees();
    const maintenant = Date.now();
    let deplaces = 0;
    await base.transaction('rw', base.sources, async () => {
      for (const sourceId of uniques) {
        const cle: [string, string, string] = [accountKey, notebookId, sourceId];
        deplaces += await base.sources.update(cle, { folderId, updatedAt: maintenant });
      }
    });
    return deplaces;
  });
}

/** Renomme les libellés locaux des sources d'un carnet. */
export async function renommerSources(
  accountKey: string,
  notebookId: string,
  updates: ReadonlyArray<{ sourceId: string; titre: string }>,
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (
      !compteSchema.safeParse(accountKey).success ||
      !identifiantSchema.safeParse(notebookId).success ||
      updates.some(
        (update) =>
          !identifiantSchema.safeParse(update.sourceId).success ||
          !update.titre.trim() ||
          update.titre.length > 2_000,
      )
    ) {
      throw erreurDonnees();
    }
    const maintenant = Date.now();
    let modifies = 0;
    await base.transaction('rw', base.sources, async () => {
      for (const update of updates) {
        const cle: [string, string, string] = [accountKey, notebookId, update.sourceId];
        modifies += await base.sources.update(cle, {
          title: update.titre.trim(),
          updatedAt: maintenant,
        });
      }
    });
    return modifies;
  });
}

/** Purge complète du cache d'un carnet, utilisée après suppression locale. */
export async function purgerCacheCarnet(
  accountKey: string,
  notebookId: string,
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (!compteSchema.safeParse(accountKey).success || !identifiantSchema.safeParse(notebookId).success) {
      throw erreurDonnees();
    }
    const cle: [string, string] = [accountKey, notebookId];
    const [sources, snippets] = await Promise.all([
      base.sources.where('[accountKey+notebookId]').equals(cle).count(),
      base.snippets.where('[accountKey+notebookId]').equals(cle).count(),
    ]);
    await Promise.all([
      base.sources.where('[accountKey+notebookId]').equals(cle).delete(),
      base.snippets.where('[accountKey+notebookId]').equals(cle).delete(),
    ]);
    return sources + snippets;
  });
}

/**
 * Hook du mapper `VfAZjd` désormais validé : associe un texte à une source déjà
 * en cache. Non appelé par le bus tant que le câblage complet n'est pas livré.
 */
export async function enregistrerTexteSource(
  accountKey: string,
  notebookId: string,
  sourceId: string,
  texte: string,
  base: BaseCache = instance,
): Promise<boolean> {
  return enFile(async () => {
    const cle: [string, string, string] = [accountKey, notebookId, sourceId];
    const existante = await base.sources.get(cle);
    if (!existante) return false;
    const analyse = snippetSchema.safeParse({
      id: `${accountKey}|${notebookId}|${sourceId}`,
      accountKey,
      notebookId,
      sourceId,
      text: texte,
      createdAt: Date.now(),
    });
    if (!analyse.success) throw erreurDonnees();
    await base.transaction('rw', base.sources, base.snippets, async () => {
      await base.sources.update(cle, {
        texte: 'disponible',
        contentHash: empreinteSource(texte),
        updatedAt: Date.now(),
      });
      await base.snippets.put(analyse.data);
    });
    return true;
  });
}

/** Purge manuelle d'un compte, sans effet sur les autres comptes. */
export async function purgerCompte(
  accountKey: string,
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (!compteSchema.safeParse(accountKey).success) throw erreurDonnees();
    const [sources, snippets] = await Promise.all([
      base.sources.where('accountKey').equals(accountKey).count(),
      base.snippets.where('accountKey').equals(accountKey).count(),
    ]);
    await Promise.all([
      base.sources.where('accountKey').equals(accountKey).delete(),
      base.snippets.where('accountKey').equals(accountKey).delete(),
    ]);
    return sources + snippets;
  });
}

/** Purge manuelle complète du cache IndexedDB. */
export async function purgerCache(base: BaseCache = instance): Promise<number> {
  return enFile(async () => {
    const [sources, snippets] = await Promise.all([base.sources.count(), base.snippets.count()]);
    await Promise.all([base.sources.clear(), base.snippets.clear()]);
    return sources + snippets;
  });
}

/** Utilitaire de diagnostic pour les tests et le bilan de purge. */
export async function compterCache(base: BaseCache = instance): Promise<{
  sources: number;
  snippets: number;
}> {
  const [sources, snippets] = await Promise.all([base.sources.count(), base.snippets.count()]);
  return { sources, snippets };
}


/** Supprime des sources du cache local (sans toucher NotebookLM). */
export async function supprimerSourcesCache(
  accountKey: string,
  notebookId: string,
  sourceIds: readonly string[],
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (!compteSchema.safeParse(accountKey).success || !identifiantSchema.safeParse(notebookId).success) {
      throw erreurDonnees();
    }
    const uniques = [...new Set(sourceIds)].filter((id) => identifiantSchema.safeParse(id).success);
    let supprimees = 0;
    await base.transaction('rw', base.sources, base.snippets, async () => {
      for (const sourceId of uniques) {
        const cle: [string, string, string] = [accountKey, notebookId, sourceId];
        supprimees += await base.sources.where('[accountKey+notebookId+sourceId]').equals(cle).delete();
        await base.snippets.where('id').equals(`${accountKey}|${notebookId}|${sourceId}`).delete();
      }
    });
    return supprimees;
  });
}

/** Copie des sources en cache vers un autre carnet local (même compte). */
export async function copierSourcesCache(
  accountKey: string,
  fromNotebookId: string,
  toNotebookId: string,
  sourceIds: readonly string[],
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (
      !compteSchema.safeParse(accountKey).success ||
      !identifiantSchema.safeParse(fromNotebookId).success ||
      !identifiantSchema.safeParse(toNotebookId).success
    ) throw erreurDonnees();
    const uniques = [...new Set(sourceIds)].filter((id) => identifiantSchema.safeParse(id).success);
    let copies = 0;
    await base.transaction('rw', base.sources, base.snippets, async () => {
      for (const sourceId of uniques) {
        const source = await base.sources.get([accountKey, fromNotebookId, sourceId]);
        if (!source) continue;
        const nouvelle: SourceCache = {
          ...source,
          notebookId: toNotebookId,
          folderId: null,
          updatedAt: Date.now(),
        };
        await base.sources.put(nouvelle);
        const snippet = await base.snippets.get(`${accountKey}|${fromNotebookId}|${sourceId}`);
        if (snippet) {
          await base.snippets.put({
            ...snippet,
            id: `${accountKey}|${toNotebookId}|${sourceId}`,
            notebookId: toNotebookId,
            createdAt: Date.now(),
          });
        }
        copies += 1;
      }
    });
    return copies;
  });
}

/** Déplace des sources en cache entre carnets locaux (même compte). */
export async function deplacerSourcesCache(
  accountKey: string,
  fromNotebookId: string,
  toNotebookId: string,
  sourceIds: readonly string[],
  base: BaseCache = instance,
): Promise<number> {
  return enFile(async () => {
    if (
      !compteSchema.safeParse(accountKey).success ||
      !identifiantSchema.safeParse(fromNotebookId).success ||
      !identifiantSchema.safeParse(toNotebookId).success
    ) throw erreurDonnees();
    const uniques = [...new Set(sourceIds)].filter((id) => identifiantSchema.safeParse(id).success);
    let copies = 0;
    await base.transaction('rw', base.sources, base.snippets, async () => {
      for (const sourceId of uniques) {
        const source = await base.sources.get([accountKey, fromNotebookId, sourceId]);
        if (!source) continue;
        const nouvelle: SourceCache = { ...source, notebookId: toNotebookId, folderId: null, updatedAt: Date.now() };
        await base.sources.put(nouvelle);
        const snippet = await base.snippets.get(`${accountKey}|${fromNotebookId}|${sourceId}`);
        if (snippet) {
          await base.snippets.put({ ...snippet, id: `${accountKey}|${toNotebookId}|${sourceId}`, notebookId: toNotebookId, createdAt: Date.now() });
        }
        const cle: [string, string, string] = [accountKey, fromNotebookId, sourceId];
        await base.sources.where('[accountKey+notebookId+sourceId]').equals(cle).delete();
        await base.snippets.where('id').equals(`${accountKey}|${fromNotebookId}|${sourceId}`).delete();
        copies += 1;
      }
    });
    return copies;
  });
}
