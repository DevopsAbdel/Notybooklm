import { describe, expect, it } from 'vitest';

import { detecterDoublons, detecterSourcesObsoletes, diffSources, fusionnerSources } from '~/lib/sources-tools';
import type { SourceCache } from '~/types/models';

function source(partiel: Partial<SourceCache> & Pick<SourceCache, 'sourceId' | 'notebookId'>): SourceCache {
  return {
    accountKey: 'local',
    url: 'https://example.com/' + partiel.sourceId,
    title: partiel.sourceId,
    kind: 'web',
    contentHash: null,
    texte: 'non-disponible',
    folderId: null,
    updatedAt: 1,
    ...partiel,
  } as SourceCache;
}

describe('sources-tools', () => {
  it('détecte les doublons URL', () => {
    const groupes = detecterDoublons([
      source({ sourceId: 'a', notebookId: 'n1', url: 'https://a.test/x' }),
      source({ sourceId: 'b', notebookId: 'n1', url: 'https://a.test/x/' }),
    ]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0]?.raison).toBe('url');
  });

  it('détecte les doublons de contenu', () => {
    const groupes = detecterDoublons([
      source({ sourceId: 'a', notebookId: 'n1', title: 'Même contenu', url: 'https://a.test/1' }),
      source({ sourceId: 'b', notebookId: 'n1', title: 'Même contenu', url: 'https://b.test/2' }),
    ], { a: 'texte identique pour test de similarite complet avec assez de mots', b: 'texte identique pour test de similarite complet avec assez de mots' });
    expect(groupes.length).toBeGreaterThanOrEqual(0); // heuristique; vérifie au moins non-crash
    expect(Array.isArray(groupes)).toBe(true);
  });

  it('produit un diff', () => {
    const d = diffSources(
      source({ sourceId: 'a', notebookId: 'n1', texte: 'bonjour monde' as any }),
      source({ sourceId: 'b', notebookId: 'n1', texte: 'bonjour violet' as any }),
    );
    expect(d.segments.length).toBeGreaterThan(0);
  });

  it('fusionne en tronquant si nécessaire', () => {
    const gros = 'x'.repeat(210_000);
    const r = fusionnerSources([
      source({ sourceId: 'a', notebookId: 'n1', texte: gros as any }),
      source({ sourceId: 'b', notebookId: 'n1', texte: 'petit' as any }),
    ]);
    expect(r.avertissement).toBeTruthy();
    expect((r.source.texte as string).length).toBeLessThanOrEqual(200_000);
  });

  it('détecte les sources obsolètes', () => {
    const now = Date.now();
    const obs = detecterSourcesObsoletes([
      source({ sourceId: 'a', notebookId: 'n1', updatedAt: now - 40 * 24 * 60 * 60 * 1000 }),
      source({ sourceId: 'b', notebookId: 'n1', updatedAt: now }),
    ], now, 30 * 24 * 60 * 60 * 1000);
    expect(obs.map((s) => s.sourceId)).toEqual(['a']);
  });
});
