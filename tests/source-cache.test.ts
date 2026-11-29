import 'fake-indexeddb/auto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lireSources, purgerCache } from '~/lib/db';
import {
  alimenterCacheSources,
  identifiantNotebookDepuisUrl,
  lireSourcesCache,
  purgerCacheDepuisBus,
} from '~/lib/source-cache';

import { listerSourcesCarnet } from '~/lib/notebooks';

import type { SourceRef } from '~/types/models';

vi.mock('~/lib/notebooks', () => ({ listerSourcesCarnet: vi.fn() }));

const lister = vi.mocked(listerSourcesCarnet);
const urlCarnet = 'https://notebook.google.com/notebook/carnet-de-test';

const sources: SourceRef[] = [
  { id: 'src-1', url: 'https://exemple.test/un', title: 'Première source', kind: 'url' },
  { id: 'src-2', url: 'https://exemple.test/deux', title: 'Deuxième source', kind: 'pdf' },
];

beforeEach(async () => {
  await purgerCache();
  lister.mockReset();
});

afterEach(async () => {
  await purgerCache();
  vi.unstubAllGlobals();
});

describe('lib/source-cache — alimentation depuis la session', () => {
  it('extrait l’identifiant uniquement d’une URL NotebookLM valide', () => {
    expect(identifiantNotebookDepuisUrl(urlCarnet)).toBe('carnet-de-test');
    expect(identifiantNotebookDepuisUrl('https://exemple.test/notebook/carnet-de-test')).toBeNull();
    expect(identifiantNotebookDepuisUrl('https://notebook.google.com/')).toBeNull();
  });

  it('met en cache les sources lues via CONTENT_LIST_SOURCES avec repli RPC', async () => {
    lister.mockResolvedValue({ ok: true, data: sources });

    const resultat = await alimenterCacheSources(urlCarnet, 'compte-a');

    expect(resultat).toEqual({ ok: true, data: { cached: 2 } });
    const enCache = await lireSources('compte-a', 'carnet-de-test');
    expect(enCache.map((source) => source.kind)).toEqual(['url', 'pdf']);
    expect(enCache.every((source) => source.texte === 'non-disponible')).toBe(true);
    expect(lister).toHaveBeenCalledWith(urlCarnet);
  });

  it('relit le cache sans refaire d’appel réseau', async () => {
    lister.mockResolvedValue({ ok: true, data: sources });
    await alimenterCacheSources(urlCarnet, 'compte-a');
    lister.mockClear();

    const resultat = await lireSourcesCache(urlCarnet, 'compte-a');

    expect(resultat.ok).toBe(true);
    if (resultat.ok) expect(resultat.data).toHaveLength(2);
    expect(lister).not.toHaveBeenCalled();
  });

  it('refuse une URL non NotebookLM sans écrire dans le cache', async () => {
    const resultat = await alimenterCacheSources('https://exemple.test/carnet', 'compte-a');

    expect(resultat.ok).toBe(false);
    if (!resultat.ok) expect(resultat.error.code).toBe('NO_NOTEBOOK_TAB');
    expect(await lireSources('compte-a', 'carnet-de-test')).toEqual([]);
    expect(lister).not.toHaveBeenCalled();
  });

  it('propage une erreur de lecture sans corrompre le cache', async () => {
    lister.mockResolvedValue({ ok: false, error: { code: 'NO_HOME_TAB', message: 'absent' } });

    const resultat = await alimenterCacheSources(urlCarnet, 'compte-a');

    expect(resultat.ok).toBe(false);
    if (!resultat.ok) expect(resultat.error.code).toBe('NO_HOME_TAB');
    expect(await lireSources('compte-a', 'carnet-de-test')).toEqual([]);
  });

  it('expose une purge manuelle par compte ou globale', async () => {
    lister.mockResolvedValue({ ok: true, data: sources });
    await alimenterCacheSources(urlCarnet, 'compte-a');
    await alimenterCacheSources(urlCarnet, 'compte-b');

    const partielle = await purgerCacheDepuisBus('compte-a');
    expect(partielle).toEqual({ ok: true, data: { removed: 2 } });
    expect(await lireSources('compte-b', 'carnet-de-test')).toHaveLength(2);

    const totale = await purgerCacheDepuisBus();
    expect(totale).toEqual({ ok: true, data: { removed: 2 } });
    expect(await lireSources('compte-b', 'carnet-de-test')).toEqual([]);
  });
});
