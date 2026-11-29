import { describe, expect, it } from 'vitest';

import {
  FORMAT_EXPORT_SOURCES,
  VERSION_EXPORT_SOURCES,
  analyserExportJson,
  construireExportJson,
  nomFichierExportJson,
  serialiserExportJson,
} from '~/lib/exports/json-sources';
import { ExtensionError } from '~/lib/errors';

import type { Folder, SourceCache, SourceExportOptions } from '~/types/models';

const DATE = new Date('2026-11-29T10:00:00.000Z');
const COMPTE = 'default';

function source(sourceId: string, surcharge: Partial<SourceCache> = {}): SourceCache {
  return {
    accountKey: COMPTE,
    notebookId: 'nb-1',
    sourceId,
    url: `https://exemple.test/${sourceId}`,
    title: `Source ${sourceId}`,
    kind: 'url',
    contentHash: '1234abcd',
    texte: 'non-disponible',
    folderId: 'd-1',
    updatedAt: 1_700_000_000_000,
    ...surcharge,
  };
}

function dossier(id: string, surcharge: Partial<Folder> = {}): Folder {
  return {
    id,
    name: `Dossier ${id}`,
    parentId: null,
    createdAt: 1,
    accountKey: COMPTE,
    notebookId: 'nb-1',
    ...surcharge,
  };
}

function options(surcharge: Partial<SourceExportOptions> = {}): SourceExportOptions {
  return {
    accountKey: COMPTE,
    carnets: [
      {
        id: 'fiche-1',
        title: 'Carnet de test',
        url: 'https://notebook.google.com/notebook/nb-1',
        notes: 'Notes locales',
        notebookId: 'nb-1',
      },
    ],
    sources: [source('s1')],
    folders: [dossier('d-1')],
    extraits: { s1: 'Extrait anonymisé' },
    ...surcharge,
  };
}

describe('construireExportJson', () => {
  it('conserve carnets, dossiers, sources et extraits', () => {
    const exportJson = construireExportJson(options(), DATE);

    expect(exportJson.format).toBe(FORMAT_EXPORT_SOURCES);
    expect(exportJson.version).toBe(VERSION_EXPORT_SOURCES);
    expect(exportJson.exportedAt).toBe(DATE.toISOString());
    expect(exportJson.carnets).toHaveLength(1);
    expect(exportJson.folders[0]).toEqual(dossier('d-1'));
    expect(exportJson.sources[0]?.folderId).toBe('d-1');
    expect(exportJson.extraits).toEqual([{ sourceId: 's1', text: 'Extrait anonymisé' }]);
  });

  it('filtre les dossiers et sources des carnets non sélectionnés et des autres comptes', () => {
    const exportJson = construireExportJson(
      options({
        sources: [
          source('s1'),
          source('s2', { accountKey: 'autre' }),
          source('s3', { notebookId: 'nb-2' }),
        ],
        folders: [
          dossier('d-1'),
          dossier('d-2', { notebookId: 'nb-2' }),
          dossier('d-3', { accountKey: 'autre' }),
        ],
        extraits: { s1: 'conservé', s2: 'écarté', s3: 'écarté' },
      }),
      DATE,
    );

    expect(exportJson.sources.map((item) => item.sourceId)).toEqual(['s1']);
    expect(exportJson.folders.map((item) => item.id)).toEqual(['d-1']);
    expect(exportJson.extraits).toEqual([{ sourceId: 's1', text: 'conservé' }]);
  });
});

describe('serialiserExportJson / analyserExportJson', () => {
  it('effectue un aller-retour sans perte', () => {
    const exportJson = construireExportJson(options(), DATE);
    const texte = serialiserExportJson(options(), DATE);

    expect(texte).toContain('"format": "notebooklm-violet-sources"');
    expect(analyserExportJson(texte)).toEqual(exportJson);
  });

  it('rejette un JSON invalide ou un format inconnu', () => {
    expect(() => analyserExportJson('{')).toThrow(ExtensionError);
    expect(() => analyserExportJson('{"format": "autre"}')).toThrow(ExtensionError);
  });

  it('rejette un champ inconnu grâce au schéma strict', () => {
    const brut = construireExportJson(options(), DATE);
    const avecChamp = JSON.stringify({ ...brut, inattendu: true });
    expect(() => analyserExportJson(avecChamp)).toThrow(ExtensionError);
  });
});

describe('nomFichierExportJson', () => {
  it('utilise une date ISO stable', () => {
    expect(nomFichierExportJson(DATE)).toBe('notebooklm-violet-sources-2026-11-29.json');
  });
});
