import 'fake-indexeddb/auto';

import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';

import {
  BaseCache,
  SCHEMA_CACHE_V1,
  compterCache,
  creerBase,
  deplacerSourcesVersDossier,
  enregistrerSources,
  enregistrerTexteSource,
  lireSources,
  purgerCache,
  purgerCacheCarnet,
  purgerCompte,
  renommerSources,
  supprimerSource,
} from '~/lib/db';

import type { EntreeSourceCache } from '~/lib/db';
import type { SourceKind } from '~/types/models';

let compteur = 0;
const bases: BaseCache[] = [];

function nouvelleBase(): BaseCache {
  compteur += 1;
  const base = creerBase(`nbv-cache-test-${compteur}`);
  bases.push(base);
  return base;
}

function entree(sourceId: string, titre = 'Titre anonyme', kind: SourceKind = 'url'): EntreeSourceCache {
  return {
    sourceId,
    url: `https://exemple.test/source/${sourceId}`,
    title: titre,
    kind,
  };
}

afterEach(async () => {
  for (const base of bases) {
    base.close();
    await base.delete();
  }
  bases.length = 0;
});

describe('lib/db — cache IndexedDB', () => {
  it('cloisonne les sources par accountKey sans fuite entre comptes', async () => {
    const base = nouvelleBase();
    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1', 'Titre A')], base);
    await enregistrerSources('compte-b', 'carnet-1', [entree('src-1', 'Titre B')], base);

    const compteA = await lireSources('compte-a', 'carnet-1', base);
    const compteB = await lireSources('compte-b', 'carnet-1', base);

    expect(compteA).toHaveLength(1);
    expect(compteA[0]?.title).toBe('Titre A');
    expect(compteB).toHaveLength(1);
    expect(compteB[0]?.title).toBe('Titre B');
  });

  it('met à jour les métadonnées sans créer de doublon', async () => {
    const base = nouvelleBase();
    await enregistrerSources(
      'compte-a',
      'carnet-1',
      [entree('src-1'), entree('src-2')],
      base,
    );
    await enregistrerSources(
      'compte-a',
      'carnet-1',
      [entree('src-1', 'Titre modifié', 'pdf')],
      base,
    );

    const sources = await lireSources('compte-a', 'carnet-1', base);
    expect(sources).toHaveLength(2);
    const modifiee = sources.find((source) => source.sourceId === 'src-1');
    expect(modifiee?.title).toBe('Titre modifié');
    expect(modifiee?.kind).toBe('pdf');
    expect(modifiee?.contentHash).toMatch(/^[0-9a-f]{8}$/);
  });

  it('conserve le texte déjà extrait lors d’un rafraîchissement des métadonnées', async () => {
    const base = nouvelleBase();
    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1')], base);
    expect(await enregistrerTexteSource('compte-a', 'carnet-1', 'src-1', 'extrait anonyme', base)).toBe(
      true,
    );
    expect(await enregistrerTexteSource('compte-a', 'carnet-1', 'inconnu', 'texte', base)).toBe(false);

    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1', 'Nouveau titre')], base);

    const sources = await lireSources('compte-a', 'carnet-1', base);
    expect(sources[0]?.texte).toBe('disponible');
    expect(sources[0]?.title).toBe('Nouveau titre');
    expect(await base.snippets.count()).toBe(1);
  });

  it('rejette une entrée invalide sans rien écrire', async () => {
    const base = nouvelleBase();
    await expect(
      enregistrerSources('', 'carnet-1', [entree('src-1')], base),
    ).rejects.toMatchObject({ code: 'CACHE_INVALID' });
    await expect(
      enregistrerSources('compte-a', 'carnet-1', [
        { ...entree('src-2'), kind: 'audio' as SourceKind },
      ], base),
    ).rejects.toMatchObject({ code: 'CACHE_INVALID' });
    expect(await compterCache(base)).toEqual({ sources: 0, snippets: 0 });
  });

  it('supprime une source puis purge par compte et intégralement', async () => {
    const base = nouvelleBase();
    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1'), entree('src-2')], base);
    await enregistrerSources('compte-b', 'carnet-2', [entree('src-3')], base);

    expect(await supprimerSource('compte-a', 'carnet-1', 'src-1', base)).toBe(1);
    expect(await lireSources('compte-a', 'carnet-1', base)).toHaveLength(1);
    expect(await purgerCompte('compte-a', base)).toBe(1);
    expect(await compterCache(base)).toEqual({ sources: 1, snippets: 0 });
    expect(await purgerCache(base)).toBe(1);
    expect(await compterCache(base)).toEqual({ sources: 0, snippets: 0 });
  });

  it('déplace un groupe de sources vers un dossier puis les renomme localement', async () => {
    const base = nouvelleBase();
    await enregistrerSources(
      'compte-a',
      'carnet-1',
      [entree('src-1'), entree('src-2'), entree('src-3')],
      base,
    );

    expect(
      await deplacerSourcesVersDossier('compte-a', 'carnet-1', ['src-1', 'src-2'], 'dossier-1', base),
    ).toBe(2);
    expect(
      await deplacerSourcesVersDossier('compte-a', 'carnet-1', ['src-1'], 'dossier-1', base),
    ).toBe(1);

    const sources = await lireSources('compte-a', 'carnet-1', base);
    expect(sources.find((source) => source.sourceId === 'src-1')?.folderId).toBe('dossier-1');
    expect(sources.find((source) => source.sourceId === 'src-3')?.folderId).toBeNull();

    expect(
      await renommerSources(
        'compte-a',
        'carnet-1',
        [
          { sourceId: 'src-1', titre: 'Titre local A' },
          { sourceId: 'src-2', titre: 'Titre local B' },
        ],
        base,
      ),
    ).toBe(2);
    const renommees = await lireSources('compte-a', 'carnet-1', base);
    expect(renommees.find((source) => source.sourceId === 'src-1')?.title).toBe('Titre local A');
    expect(renommees.find((source) => source.sourceId === 'src-3')?.folderId).toBeNull();

    expect(
      await deplacerSourcesVersDossier('compte-a', 'carnet-1', ['src-1'], null, base),
    ).toBe(1);
    expect(
      (await lireSources('compte-a', 'carnet-1', base))
        .find((source) => source.sourceId === 'src-1')?.folderId,
    ).toBeNull();
    await expect(
      deplacerSourcesVersDossier('compte-a', 'carnet-1', ['src-1'], '', base),
    ).rejects.toMatchObject({ code: 'CACHE_INVALID' });
  });

  it('purge intégralement le cache d’un carnet sans toucher aux autres', async () => {
    const base = nouvelleBase();
    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1')], base);
    await enregistrerTexteSource('compte-a', 'carnet-1', 'src-1', 'extrait anonyme', base);
    await enregistrerSources('compte-a', 'carnet-2', [entree('src-2')], base);
    await enregistrerSources('compte-b', 'carnet-1', [entree('src-3')], base);

    expect(await purgerCacheCarnet('compte-a', 'carnet-1', base)).toBe(2);
    expect(await compterCache(base)).toEqual({ sources: 2, snippets: 0 });
    expect(await lireSources('compte-a', 'carnet-1', base)).toHaveLength(0);
    expect(await lireSources('compte-b', 'carnet-1', base)).toHaveLength(1);
    expect(await lireSources('compte-a', 'carnet-2', base)).toHaveLength(1);
    await expect(purgerCacheCarnet('compte-a', '', base)).rejects.toMatchObject({
      code: 'CACHE_INVALID',
    });
  });

  it('conserve les données lors d’une montée de schéma v1 → v2', async () => {
    const nom = `nbv-cache-upgrade-${compteur + 1}`;
    const v1 = creerBase(nom);
    await enregistrerSources('compte-a', 'carnet-1', [entree('src-1')], v1);
    v1.close();

    const v2 = new Dexie(nom);
    v2.version(1).stores(SCHEMA_CACHE_V1);
    v2.version(2).stores({
      ...SCHEMA_CACHE_V1,
      sources: `${SCHEMA_CACHE_V1.sources}, langue`,
    });

    const sources = (await v2.table('sources').toArray()) as Array<{ title?: unknown }>;
    expect(sources).toHaveLength(1);
    expect(sources[0]?.title).toBe('Titre anonyme');
    v2.close();
    await v2.delete();
  });
});
