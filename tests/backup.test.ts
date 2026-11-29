import { describe, expect, it } from 'vitest';

import { SCHEMA_VERSION, creerDonneesInitiales } from '~/lib/defaults';
import { analyserBackup, fusionnerDonnees, serialiserBackup } from '~/lib/backup';

import type { AppData } from '~/types/models';

function donneesRiches(): AppData {
  const base = creerDonneesInitiales();
  return {
    ...base,
    folders: [
      {
        id: 'd1',
        name: 'Dossier source',
        parentId: null,
        createdAt: 1,
        accountKey: 'compte-a',
        notebookId: 'n1',
      },
    ],
    tags: [{ id: 't1', name: 'Alpha', color: '#8B5CF6', createdAt: 1 }],
    notebooks: [
      {
        id: 'n1',
        title: 'Carnet',
        url: 'https://notebook.google.com/notebook/n1',
        folderId: 'd1',
        tagIds: ['t1'],
        notes: 'conservées',
        createdAt: 1,
        updatedAt: 1,
        notebookId: 'n1',
        role: 'owner',
        syncedAt: null,
        accountKey: 'compte-a',
      },
    ],
    prompts: [],
  };
}

describe('lib/backup — aller-retour JSON et dossiers', () => {
  it('conserve les dossiers cloisonnés et leurs références après export/import', () => {
    const originales = donneesRiches();
    const analyse = analyserBackup(serialiserBackup(originales));

    expect(analyse.migrated).toBe(false);
    expect(analyse.data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(analyse.data.folders[0]).toMatchObject({
      id: 'd1',
      name: 'Dossier source',
      accountKey: 'compte-a',
      notebookId: 'n1',
    });
    expect(analyse.data.notebooks[0]).toMatchObject({ folderId: 'd1', tagIds: ['t1'] });
  });

  it('remappe les identifiants en conflit, y compris notebookId des dossiers', () => {
    const actuelles = donneesRiches();
    const importees = analyserBackup(serialiserBackup(donneesRiches())).data;
    const fusion = fusionnerDonnees(actuelles, importees);

    expect(fusion.folders).toHaveLength(2);
    expect(fusion.notebooks).toHaveLength(2);
    const dossierImporte = fusion.folders[1];
    const carnetImporte = fusion.notebooks[1];
    expect(dossierImporte?.id).not.toBe('d1');
    expect(carnetImporte?.id).not.toBe('n1');
    expect(dossierImporte?.notebookId).toBe(carnetImporte?.id);
    expect(carnetImporte?.folderId).toBe(dossierImporte?.id);
    expect(carnetImporte?.tagIds).toEqual([fusion.tags[1]?.id]);
    expect(fusion.tags[1]?.id).not.toBe('t1');
  });

  it('migre un ancien export sans champs de cloisonnement', () => {
    const analyse = analyserBackup(
      JSON.stringify({
        schemaVersion: 1,
        folders: [{ id: 'd1', name: 'Historique', createdAt: 1 }],
        tags: [],
        notebooks: [],
        prompts: [],
      }),
    );
    expect(analyse.migrated).toBe(true);
    expect(analyse.data.folders[0]).toMatchObject({ accountKey: 'default', notebookId: null });
  });
});
