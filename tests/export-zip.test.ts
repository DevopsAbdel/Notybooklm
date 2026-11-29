import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

import {
  assainirNomFichier,
  construireFichiersZip,
  genererZip,
  nomFichierExportZip,
} from '~/lib/exports/zip-md';
import { t } from '~/lib/i18n';

import type { Folder, SourceCache, SourceExportOptions } from '~/types/models';

const COMPTE = 'default';

function source(sourceId: string, titre: string, surcharge: Partial<SourceCache> = {}): SourceCache {
  return {
    accountKey: COMPTE,
    notebookId: 'nb-1',
    sourceId,
    url: `https://exemple.test/article-${sourceId}`,
    title: titre,
    kind: 'url',
    contentHash: '1234abcd',
    texte: 'non-disponible',
    folderId: null,
    updatedAt: 1_700_000_000_000,
    ...surcharge,
  };
}

function dossier(id: string, name: string, parentId: string | null = null): Folder {
  return { id, name, parentId, createdAt: 1, accountKey: COMPTE, notebookId: 'nb-1' };
}

function options(surcharge: Partial<SourceExportOptions> = {}): SourceExportOptions {
  return {
    accountKey: COMPTE,
    carnets: [
      {
        id: 'fiche-1',
        title: 'Carnet de test',
        url: 'https://notebook.google.com/notebook/nb-1',
        notes: '',
        notebookId: 'nb-1',
      },
    ],
    sources: [],
    folders: [],
    extraits: {},
    ...surcharge,
  };
}

describe('assainirNomFichier', () => {
  it('remplace les caractères interdits et neutralise les noms réservés', () => {
    expect(assainirNomFichier('a/b:c*?', 'repli')).toBe('a b c');
    expect(assainirNomFichier('../secret', 'repli')).toBe('secret');
    expect(assainirNomFichier('CON', 'repli')).toBe('repli');
    expect(assainirNomFichier('   ', 'repli')).toBe('repli');
  });

  it('limite la longueur des noms trop longs', () => {
    expect(assainirNomFichier('x'.repeat(200), 'repli')).toHaveLength(80);
  });
});

describe('construireFichiersZip', () => {
  it('génère un fichier Markdown par source avec l’URL en en-tête', () => {
    const fichiers = construireFichiersZip(
      options({
        sources: [source('s1', 'Première source'), source('s2', 'Deuxième source')],
      }),
    );

    expect(fichiers).toHaveLength(2);
    const premiere = fichiers.find((fichier) => fichier.chemin.endsWith('Première source.md'));
    expect(premiere).toBeDefined();
    expect(premiere?.contenu).toContain('# Première source');
    expect(premiere?.contenu).toContain(`**${t.exports.md.url}** : https://exemple.test/article-s1`);
    expect(premiere?.contenu).toContain(t.exports.md.noExcerpt);
  });

  it('ajoute les notes du carnet et l’extrait quand il est disponible', () => {
    const fichiers = construireFichiersZip(
      options({
        carnets: [
          {
            id: 'fiche-1',
            title: 'Carnet de test',
            url: 'https://notebook.google.com/notebook/nb-1',
            notes: 'Notes du carnet',
            notebookId: 'nb-1',
          },
        ],
        sources: [source('s1', 'Source')],
        extraits: { s1: 'Contenu local anonymisé' },
      }),
    );

    expect(fichiers[0]?.chemin).toBe('01-Carnet de test/notes.md');
    expect(fichiers[0]?.contenu).toContain(t.exports.md.notesTitle);
    expect(fichiers[0]?.contenu).toContain('Notes du carnet');
    expect(fichiers[1]?.contenu).toContain('Contenu local anonymisé');
  });

  it('respecte la sélection fine des sources et le cloisonnement par compte', () => {
    const fichiers = construireFichiersZip(
      options({
        sources: [
          source('s1', 'Retenue'),
          source('s2', 'Autre compte', { accountKey: 'autre' }),
          source('s3', 'Autre carnet', { notebookId: 'nb-2' }),
        ],
      }),
    );

    expect(fichiers).toHaveLength(1);
    expect(fichiers[0]?.chemin).toContain('Retenue.md');
  });

  it('ordonne plusieurs carnets de façon stable et n’exporte pas deux fois une source partagée', () => {
    const fichiers = construireFichiersZip(
      options({
        carnets: [
          {
            id: 'fiche-1',
            title: 'Alpha',
            url: 'https://notebook.google.com/notebook/nb-1',
            notes: '',
            notebookId: 'nb-1',
          },
          {
            id: 'fiche-2',
            title: 'Beta',
            url: 'https://notebook.google.com/notebook/nb-2',
            notes: '',
            notebookId: 'nb-1',
          },
        ],
        sources: [source('s1', 'Source')],
      }),
    );

    expect(fichiers).toHaveLength(1);
    expect(fichiers[0]?.chemin).toContain('01-Alpha/');
    expect(construireFichiersZip(options({ sources: [source('s1', 'Source')] }))).toEqual(
      construireFichiersZip(options({ sources: [source('s1', 'Source')] })),
    );
  });

  it('conserve l’arborescence des dossiers locaux', () => {
    const fichiers = construireFichiersZip(
      options({
        sources: [source('s1', 'Rapport', { folderId: 'd-2' })],
        folders: [dossier('d-1', 'Parent'), dossier('d-2', 'Enfant', 'd-1')],
      }),
    );

    expect(fichiers[0]?.chemin).toBe('01-Carnet de test/Parent/Enfant/Rapport.md');
    expect(fichiers[0]?.contenu).toContain(`**${t.exports.md.folder}** : Enfant`);
  });

  it('résout les collisions de noms avec un suffixe déterministe', () => {
    const fichiers = construireFichiersZip(
      options({
        sources: [
          source('s1', 'Même titre'),
          source('s2', 'Même titre'),
          source('s3', 'Même titre'),
        ],
      }),
    );

    expect(fichiers.map((fichier) => fichier.chemin)).toEqual([
      '01-Carnet de test/Même titre.md',
      '01-Carnet de test/Même titre-2.md',
      '01-Carnet de test/Même titre-3.md',
    ]);
  });

  it('ne crée aucun fichier pour une sélection vide', () => {
    expect(construireFichiersZip(options())).toEqual([]);
  });
});

describe('genererZip', () => {
  it('produit une archive lisible avec les fichiers attendus', async () => {
    const fichiers = construireFichiersZip(
      options({ sources: [source('s1', 'Première source')] }),
    );
    const octets = await genererZip(fichiers);
    const archive = await JSZip.loadAsync(octets);

    expect(Object.keys(archive.files).filter((nom) => !nom.endsWith('/'))).toHaveLength(1);
    expect(archive.file('01-Carnet de test/Première source.md')).not.toBeNull();
    expect(await archive.file('01-Carnet de test/Première source.md')?.async('string')).toContain(
      'https://exemple.test/article-s1',
    );
  });

  it('rejette un chemin qui sortirait de la racine', async () => {
    await expect(genererZip([{ chemin: '../hors.zip', contenu: 'x' }])).rejects.toThrow(
      t.errors.exportInvalidPath,
    );
  });
});

describe('nomFichierExportZip', () => {
  it('utilise une date ISO stable', () => {
    expect(nomFichierExportZip(new Date('2026-11-29T10:00:00Z'))).toBe(
      'notebooklm-violet-sources-2026-11-29.zip',
    );
  });
});
