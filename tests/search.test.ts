import { describe, expect, it } from 'vitest';

import { creerDonneesInitiales } from '~/lib/defaults';
import {
  construireIndex,
  extraitAvecSurlignage,
  normaliserRecherche,
  rechercher,
} from '~/lib/search';

import type { AppData, Notebook, SnippetCache, SourceCache, SourceKind } from '~/types/models';

function carnet(
  id: string,
  title: string,
  options: Partial<Notebook> = {},
  accountKey = 'compte-a',
): Notebook {
  return {
    id,
    title,
    url: `https://notebook.google.com/notebook/${id}`,
    folderId: null,
    tagIds: [],
    notes: '',
    createdAt: 1,
    updatedAt: 1,
    notebookId: id,
    role: 'owner',
    syncedAt: 1,
    accountKey,
    ...options,
  };
}

function source(id: string, title: string, kind: SourceKind = 'url'): SourceCache {
  return {
    accountKey: 'compte-a',
    notebookId: 'carnet-1',
    sourceId: id,
    url: `https://exemple.test/${id}`,
    title,
    kind,
    contentHash: null,
    texte: 'non-disponible',
    folderId: null,
    updatedAt: 1,
  };
}

function extrait(sourceId: string, text: string): SnippetCache {
  return {
    id: `compte-a|carnet-1|${sourceId}`,
    accountKey: 'compte-a',
    notebookId: 'carnet-1',
    sourceId,
    text,
    createdAt: 1,
  };
}

function donnees(notebooks: Notebook[], tags: AppData['tags'] = [], folders: AppData['folders'] = []): AppData {
  return { ...creerDonneesInitiales(), notebooks, tags, folders };
}

describe('lib/search — normalisation et surlignage', () => {
  it('normalise accents et casse', () => {
    expect(normaliserRecherche('  Théorie GÉNÉRALE  ')).toBe('theorie generale');
  });

  it('découpe un contexte et décale les indices de surlignage', () => {
    const texte = `${'x'.repeat(60)} CIBLE ${'y'.repeat(60)}`;
    const debut = texte.indexOf('CIBLE');
    const resultat = extraitAvecSurlignage(texte, [[debut, debut + 5]], 40);
    const [indices] = resultat.indices;
    expect(indices).toBeDefined();
    if (!indices) return;
    expect(resultat.texte).toContain('CIBLE');
    expect(resultat.texte.slice(indices[0], indices[1])).toBe('CIBLE');
  });
});

describe('lib/search — score pondéré et filtres', () => {
  const tags = [
    { id: 'tag-1', name: 'Commun', color: '#8B5CF6' as const, createdAt: 1 },
  ];
  const index = construireIndex(
    donnees(
      [
        carnet('n1', 'Commun'),
        carnet('n2', 'Autre titre', { tagIds: ['tag-1'] }),
        carnet('n3', 'Autre carnet', { url: 'https://exemple.test/commun' }),
        carnet('n4', 'Encore un titre', { notes: 'commun' }),
      ],
      tags,
    ),
    [],
    [],
    'compte-a',
  );

  it('classe titre > tag > URL > notes', () => {
    const resultats = rechercher(index, 'commun');
    expect(resultats.slice(0, 5).map((resultat) => resultat.id)).toEqual([
      'n1',
      'tag-1',
      'n2',
      'n3',
      'n4',
    ]);
  });

  it('tolère une faute de frappe et les accents', () => {
    const avecAccent = construireIndex(
      donnees([carnet('n5', 'Théorie de la relativité')]),
      [],
      [],
      'compte-a',
    );
    expect(rechercher(avecAccent, 'theorie').map((resultat) => resultat.id)).toContain('n5');
    expect(rechercher(avecAccent, 'theore').map((resultat) => resultat.id)).toContain('n5');
  });

  it('filtre par catégorie et par sous-type de source', () => {
    const avecSources = construireIndex(
      donnees([carnet('n1', 'Commun')]),
      [source('src-1', 'Source website', 'url'), source('src-2', 'Source pdf', 'pdf')],
      [],
      'compte-a',
    );
    expect(
      rechercher(avecSources, 'source', { categorie: 'source', kinds: ['pdf'] }).map(
        (resultat) => resultat.id,
      ),
    ).toEqual(['src-2']);
    expect(
      rechercher(avecSources, 'commun', { categorie: 'carnet', kinds: [] }).map(
        (resultat) => resultat.categorie,
      ),
    ).toEqual(['carnet']);
    expect(
      rechercher(avecSources, 'commun', { categorie: 'tag', kinds: [] }),
    ).toEqual([]);
  });

  it('isole les carnets par accountKey', () => {
    const indexCompteA = construireIndex(
      donnees([carnet('n1', 'Commun', {}, 'compte-a'), carnet('n2', 'Commun', {}, 'compte-b')]),
      [],
      [],
      'compte-a',
    );
    expect(rechercher(indexCompteA, 'commun').map((resultat) => resultat.id)).toEqual(['n1']);
  });

  it('isole aussi les sources, extraits, tags et dossiers par accountKey', () => {
    const sourceAutreCompte: SourceCache = { ...source('src-2', 'Commun'), accountKey: 'compte-b' };
    const extraitAutreCompte: SnippetCache = { ...extrait('src-2', 'Commun'), accountKey: 'compte-b' };
    const tags = [{ id: 'tag-a', name: 'Commun', color: '#8B5CF6' as const, createdAt: 1 }];
    const dossiers = [
      { id: 'dossier-a', name: 'Commun', parentId: null, createdAt: 1, accountKey: 'compte-a', notebookId: 'n1' },
    ];
    const index = construireIndex(
      donnees(
        [carnet('n1', 'Carnet', { tagIds: ['tag-a'], folderId: 'dossier-a' })],
        tags,
        dossiers,
      ),
      [sourceAutreCompte],
      [extraitAutreCompte],
      'compte-a',
    );
    const resultats = rechercher(index, 'commun');
    expect(resultats.map((resultat) => resultat.id).sort()).toEqual(['dossier-a', 'n1', 'tag-a']);
    expect(resultats.some((resultat) => resultat.categorie === 'source')).toBe(false);
  });

  it('indexe les extraits de texte du cache comme contexte', () => {
    const avecExtraits = construireIndex(
      donnees([carnet('n1', 'Carnet')]),
      [source('src-1', 'Source')],
      [extrait('src-1', 'Un extrait anonyme sur un sujet quelconque.')],
      'compte-a',
    );
    const resultats = rechercher(avecExtraits, 'extrait');
    expect(resultats[0]?.categorie).toBe('source');
    expect(resultats[0]?.contexte).toContain('extrait');
    expect(resultats[0]?.correspondances.some((entree) => entree.champ === 'texte')).toBe(true);
  });
});
